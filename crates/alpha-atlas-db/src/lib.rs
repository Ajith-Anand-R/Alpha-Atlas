//! SQLite persistence for LeetCode submissions and profile snapshots.

use chrono::{FixedOffset, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use sqlx::{Row, SqlitePool};
use std::path::Path;
use std::time::Duration;

/// A submission from the historical export or public provider.
#[derive(Deserialize)]
pub struct Submission {
    id: i64,
    title: String,
    slug: String,
    status: String,
    timestamp: i64,
    language: Option<String>,
    runtime: Option<String>,
    memory: Option<String>,
}

/// Historical LeetCode export.
#[derive(Deserialize)]
pub struct Export {
    /// Submission records from the export.
    pub submissions: Vec<Submission>,
}

/// Activity from stored submissions, grouped by Asia/Kolkata date.
#[derive(Serialize)]
pub struct Day {
    day: String,
    submissions: i64,
    accepted: i64,
}

/// Statistics based on the imported and publicly available submission records.
#[derive(Serialize)]
pub struct Summary {
    submissions: i64,
    attempted: i64,
    solved: i64,
    accepted: i64,
    non_accepted: i64,
    active_days: usize,
    current_streak: u32,
    accepted_streak: u32,
    longest_streak: u32,
    activity: Vec<Day>,
}

/// Opens and migrates Atlas's local SQLite database.
///
/// # Errors
/// Returns an error if the database is unavailable or migration fails.
pub async fn open(path: &Path) -> Result<SqlitePool, sqlx::Error> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .busy_timeout(Duration::from_secs(5));
    let pool = SqlitePoolOptions::new()
        .max_connections(4)
        .connect_with(options)
        .await?;
    let mut tx = pool.begin().await?;
    sqlx::raw_sql(include_str!("../migrations/001_leetcode.sql"))
        .execute(&mut *tx)
        .await?;
    sqlx::raw_sql(include_str!("../migrations/002_workspace.sql"))
        .execute(&mut *tx)
        .await?;
    sqlx::raw_sql(include_str!("../migrations/003_devices_vault.sql"))
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(pool)
}

/// Imports submissions atomically and fills previously missing metadata.
///
/// # Errors
/// Returns an error if storage fails.
pub async fn import(pool: &SqlitePool, submissions: Vec<Submission>) -> Result<u64, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let mut inserted = 0;
    for row in submissions {
        sqlx::query("INSERT INTO problems VALUES (?, ?) ON CONFLICT(slug) DO NOTHING")
            .bind(&row.slug)
            .bind(row.title)
            .execute(&mut *tx)
            .await?;
        inserted += sqlx::query(
            "INSERT INTO submissions (id, slug, submitted_at, verdict, language, runtime, memory)
             VALUES (?, ?, ?, ?, NULLIF(?, 'N/A'), NULLIF(?, 'N/A'), NULLIF(?, 'N/A'))
             ON CONFLICT(id) DO NOTHING",
        )
        .bind(row.id)
        .bind(&row.slug)
        .bind(row.timestamp)
        .bind(row.status)
        .bind(&row.language)
        .bind(&row.runtime)
        .bind(&row.memory)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        sqlx::query(
            "UPDATE submissions SET language=COALESCE(language,NULLIF(?, 'N/A')),
             runtime=COALESCE(runtime,NULLIF(?, 'N/A')), memory=COALESCE(memory,NULLIF(?, 'N/A'))
             WHERE id=? AND slug=? AND (language IS NULL OR runtime IS NULL OR memory IS NULL)",
        )
        .bind(row.language)
        .bind(row.runtime)
        .bind(row.memory)
        .bind(row.id)
        .bind(row.slug)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok(inserted)
}

fn streak(days: impl IntoIterator<Item = NaiveDate>, today: NaiveDate) -> (u32, u32) {
    let mut last = None;
    let mut current = 0;
    let mut longest = 0;
    for day in days.into_iter().filter(|day| *day <= today) {
        current = if day.pred_opt() == last {
            current + 1
        } else {
            1
        };
        longest = longest.max(current);
        last = Some(day);
    }
    if last != Some(today) && last != today.pred_opt() {
        current = 0;
    }
    (current, longest)
}

/// Calculates submission and activity statistics from a single read snapshot.
///
/// # Errors
/// Returns an error if the database query fails.
pub async fn summary(pool: &SqlitePool) -> Result<Summary, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let (submissions, attempted, solved, accepted): (i64, i64, i64, i64) = sqlx::query_as(
        "SELECT COUNT(*), COUNT(DISTINCT slug),
          COUNT(DISTINCT CASE WHEN verdict='Accepted' THEN slug END),
          COUNT(CASE WHEN verdict='Accepted' THEN 1 END) FROM submissions",
    )
    .fetch_one(&mut *tx)
    .await?;
    let activity = sqlx::query(
        "SELECT date(submitted_at,'unixepoch','+330 minutes') AS day, COUNT(*) AS submissions,
           COUNT(CASE WHEN verdict='Accepted' THEN 1 END) AS accepted
         FROM submissions WHERE day IS NOT NULL GROUP BY day ORDER BY day",
    )
    .fetch_all(&mut *tx)
    .await?
    .into_iter()
    .map(|row| Day {
        day: row.get("day"),
        submissions: row.get("submissions"),
        accepted: row.get("accepted"),
    })
    .collect::<Vec<_>>();
    tx.commit().await?;
    let today = Utc::now()
        .with_timezone(&FixedOffset::east_opt(19_800).expect("IST offset"))
        .date_naive();
    let dates = |accepted_only: bool| {
        activity
            .iter()
            .filter(move |d| !accepted_only || d.accepted > 0)
            .filter_map(|d| d.day.parse().ok())
    };
    let (current_streak, longest_streak) = streak(dates(false), today);
    let (accepted_streak, _) = streak(dates(true), today);
    Ok(Summary {
        submissions,
        attempted,
        solved,
        accepted,
        non_accepted: submissions - accepted,
        active_days: activity.len(),
        current_streak,
        accepted_streak,
        longest_streak,
        activity,
    })
}

/// Returns the storage crate version.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Returns the core domain crate version.
pub const fn core_version() -> &'static str {
    alpha_atlas_core::version()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn yesterday_keeps_current_streak() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 24).unwrap();
        let yesterday = today.pred_opt().unwrap();
        let earlier = yesterday.pred_opt().unwrap();
        assert_eq!(streak([earlier, yesterday], today), (2, 2));
        assert_eq!(streak([earlier], today), (0, 1));
        assert_eq!(streak([today.succ_opt().unwrap()], today), (0, 0));
    }
}
