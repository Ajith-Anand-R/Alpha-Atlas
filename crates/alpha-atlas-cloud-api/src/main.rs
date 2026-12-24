//! Loopback Atlas API, storage maintenance, and public LeetCode scheduler.

use alpha_atlas_db::{Export, Submission};
use anyhow::{bail, Context, Result};
use axum::extract::{DefaultBodyLimit, State};
use axum::handler::Handler;
use axum::http::StatusCode;
use axum::middleware;
use axum::{routing::get, Json, Router};
use serde_json::{json, Value};
use sqlx::{Row, SqlitePool};
use std::net::Ipv4Addr;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

mod devices;
mod lc_catalog;
mod leetcode;
mod openapi;
mod study;
mod vault;
mod workspace;

fn now() -> i64 {
    i64::try_from(
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs(),
    )
    .unwrap_or(i64::MAX)
}

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt().with_target(false).init();
    let mut args = std::env::args_os().skip(1);
    let command = args.next().unwrap_or_else(|| "serve".into());
    let db_path =
        PathBuf::from(std::env::var_os("ATLAS_DB").unwrap_or_else(|| "data/atlas.db".into()));
    if let Some(parent) = db_path.parent().filter(|path| !path.as_os_str().is_empty()) {
        tokio::fs::create_dir_all(parent).await?;
    }
    let pool = alpha_atlas_db::open(&db_path).await?;
    match command.to_str() {
        Some("serve") => serve(pool).await,
        Some("list-devices") => devices::list(&pool).await,
        Some("issue-device") => {
            let label = args.next().context("provide a device label")?;
            devices::issue(&pool, label.to_str().context("invalid device label")?).await
        }
        Some("revoke-device") => {
            let id = args.next().context("provide a device identifier")?;
            devices::revoke(&pool, id.to_str().context("invalid device ID")?).await
        }
        Some("import") => {
            for path in args {
                let path = PathBuf::from(path);
                anyhow::ensure!(
                    tokio::fs::metadata(&path).await?.len() <= 25 * 1024 * 1024,
                    "export exceeds 25 MiB"
                );
                let input = tokio::fs::read(&path).await?;
                let export: Export =
                    serde_json::from_slice(&input).context("invalid LeetCode export")?;
                let inserted = alpha_atlas_db::import(&pool, export.submissions).await?;
                println!("Imported {inserted} new submissions");
            }
            Ok(())
        }
        Some("summary") => {
            println!(
                "{}",
                serde_json::to_string(&alpha_atlas_db::summary(&pool).await?)?
            );
            Ok(())
        }
        Some("backup") => {
            let path = args.next().context("provide a new backup file path")?;
            backup(&pool, Path::new(&path)).await
        }
        _ => {
            bail!("usage: alpha-atlas-cloud-api [serve|import <exports...>|summary|backup <file>|issue-device <label>|revoke-device <id>]")
        }
    }
}

async fn backup(pool: &SqlitePool, path: &Path) -> Result<()> {
    anyhow::ensure!(!path.exists(), "backup file already exists");
    sqlx::query("VACUUM INTO ?")
        .bind(path.to_str().context("invalid backup path")?)
        .execute(pool)
        .await?;
    let options = sqlx::sqlite::SqliteConnectOptions::new()
        .filename(path)
        .read_only(true);
    let copy = sqlx::sqlite::SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await?;
    let result: String = sqlx::query_scalar("PRAGMA integrity_check")
        .fetch_one(&copy)
        .await?;
    anyhow::ensure!(result == "ok", "backup integrity check failed");
    Ok(())
}

