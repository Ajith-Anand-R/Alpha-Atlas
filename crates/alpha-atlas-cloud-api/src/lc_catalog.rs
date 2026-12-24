//! Read-only endpoints serving the compressed full LeetCode problem catalog
//! stored in `data/lc_catalog.sqlite3` (gzip-compressed per-problem payloads).

use axum::body::Body;
use axum::extract::{Path as AxumPath, Query, State};
use axum::http::{header, HeaderValue, Response, StatusCode};
use axum::Json;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{Row, SqlitePool};
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::RwLock;

use super::ApiState;

/// Lazily opened read-only handle to `data/lc_catalog.sqlite3` so the catalog
/// can be uploaded/replaced cleanly without restarting Alpha Atlas.
#[derive(Clone, Default)]
pub struct CatalogStore {
    inner: Arc<RwLock<Option<(std::time::SystemTime, SqlitePool)>>>,
}

impl CatalogStore {
    fn db_path() -> std::path::PathBuf {
        std::path::PathBuf::from(
            std::env::var_os("ATLAS_LC_CATALOG_DB")
                .unwrap_or_else(|| "data/lc_catalog.sqlite3".into()),
        )
    }

    pub async fn pool(&self) -> Option<SqlitePool> {
        let path = Self::db_path();
        let meta = tokio::fs::metadata(&path).await.ok()?;
        let modified = meta.modified().unwrap_or(std::time::UNIX_EPOCH);

        {
            let guard = self.inner.read().await;
            if let Some((prev_mod, ref pool)) = *guard {
                if prev_mod == modified {
                    return Some(pool.clone());
                }
            }
        }

        let mut guard = self.inner.write().await;
        if let Some((prev_mod, ref pool)) = *guard {
            if prev_mod == modified {
                return Some(pool.clone());
            }
        }

        let opts = SqliteConnectOptions::new()
            .filename(&path)
            .read_only(true)
            .busy_timeout(Duration::from_secs(3));
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .connect_with(opts)
            .await
            .ok()?;
        *guard = Some((modified, pool.clone()));
        Some(pool)
    }

    pub async fn file_size_bytes() -> u64 {
        let path = Self::db_path();
        tokio::fs::metadata(path)
            .await
            .map(|m| m.len())
            .unwrap_or(0)
    }

    pub async fn archive_size_bytes() -> u64 {
        let path = Path::new("data/lc_catalog.json.gz");
        tokio::fs::metadata(path)
            .await
            .map(|m| m.len())
            .unwrap_or(0)
    }
}

#[derive(Deserialize)]
pub struct CatalogListQuery {
    pub q: Option<String>,
    pub difficulty: Option<String>,
    pub tag: Option<String>,
    pub paid: Option<String>, // "all" | "free" | "paid"
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Serialize)]
pub struct CatalogItem {
    pub frontend_id: String,
    pub title_slug: String,
    pub title: String,
    pub difficulty: String,
    pub is_paid_only: bool,
    pub topic_tags: Vec<String>,
    pub ac_rate: String,
    pub likes: i64,
    pub dislikes: i64,
    pub has_content: bool,
}

