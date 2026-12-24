use super::{internal_error, ApiState};
use alpha_atlas_core::models::WorkspaceState;
use axum::{extract::State, http::StatusCode, Json};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub struct Revision {
    pub revision: i64,
    pub workspace: Option<WorkspaceState>,
}

#[derive(Deserialize)]
pub struct Update {
    pub revision: i64,
    pub workspace: WorkspaceState,
}

#[utoipa::path(get, path = "/api/v1/workspace",
    responses((status = 200, description = "Revision and optional workspace snapshot", body = Object)))]
pub async fn read(State(state): State<ApiState>) -> Result<Json<Revision>, StatusCode> {
    let stored: Option<(i64, String)> =
        sqlx::query_as("SELECT revision, snapshot FROM synced_workspace WHERE id=1")
            .fetch_optional(&state.pool)
            .await
            .map_err(internal_error)?;
    let response = match stored {
        Some((revision, snapshot)) => Revision {
            revision,
            workspace: Some(serde_json::from_str(&snapshot).map_err(|error| {
                tracing::error!(%error, "workspace is invalid");
                StatusCode::INTERNAL_SERVER_ERROR
            })?),
        },
        None => Revision {
            revision: 0,
            workspace: None,
        },
    };
    Ok(Json(response))
}

#[utoipa::path(put, path = "/api/v1/workspace", request_body = Object,
    responses((status = 200, description = "New workspace revision", body = Object),
              (status = 409, description = "Workspace revision changed"),
              (status = 422, description = "Invalid vault reference")))]
pub async fn write(
    State(state): State<ApiState>,
    Json(update): Json<Update>,
) -> Result<Json<Revision>, StatusCode> {
    commit(state, update, None).await
}

pub struct ReviewEvent {
    pub card_id: String,
    pub rating: String,
    pub hints_used: u32,
    pub interval_days: u32,
    pub due_date: String,
}

pub async fn commit(
    state: ApiState,
    update: Update,
    review: Option<ReviewEvent>,
) -> Result<Json<Revision>, StatusCode> {
    for doc in &update.workspace.resume_docs {
        if doc.local_path.is_some() {
            return Err(StatusCode::UNPROCESSABLE_ENTITY);
        }
        if doc.is_imported {
            let size: Option<i64> =
                sqlx::query_scalar("SELECT length(bytes) FROM resume_blobs WHERE hash=?")
                    .bind(&doc.blake3_hash)
                    .fetch_optional(&state.pool)
                    .await
                    .map_err(internal_error)?;
            if size.and_then(|size| u64::try_from(size).ok()) != Some(doc.size_bytes) {
                return Err(StatusCode::UNPROCESSABLE_ENTITY);
            }
        }
    }
    let snapshot =
        serde_json::to_string(&update.workspace).map_err(|_| StatusCode::UNPROCESSABLE_ENTITY)?;
    let mut tx = state.pool.begin().await.map_err(internal_error)?;
    let revision: Option<i64> = sqlx::query_scalar(
        "INSERT INTO synced_workspace (id, revision, snapshot)
         SELECT 1, 1, ? WHERE ? = 0 OR EXISTS (SELECT 1 FROM synced_workspace WHERE id=1)
         ON CONFLICT(id) DO UPDATE SET revision=revision+1, snapshot=excluded.snapshot
         WHERE synced_workspace.revision = ?
         RETURNING revision",
    )
    .bind(snapshot)
    .bind(update.revision)
    .bind(update.revision)
    .fetch_optional(&mut *tx)
    .await
    .map_err(internal_error)?;
    let revision = revision.ok_or(StatusCode::CONFLICT)?;
    if let Some(review) = review {
        sqlx::query("INSERT INTO revision_events VALUES (?, ?, ?, ?, ?, ?, ?)")
            .bind(revision)
            .bind(review.card_id)
            .bind(super::now())
            .bind(review.rating)
            .bind(review.hints_used)
            .bind(review.interval_days)
            .bind(review.due_date)
            .execute(&mut *tx)
            .await
            .map_err(internal_error)?;
    }
    tx.commit().await.map_err(internal_error)?;
    Ok(Json(Revision {
        revision,
        workspace: None,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use alpha_atlas_core::seed::create_default_state;

    #[tokio::test]
    async fn workspace_rejects_a_stale_writer_and_survives_reopen() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("atlas.sqlite");
        let pool = alpha_atlas_db::open(&path).await.unwrap();
        let state = ApiState {
            pool,
            username: String::new(),
        };
        let initial = read(State(state.clone())).await.unwrap().0;
        assert_eq!(initial.revision, 0);
        assert!(initial.workspace.is_none());

        let mut workspace = create_default_state();
        workspace.settings.user_name = "Windows".into();
        let first = write(
            State(state.clone()),
            Json(Update {
                revision: 0,
                workspace: workspace.clone(),
            }),
        )
        .await
        .unwrap()
        .0;
        assert_eq!(first.revision, 1);
        workspace.settings.user_name = "Android".into();
        let rejected = write(
            State(state.clone()),
            Json(Update {
                revision: 0,
                workspace: workspace.clone(),
            }),
        )
        .await;
        assert!(matches!(rejected, Err(StatusCode::CONFLICT)));
        let second = write(
            State(state.clone()),
            Json(Update {
                revision: 1,
                workspace,
            }),
        )
        .await
        .unwrap()
        .0;
        assert_eq!(second.revision, 2);
        state.pool.close().await;

        let pool = alpha_atlas_db::open(&path).await.unwrap();
        let restored = read(State(ApiState {
            pool,
            username: String::new(),
        }))
        .await
        .unwrap()
        .0;
        assert_eq!(restored.revision, 2);
        assert_eq!(restored.workspace.unwrap().settings.user_name, "Android");
    }
}