async fn serve(pool: SqlitePool) -> Result<()> {
    let port = std::env::var("PORT")
        .unwrap_or_else(|_| "9101".into())
        .parse::<u16>()?;
    let listener = tokio::net::TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
    let username =
        std::env::var("ATLAS_LEETCODE_USERNAME").unwrap_or_else(|_| "Ajith_Anand_R".into());
    let worker = tokio::spawn(leetcode::run(pool.clone(), username.clone()));
    let backup_task = Path::new("backups")
        .is_dir()
        .then(|| tokio::spawn(daily_backups(pool.clone())));
    let routes = Router::new()
        .route(
            "/api/v1/workspace",
            get(workspace::read).put(workspace::write),
        )
        .route("/api/v1/career/resources", get(career_resources))
        .route("/api/v1/leetcode/summary", get(summary))
        .route("/api/v1/leetcode/profile", get(profile))
        .route("/api/v1/leetcode/catalog/stats", get(lc_catalog::stats))
        .route("/api/v1/leetcode/catalog/list", get(lc_catalog::list))
        .route("/api/v1/leetcode/catalog/tags", get(lc_catalog::tags))
        .route(
            "/api/v1/leetcode/catalog/problem/{query}",
            get(lc_catalog::problem),
        )
        .route(
            "/api/v1/leetcode/catalog/neighbor/{id}/{dir}",
            get(lc_catalog::neighbor),
        )
        .route("/api/v1/study", get(study::read))
        .route("/api/v1/study/plan", axum::routing::post(study::plan))
        .route(
            "/api/v1/revision/{card_id}",
            get(study::preview).post(study::review),
        )
        .route("/api/v1/revision/{card_id}/history", get(study::history))
        .route(
            "/api/v1/resume/blobs/{hash}",
            get(vault::read)
                .head(vault::exists)
                .put(vault::write.layer(DefaultBodyLimit::max(vault::MAX_FILE))),
        )
        .route_layer(middleware::from_fn_with_state(
            pool.clone(),
            devices::authorize,
        ))
        .route("/api/v1/openapi.json", get(openapi::document))
        .with_state(ApiState {
            pool,
            username,
            catalog: lc_catalog::CatalogStore::default(),
        })
        .route("/health", get(|| async { Json(json!({"ok":true})) }));
    let tls_task = if Path::new("config/lan.crt").is_file() {
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
        let config = axum_server::tls_rustls::RustlsConfig::from_pem_file(
            "config/lan.crt",
            "config/lan.key",
        )
        .await
        .context("load Atlas TLS identity")?;
        let address: std::net::SocketAddr = std::env::var("ATLAS_TLS_ADDR")
            .unwrap_or_else(|_| "192.168.29.30:9443".into())
            .parse()?;
        let socket = tokio::net::TcpListener::bind(address)
            .await
            .context("bind Atlas HTTPS listener")?
            .into_std()?;
        let transport = axum_server::from_tcp_rustls(socket, config)?;
        let app = routes.clone();
        Some(tokio::spawn(async move {
            if let Err(error) = transport.serve(app.into_make_service()).await {
                tracing::error!(%error, "Atlas HTTPS listener stopped");
            }
        }))
    } else {
        None
    };
    tracing::info!(port, "Atlas listening on loopback");
    let result = axum::serve(listener, routes)
        .with_graceful_shutdown(shutdown())
        .await;
    worker.abort();
    if let Some(task) = backup_task {
        task.abort();
    }
    if let Some(task) = tls_task {
        task.abort();
    }
    result?;
    Ok(())
}

async fn shutdown() {
    #[cfg(unix)]
    if let Ok(mut terminating) =
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
    {
        tokio::select! {
            _ = terminating.recv() => {}
            _ = tokio::signal::ctrl_c() => {}
        }
        return;
    }
    let _ = tokio::signal::ctrl_c().await;
}

#[derive(Clone)]
struct ApiState {
    pool: SqlitePool,
    username: String,
    catalog: lc_catalog::CatalogStore,
}

#[utoipa::path(get, path = "/api/v1/leetcode/summary", responses((status = 200, description = "Imported history statistics", body = Object)))]
async fn summary(
    State(state): State<ApiState>,
) -> Result<Json<alpha_atlas_db::Summary>, StatusCode> {
    alpha_atlas_db::summary(&state.pool)
        .await
        .map(Json)
        .map_err(internal_error)
}