#[utoipa::path(get, path = "/api/v1/leetcode/catalog/stats", responses((status = 200, description = "Compressed LeetCode catalog statistics", body = Object)))]
pub async fn stats(State(state): State<ApiState>) -> Result<Json<Value>, StatusCode> {
    let Some(pool) = state.catalog.pool().await else {
        return Ok(Json(json!({
            "available": false,
            "total": 0,
            "free_count": 0,
            "paid_count": 0,
            "updated_at": 0,
            "raw_bytes": 0,
            "compressed_bytes": 0,
            "db_bytes": 0,
            "archive_gz_bytes": 0,
            "compression": "gzip"
        })));
    };

    let rows = sqlx::query("SELECT key, value FROM lc_meta")
        .fetch_all(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut map = serde_json::Map::new();
    for row in rows {
        let k: String = row.get("key");
        let v: String = row.get("value");
        if let Ok(n) = v.parse::<i64>() {
            map.insert(k, json!(n));
        } else {
            map.insert(k, json!(v));
        }
    }
    map.insert("available".into(), json!(true));
    map.insert("db_bytes".into(), json!(CatalogStore::file_size_bytes().await));
    map.insert(
        "archive_gz_bytes".into(),
        json!(CatalogStore::archive_size_bytes().await),
    );
    Ok(Json(Value::Object(map)))
}

#[utoipa::path(get, path = "/api/v1/leetcode/catalog/list", responses((status = 200, description = "Search and paginate the compressed LeetCode catalog", body = Object)))]
pub async fn list(
    State(state): State<ApiState>,
    Query(query): Query<CatalogListQuery>,
) -> Result<Json<Value>, StatusCode> {
    let Some(pool) = state.catalog.pool().await else {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    };

    let limit = query.limit.unwrap_or(60).clamp(1, 200);
    let offset = query.offset.unwrap_or(0).max(0);
    let q_raw = query.q.unwrap_or_default();
    let q_trim = q_raw.trim().trim_start_matches('#').trim();
    let diff = query
        .difficulty
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    let tag = query.tag.unwrap_or_default().trim().to_string();
    let paid = query.paid.unwrap_or_default().trim().to_ascii_lowercase();

    let mut count_qb: sqlx::QueryBuilder<sqlx::Sqlite> =
        sqlx::QueryBuilder::new("SELECT COUNT(*) FROM lc_problems");
    let mut has_where = false;
    let mut push_cond = |qb: &mut sqlx::QueryBuilder<sqlx::Sqlite>, cond: &'static str| {
        if has_where {
            qb.push(" AND ");
        } else {
            qb.push(" WHERE ");
            has_where = true;
        }
        qb.push(cond);
    };

    if !q_trim.is_empty() {
        if q_trim.chars().all(|c| c.is_ascii_digit()) {
            push_cond(&mut count_qb, "(frontend_id = ");
            count_qb.push_bind(q_trim.to_string());
            count_qb.push(" OR frontend_id LIKE ");
            count_qb.push_bind(format!("{q_trim}%"));
            count_qb.push(" OR title LIKE ");
            count_qb.push_bind(format!("%{q_trim}%"));
            count_qb.push(")");
        } else {
            let pat = format!("%{q_trim}%");
            push_cond(&mut count_qb, "(title LIKE ");
            count_qb.push_bind(pat.clone());
            count_qb.push(" OR title_slug LIKE ");
            count_qb.push_bind(pat.clone());
            count_qb.push(" OR topic_tags LIKE ");
            count_qb.push_bind(pat);
            count_qb.push(")");
        }
    }

    if matches!(diff.as_str(), "easy" | "medium" | "hard") {
        push_cond(&mut count_qb, "LOWER(difficulty) = ");
        count_qb.push_bind(diff.clone());
    }

    if !tag.is_empty() && !tag.eq_ignore_ascii_case("all") {
        push_cond(&mut count_qb, "topic_tags LIKE ");
        count_qb.push_bind(format!("%\"{tag}\"%"));
    }

    match paid.as_str() {
        "free" => push_cond(&mut count_qb, "is_paid_only = 0"),
        "paid" => push_cond(&mut count_qb, "is_paid_only = 1"),
        _ => {}
    }

    let total: i64 = count_qb
        .build_query_scalar()
        .fetch_one(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let exact_num = if !q_trim.is_empty() && q_trim.chars().all(|c| c.is_ascii_digit()) {
        q_trim.parse::<i64>().ok()
    } else {
        None
    };

    let mut list_qb: sqlx::QueryBuilder<sqlx::Sqlite> = sqlx::QueryBuilder::new(
        "SELECT frontend_id, title_slug, title, difficulty, is_paid_only, topic_tags, ac_rate, likes, dislikes, has_content FROM lc_problems",
    );
    let mut list_has_where = false;
    let mut push_list_cond = |qb: &mut sqlx::QueryBuilder<sqlx::Sqlite>, cond: &'static str| {
        if list_has_where {
            qb.push(" AND ");
        } else {
            qb.push(" WHERE ");
            list_has_where = true;
        }
        qb.push(cond);
    };

    if !q_trim.is_empty() {
        if q_trim.chars().all(|c| c.is_ascii_digit()) {
            push_list_cond(&mut list_qb, "(frontend_id = ");
            list_qb.push_bind(q_trim.to_string());
            list_qb.push(" OR frontend_id LIKE ");
            list_qb.push_bind(format!("{q_trim}%"));
            list_qb.push(" OR title LIKE ");
            list_qb.push_bind(format!("%{q_trim}%"));
            list_qb.push(")");
        } else {
            let pat = format!("%{q_trim}%");
            push_list_cond(&mut list_qb, "(title LIKE ");
            list_qb.push_bind(pat.clone());
            list_qb.push(" OR title_slug LIKE ");
            list_qb.push_bind(pat.clone());
            list_qb.push(" OR topic_tags LIKE ");
            list_qb.push_bind(pat);
            list_qb.push(")");
        }
    }

    if matches!(diff.as_str(), "easy" | "medium" | "hard") {
        push_list_cond(&mut list_qb, "LOWER(difficulty) = ");
        list_qb.push_bind(diff);
    }

    if !tag.is_empty() && !tag.eq_ignore_ascii_case("all") {
        push_list_cond(&mut list_qb, "topic_tags LIKE ");
        list_qb.push_bind(format!("%\"{tag}\"%"));
    }

    match paid.as_str() {
        "free" => push_list_cond(&mut list_qb, "is_paid_only = 0"),
        "paid" => push_list_cond(&mut list_qb, "is_paid_only = 1"),
        _ => {}
    }

    if let Some(n) = exact_num {
        list_qb.push(" ORDER BY CASE WHEN numeric_id = ");
        list_qb.push_bind(n);
        list_qb.push(" THEN 0 ELSE 1 END, COALESCE(numeric_id, 999999), frontend_id");
    } else {
        list_qb.push(" ORDER BY COALESCE(numeric_id, 999999), frontend_id");
    }
    list_qb.push(" LIMIT ");
    list_qb.push_bind(limit);
    list_qb.push(" OFFSET ");
    list_qb.push_bind(offset);

    let rows = list_qb
        .build()
        .fetch_all(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let items: Vec<CatalogItem> = rows
        .into_iter()
        .map(|row| {
            let tags_raw: String = row.get("topic_tags");
            let topic_tags: Vec<String> = serde_json::from_str(&tags_raw).unwrap_or_default();
            CatalogItem {
                frontend_id: row.get("frontend_id"),
                title_slug: row.get("title_slug"),
                title: row.get("title"),
                difficulty: row.get("difficulty"),
                is_paid_only: row.get::<i64, _>("is_paid_only") != 0,
                topic_tags,
                ac_rate: row.get("ac_rate"),
                likes: row.get("likes"),
                dislikes: row.get("dislikes"),
                has_content: row.get::<i64, _>("has_content") != 0,
            }
        })
        .collect();

    Ok(Json(json!({
        "total": total,
        "offset": offset,
        "limit": limit,
        "items": items
    })))
}

#[utoipa::path(get, path = "/api/v1/leetcode/catalog/problem/{query}", responses((status = 200, description = "Gzip-compressed full problem JSON from Alpha Cloud catalog")))]
pub async fn problem(
    State(state): State<ApiState>,
    AxumPath(raw_query): AxumPath<String>,
) -> Result<Response<Body>, StatusCode> {
    let Some(pool) = state.catalog.pool().await else {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    };

    let q = raw_query.trim().trim_start_matches('#').trim();
    if q.is_empty() {
        return Err(StatusCode::BAD_REQUEST);
    }

    let row = if q.eq_ignore_ascii_case("random") {
        sqlx::query(
            "SELECT frontend_id, payload_gz FROM lc_problems WHERE is_paid_only = 0 AND has_content = 1 ORDER BY RANDOM() LIMIT 1",
        )
        .fetch_optional(&pool)
        .await
    } else if q.chars().all(|c| c.is_ascii_digit()) {
        sqlx::query("SELECT frontend_id, payload_gz FROM lc_problems WHERE frontend_id = ? LIMIT 1")
            .bind(q)
            .fetch_optional(&pool)
            .await
    } else {
        sqlx::query(
            "SELECT frontend_id, payload_gz FROM lc_problems WHERE title_slug = ? OR LOWER(title) = ? LIMIT 1",
        )
        .bind(q.to_ascii_lowercase())
        .bind(q.to_ascii_lowercase())
        .fetch_optional(&pool)
        .await
    }
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(row) = row else {
        return Err(StatusCode::NOT_FOUND);
    };

    let fid: String = row.get("frontend_id");
    let payload_gz: Vec<u8> = row.get("payload_gz");

    let mut resp = Response::new(Body::from(payload_gz));
    *resp.status_mut() = StatusCode::OK;
    resp.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    resp.headers_mut().insert(
        header::CONTENT_ENCODING,
        HeaderValue::from_static("gzip"),
    );
    resp.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("private, max-age=86400"),
    );
    if let Ok(val) = HeaderValue::from_str(&fid) {
        resp.headers_mut().insert("x-atlas-lc-id", val);
    }
    Ok(resp)
}

