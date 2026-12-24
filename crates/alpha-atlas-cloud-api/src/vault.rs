use super::{internal_error, now, ApiState};
use axum::{
    body::Bytes,
    extract::{Path, State},
    http::{header, StatusCode},
    response::IntoResponse,
};

pub const MAX_FILE: usize = 25 * 1024 * 1024;
const MAX_VAULT: i64 = 256 * 1024 * 1024;

pub fn valid_hash(hash: &str) -> bool {
    hash.len() == 64
        && hash
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

pub async fn exists(
    State(state): State<ApiState>,
    Path(hash): Path<String>,
) -> Result<StatusCode, StatusCode> {
    if !valid_hash(&hash) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let found: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM resume_blobs WHERE hash=?)")
        .bind(hash)
        .fetch_one(&state.pool)
        .await
        .map_err(internal_error)?;
    Ok(if found {
        StatusCode::OK
    } else {
        StatusCode::NOT_FOUND
    })
}

#[utoipa::path(get, path = "/api/v1/resume/blobs/{hash}",
    params(("hash" = String, Path, description = "BLAKE3 digest")),
    responses((status = 200, description = "Verified file bytes", content_type = "application/octet-stream"),
              (status = 404, description = "File absent")))]
pub async fn read(
    State(state): State<ApiState>,
    Path(hash): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    if !valid_hash(&hash) {
        return Err(StatusCode::BAD_REQUEST);
    }
    let bytes: Option<Vec<u8>> = sqlx::query_scalar("SELECT bytes FROM resume_blobs WHERE hash=?")
        .bind(hash)
        .fetch_optional(&state.pool)
        .await
        .map_err(internal_error)?;
    let bytes = bytes.ok_or(StatusCode::NOT_FOUND)?;
    Ok(([(header::CONTENT_TYPE, "application/octet-stream")], bytes))
}

#[utoipa::path(put, path = "/api/v1/resume/blobs/{hash}",
    params(("hash" = String, Path, description = "BLAKE3 digest")),
    request_body(content = String, content_type = "application/octet-stream"),
    responses((status = 204, description = "File stored or already present"),
              (status = 422, description = "Digest mismatch"), (status = 507, description = "Vault quota reached")))]
pub async fn write(
    State(state): State<ApiState>,
    Path(hash): Path<String>,
    bytes: Bytes,
) -> Result<StatusCode, StatusCode> {
    if !valid_hash(&hash) || blake3::hash(&bytes).to_hex().as_str() != hash {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    let written = sqlx::query(
        "INSERT INTO resume_blobs
        SELECT ?, ?, ? WHERE (SELECT COALESCE(SUM(length(bytes)),0) FROM resume_blobs) + ? <= ?
        ON CONFLICT(hash) DO NOTHING",
    )
    .bind(&hash)
    .bind(bytes.as_ref())
    .bind(now())
    .bind(i64::try_from(bytes.len()).map_err(|_| StatusCode::PAYLOAD_TOO_LARGE)?)
    .bind(MAX_VAULT)
    .execute(&state.pool)
    .await
    .map_err(internal_error)?;
    if written.rows_affected() > 0 || exists(State(state), Path(hash)).await? == StatusCode::OK {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(StatusCode::INSUFFICIENT_STORAGE)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn vault_deduplicates_verified_content_and_rejects_a_wrong_digest() {
        let temp = tempfile::tempdir().unwrap();
        let pool = alpha_atlas_db::open(&temp.path().join("vault.db"))
            .await
            .unwrap();
        let state = ApiState {
            pool,
            username: String::new(),
        };
        let bytes = Bytes::from_static(b"Resume vault verification");
        let hash = blake3::hash(&bytes).to_hex().to_string();
        for _ in 0..2 {
            assert_eq!(
                write(State(state.clone()), Path(hash.clone()), bytes.clone()).await,
                Ok(StatusCode::NO_CONTENT)
            );
        }
        assert_eq!(
            write(
                State(state.clone()),
                Path(hash.clone()),
                Bytes::from_static(b"corrupted")
            )
            .await,
            Err(StatusCode::UNPROCESSABLE_ENTITY)
        );
        let found: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM resume_blobs")
            .fetch_one(&state.pool)
            .await
            .unwrap();
        assert_eq!(found, 1);
        assert_eq!(exists(State(state), Path(hash)).await, Ok(StatusCode::OK));
    }
}
