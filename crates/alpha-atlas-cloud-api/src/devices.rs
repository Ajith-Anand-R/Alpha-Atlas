use anyhow::{ensure, Result};
use axum::{
    extract::{Request, State},
    http::{header, StatusCode},
    middleware::Next,
    response::Response,
};
use sqlx::SqlitePool;
use std::fmt::Write;

pub async fn issue(pool: &SqlitePool, label: &str) -> Result<()> {
    ensure!(
        !label.trim().is_empty() && label.len() <= 80,
        "device label must be 1–80 bytes"
    );
    let mut random = [0; 32];
    getrandom::fill(&mut random).map_err(|_| anyhow::anyhow!("system randomness unavailable"))?;
    let mut token = String::with_capacity(64);
    for byte in random {
        write!(token, "{byte:02x}")?;
    }
    let hash = blake3::hash(token.as_bytes()).to_hex().to_string();
    let id = &hash[..24];
    let now = super::now();
    let expires = now + 365 * 86_400;
    sqlx::query("INSERT INTO atlas_devices VALUES (?, ?, ?, ?, ?, NULL)")
        .bind(id)
        .bind(label.trim())
        .bind(&hash)
        .bind(now)
        .bind(expires)
        .execute(pool)
        .await?;
    println!(
        "{}",
        serde_json::json!({"device_id":id,"token":token,"expires_at":expires})
    );
    Ok(())
}

pub async fn revoke(pool: &SqlitePool, id: &str) -> Result<()> {
    let result =
        sqlx::query("UPDATE atlas_devices SET revoked_at=COALESCE(revoked_at,?) WHERE id=?")
            .bind(super::now())
            .bind(id)
            .execute(pool)
            .await?;
    ensure!(result.rows_affected() == 1, "device not found");
    Ok(())
}

pub async fn list(pool: &SqlitePool) -> Result<()> {
    let mut rows = sqlx::query("SELECT id, label, created_at, expires_at, revoked_at FROM atlas_devices ORDER BY created_at DESC")
        .fetch_all(pool).await?;
    use sqlx::Row;
    let devices: Vec<_> = rows
        .drain(..)
        .map(|row| {
            serde_json::json!({
                "device_id": row.get::<String, _>("id"),
                "label": row.get::<String, _>("label"),
                "created_at": row.get::<i64, _>("created_at"),
                "expires_at": row.get::<i64, _>("expires_at"),
                "revoked_at": row.get::<Option<i64>, _>("revoked_at"),
            })
        })
        .collect();
    println!("{}", serde_json::to_string_pretty(&devices)?);
    Ok(())
}

pub async fn authorize(
    State(pool): State<SqlitePool>,
    req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let token = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|value| value.as_bytes().strip_prefix(b"Bearer "))
        .filter(|token| token.len() == 64 && token.iter().all(u8::is_ascii_hexdigit))
        .ok_or(StatusCode::UNAUTHORIZED)?;
    let hash = blake3::hash(token).to_hex().to_string();
    let valid: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM atlas_devices
        WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?)",
    )
    .bind(hash)
    .bind(super::now())
    .fetch_one(&pool)
    .await
    .map_err(super::internal_error)?;
    if !valid {
        return Err(StatusCode::UNAUTHORIZED);
    }
    Ok(next.run(req).await)
}