#[utoipa::path(get, path = "/api/v1/leetcode/catalog/neighbor/{id}/{dir}", responses((status = 200, description = "Next or previous existing LeetCode problem ID", body = Object)))]
pub async fn neighbor(
    State(state): State<ApiState>,
    AxumPath((id_raw, dir)): AxumPath<(String, String)>,
) -> Result<Json<Value>, StatusCode> {
    let Some(pool) = state.catalog.pool().await else {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    };
    let cur_num: i64 = id_raw
        .trim()
        .trim_start_matches('#')
        .parse()
        .map_err(|_| StatusCode::BAD_REQUEST)?;
    let row = if dir.eq_ignore_ascii_case("prev") {
        sqlx::query("SELECT frontend_id, title, difficulty FROM lc_problems WHERE numeric_id < ? ORDER BY numeric_id DESC LIMIT 1")
            .bind(cur_num)
            .fetch_optional(&pool)
            .await
    } else {
        sqlx::query("SELECT frontend_id, title, difficulty FROM lc_problems WHERE numeric_id > ? ORDER BY numeric_id ASC LIMIT 1")
            .bind(cur_num)
            .fetch_optional(&pool)
            .await
    }
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let Some(row) = row else {
        return Err(StatusCode::NOT_FOUND);
    };
    Ok(Json(json!({
        "frontend_id": row.get::<String, _>("frontend_id"),
        "title": row.get::<String, _>("title"),
        "difficulty": row.get::<String, _>("difficulty"),
    })))
}

#[derive(Deserialize)]
pub struct TagsQuery {
    pub limit: Option<i64>,
}

#[utoipa::path(get, path = "/api/v1/leetcode/catalog/tags", responses((status = 200, description = "Distinct topic tags with counts", body = Object)))]
pub async fn tags(
    State(state): State<ApiState>,
    Query(_q): Query<TagsQuery>,
) -> Result<Json<Value>, StatusCode> {
    let Some(pool) = state.catalog.pool().await else {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    };
    let rows = sqlx::query("SELECT topic_tags FROM lc_problems")
        .fetch_all(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut counts: std::collections::BTreeMap<String, i64> = std::collections::BTreeMap::new();
    for row in rows {
        let raw: String = row.get("topic_tags");
        if let Ok(list) = serde_json::from_str::<Vec<String>>(&raw) {
            for tag in list {
                *counts.entry(tag).or_insert(0) += 1;
            }
        }
    }
    let mut pairs: Vec<(String, i64)> = counts.into_iter().collect();
    pairs.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    Ok(Json(json!({
        "tags": pairs.into_iter().map(|(name, count)| json!({"name": name, "count": count})).collect::<Vec<_>>()
    })))
}