#[utoipa::path(get, path = "/api/v1/leetcode/profile", responses((status = 200, description = "Public LeetCode profile and sync status", body = Object)))]
async fn profile(State(state): State<ApiState>) -> Result<Json<Value>, StatusCode> {
    let row = sqlx::query("SELECT last_success, last_error, next_attempt, profile_json FROM leetcode_sync WHERE username=?")
        .bind(&state.username).fetch_optional(&state.pool).await.map_err(internal_error)?;
    let Some(row) = row else {
        return Ok(Json(json!({"status":"pending","username":state.username})));
    };
    let last_success: Option<i64> = row.get("last_success");
    let last_error: Option<String> = row.get("last_error");
    let status = match last_error.as_deref() {
        Some("rate_limited") => "rate_limited",
        Some(_) => "sync_failed",
        None if last_success.is_none() => "pending",
        None => "up_to_date",
    };
    let cached = row
        .get::<Option<String>, _>("profile_json")
        .and_then(|data| serde_json::from_str::<Value>(&data).ok());
    Ok(Json(json!({
        "status": status,
        "username": state.username,
        "last_success": last_success,
        "last_error": last_error,
        "next_attempt": row.get::<i64, _>("next_attempt"),
        "public_profile": cached
    })))
}

fn internal_error(error: sqlx::Error) -> StatusCode {
    tracing::error!(%error, "database operation failed");
    StatusCode::INTERNAL_SERVER_ERROR
}

#[utoipa::path(get, path = "/api/v1/career/resources", responses((status = 200, description = "Official and candidate-reported preparation sources", body = [Object])))]
async fn career_resources(State(state): State<ApiState>) -> Result<Json<Vec<Value>>, StatusCode> {
    let rows = sqlx::query("SELECT id, company, title, kind, source, summary FROM career_resources ORDER BY company, kind DESC, id")
        .fetch_all(&state.pool).await.map_err(internal_error)?;
    Ok(Json(
        rows.into_iter()
            .map(|row| {
                json!({
                    "id": row.get::<String,_>("id"),
                    "company": row.get::<String,_>("company"),
                    "title": row.get::<String,_>("title"),
                    "kind": row.get::<String,_>("kind"),
                    "source": row.get::<String,_>("source"),
                    "summary": row.get::<String,_>("summary"),
                })
            })
            .collect(),
    ))
}

async fn daily_backups(pool: SqlitePool) {
    let mut ticker = tokio::time::interval(Duration::from_secs(3600));
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    loop {
        ticker.tick().await;
        if let Err(error) = daily_backup(&pool).await {
            tracing::warn!(%error, "Atlas daily backup failed");
        }
    }
}

async fn daily_backup(pool: &SqlitePool) -> Result<()> {
    use chrono::{Days, NaiveDate, TimeDelta, Utc};
    let today = (Utc::now() + TimeDelta::minutes(330)).date_naive();
    let dir = Path::new("backups");
    let destination = dir.join(format!("daily-{today}.sqlite3"));
    if !tokio::fs::try_exists(&destination).await? {
        let temporary = dir.join(format!(".daily-{today}.tmp"));
        if tokio::fs::try_exists(&temporary).await? {
            tokio::fs::remove_file(&temporary).await?;
        }
        backup(pool, &temporary).await?;
        tokio::fs::rename(temporary, destination).await?;
        tracing::info!(%today, "Verified Atlas daily backup");
    }

    let cutoff = today
        .checked_sub_days(Days::new(13))
        .context("invalid backup date")?;
    let mut entries = tokio::fs::read_dir(dir).await?;
    while let Some(entry) = entries.next_entry().await? {
        let name = entry.file_name();
        let date = name
            .to_str()
            .and_then(|name| name.strip_prefix("daily-"))
            .and_then(|name| name.strip_suffix(".sqlite3"))
            .and_then(|date| NaiveDate::parse_from_str(date, "%Y-%m-%d").ok());
        if date.is_some_and(|date| date < cutoff) && entry.file_type().await?.is_file() {
            tokio::fs::remove_file(entry.path()).await?;
        }
    }
    Ok(())
}
