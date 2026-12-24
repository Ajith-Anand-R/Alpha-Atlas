use super::{workspace, ApiState};
use alpha_atlas_core::{
    fsrs::{apply_review, preview_intervals},
    models::{RecallRating, WorkspaceState},
    planner::generate_daily_plan,
};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use utoipa::ToSchema;

async fn current(state: &ApiState) -> Result<(i64, WorkspaceState), StatusCode> {
    let value = workspace::read(State(state.clone())).await?.0;
    Ok((
        value.revision,
        value.workspace.ok_or(StatusCode::NOT_FOUND)?,
    ))
}

fn refresh_due(snapshot: &mut WorkspaceState) {
    let today = (chrono::Utc::now() + chrono::TimeDelta::minutes(330)).date_naive();
    for item in &mut snapshot.recall_cards {
        if let Ok(due) = chrono::NaiveDate::parse_from_str(&item.due_date, "%Y-%m-%d") {
            let delta = (today - due).num_days();
            item.overdue_days =
                i32::try_from(delta).unwrap_or(if delta < 0 { i32::MIN } else { i32::MAX });
        }
    }
}

#[utoipa::path(get, path = "/api/v1/study", responses(
    (status = 200, description = "Revision, current plan and due cards", body = Object),
    (status = 404, description = "Workspace has not been initialized")))]
pub async fn read(State(state): State<ApiState>) -> Result<Json<Value>, StatusCode> {
    let (revision, mut snapshot) = current(&state).await?;
    refresh_due(&mut snapshot);
    let mut due = snapshot
        .recall_cards
        .into_iter()
        .filter(|card| card.overdue_days >= 0)
        .collect::<Vec<_>>();
    due.sort_by_key(|card| std::cmp::Reverse(card.overdue_days));
    Ok(Json(
        json!({"revision":revision,"plan":snapshot.daily_plan,"due":due}),
    ))
}

#[derive(Deserialize, ToSchema)]
pub struct PlanRequest {
    revision: i64,
}

#[utoipa::path(post, path = "/api/v1/study/plan", request_body = PlanRequest,
    responses((status = 200, description = "Updated revision"),
              (status = 409, description = "Workspace revision changed")))]
pub async fn plan(
    State(state): State<ApiState>,
    Json(input): Json<PlanRequest>,
) -> Result<Json<workspace::Revision>, StatusCode> {
    let (revision, mut snapshot) = current(&state).await?;
    if revision != input.revision {
        return Err(StatusCode::CONFLICT);
    }
    refresh_due(&mut snapshot);
    let mut completed = snapshot
        .daily_plan
        .iter()
        .filter(|task| task.completed)
        .cloned()
        .collect::<Vec<_>>();
    let minutes = completed
        .iter()
        .map(|task| task.duration_min)
        .fold(0u32, u32::saturating_add);
    let remaining = snapshot
        .settings
        .daily_target_minutes
        .saturating_sub(minutes);
    let planned = generate_daily_plan(&snapshot, snapshot.settings.study_mode, remaining);
    let mut spent = 0u32;
    for task in planned {
        if !completed.iter().any(|old| old.id == task.id)
            && spent.saturating_add(task.duration_min) <= remaining
        {
            spent += task.duration_min;
            completed.push(task);
        }
    }
    for (index, task) in completed.iter_mut().enumerate() {
        task.order = u32::try_from(index + 1).unwrap_or(u32::MAX);
    }
    snapshot.daily_plan = completed;
    workspace::write(
        State(state),
        Json(workspace::Update {
            revision,
            workspace: snapshot,
        }),
    )
    .await
}

#[utoipa::path(get, path = "/api/v1/revision/{card_id}",
    params(("card_id" = String, Path, description = "Recall card identifier")),
    responses((status = 200, description = "Card and candidate interval lengths", body = Object),
              (status = 404, description = "Recall card not found")))]
pub async fn preview(
    State(state): State<ApiState>,
    Path(card_id): Path<String>,
) -> Result<Json<Value>, StatusCode> {
    let (revision, mut snapshot) = current(&state).await?;
    refresh_due(&mut snapshot);
    let card = snapshot
        .recall_cards
        .iter()
        .find(|card| card.id == card_id)
        .ok_or(StatusCode::NOT_FOUND)?;
    Ok(Json(
        json!({"revision":revision,"card":card,"intervals":preview_intervals(card)}),
    ))
}

#[derive(Deserialize, ToSchema)]
pub struct ReviewRequest {
    revision: i64,
    #[schema(value_type = String, example = "good")]
    rating: RecallRating,
    hints_used: u32,
}

#[utoipa::path(post, path = "/api/v1/revision/{card_id}",
    params(("card_id" = String, Path, description = "Recall card identifier")),
    request_body = ReviewRequest,
    responses((status = 200, description = "Updated workspace revision"),
              (status = 409, description = "Workspace revision changed")))]
pub async fn review(
    State(state): State<ApiState>,
    Path(card_id): Path<String>,
    Json(input): Json<ReviewRequest>,
) -> Result<Json<workspace::Revision>, StatusCode> {
    let (revision, mut snapshot) = current(&state).await?;
    if revision != input.revision {
        return Err(StatusCode::CONFLICT);
    }
    refresh_due(&mut snapshot);
    let card = snapshot
        .recall_cards
        .iter_mut()
        .find(|card| card.id == card_id)
        .ok_or(StatusCode::NOT_FOUND)?;
    apply_review(card, input.rating, input.hints_used);
    let event = workspace::ReviewEvent {
        card_id: card_id.clone(),
        rating: match input.rating {
            RecallRating::Again => "again",
            RecallRating::Hard => "hard",
            RecallRating::Good => "good",
            RecallRating::Easy => "easy",
        }
        .into(),
        hints_used: input.hints_used,
        interval_days: card.interval_days,
        due_date: card.due_date.clone(),
    };
    let task_id = format!("task-recall-{card_id}");
    if let Some(task) = snapshot
        .daily_plan
        .iter_mut()
        .find(|task| task.id == task_id)
    {
        task.completed = true;
    }
    workspace::commit(
        state,
        workspace::Update {
            revision,
            workspace: snapshot,
        },
        Some(event),
    )
    .await
}

#[utoipa::path(get, path = "/api/v1/revision/{card_id}/history",
    params(("card_id" = String, Path, description = "Recall card identifier")),
    responses((status = 200, description = "Latest 100 server-recorded reviews", body = [Object])))]
pub async fn history(
    State(state): State<ApiState>,
    Path(card_id): Path<String>,
) -> Result<Json<Vec<Value>>, StatusCode> {
    let rows = sqlx::query(
        "SELECT revision, recorded_at, rating, hints_used, interval_days, due_date
        FROM revision_events WHERE card_id=? ORDER BY revision DESC LIMIT 100",
    )
    .bind(card_id)
    .fetch_all(&state.pool)
    .await
    .map_err(super::internal_error)?;
    Ok(Json(
        rows.into_iter()
            .map(|row| {
                json!({
                    "revision": row.get::<i64,_>("revision"),
                    "recorded_at": row.get::<i64,_>("recorded_at"),
                    "rating": row.get::<String,_>("rating"),
                    "hints_used": row.get::<i64,_>("hints_used"),
                    "interval_days": row.get::<i64,_>("interval_days"),
                    "due_date": row.get::<String,_>("due_date")
                })
            })
            .collect(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use alpha_atlas_core::seed::create_default_state;

    #[tokio::test]
    async fn review_persists_and_old_revision_cannot_repeat_it() {
        let temp = tempfile::tempdir().unwrap();
        let pool = alpha_atlas_db::open(&temp.path().join("study.db"))
            .await
            .unwrap();
        let state = ApiState {
            pool,
            username: String::new(),
        };
        let snapshot = create_default_state();
        let card_id = snapshot.recall_cards[0].id.clone();
        let old_reps = snapshot.recall_cards[0].reps;
        workspace::write(
            State(state.clone()),
            Json(workspace::Update {
                revision: 0,
                workspace: snapshot,
            }),
        )
        .await
        .unwrap();
        let planned = plan(State(state.clone()), Json(PlanRequest { revision: 1 }))
            .await
            .unwrap()
            .0;
        let input = || {
            Json(ReviewRequest {
                revision: planned.revision,
                rating: RecallRating::Good,
                hints_used: 0,
            })
        };
        review(State(state.clone()), Path(card_id.clone()), input())
            .await
            .unwrap();
        let retry = review(State(state.clone()), Path(card_id.clone()), input()).await;
        assert!(matches!(retry, Err(StatusCode::CONFLICT)));
        let saved = current(&state).await.unwrap().1;
        assert_eq!(saved.recall_cards[0].reps, old_reps + 1);
        let records = history(State(state), Path(card_id)).await.unwrap().0;
        assert_eq!(records.len(), 1);
        assert_eq!(records[0]["rating"], "good");
    }
}
