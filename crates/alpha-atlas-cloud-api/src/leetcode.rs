use super::{now, Duration, SqlitePool, Submission, Value};
use reqwest::Client;
use serde_json::json;

const QUERY: &str = "
query AtlasProfile($username: String!) {
  matchedUser(username: $username) {
    username
    profile { realName userAvatar ranking reputation }
    submitStatsGlobal { acSubmissionNum { difficulty count } }
    languageProblemCount { languageName problemsSolved }
    userCalendar { activeYears streak totalActiveDays submissionCalendar }
    badges { name icon }
  }
  userContestRanking(username: $username) { rating globalRanking attendedContestsCount }
  recentAcSubmissionList(username: $username, limit: 20) { id title titleSlug timestamp }
}";

pub async fn run(pool: SqlitePool, username: String) {
    let client = match Client::builder()
        .user_agent("AlphaAtlas/0.1 (personal LeetCode profile sync)")
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(5))
        .timeout(Duration::from_secs(15))
        .build()
    {
        Ok(client) => client,
        Err(error) => {
            tracing::error!(%error, "could not initialize LeetCode client");
            return;
        }
    };
    loop {
        if let Err(error) = tick(&pool, &client, &username).await {
            tracing::error!(%error, "could not persist LeetCode sync state");
        }
        tokio::time::sleep(Duration::from_secs(60)).await;
    }
}

async fn tick(pool: &SqlitePool, client: &Client, username: &str) -> anyhow::Result<()> {
    sqlx::query("INSERT INTO leetcode_sync (username) VALUES (?) ON CONFLICT DO NOTHING")
        .bind(username)
        .execute(pool)
        .await?;
    let previous_failures: Option<i64> = sqlx::query_scalar(
        "UPDATE leetcode_sync SET next_attempt=? WHERE username=? AND next_attempt<=? RETURNING failures",
    ).bind(now() + 120).bind(username).bind(now()).fetch_optional(pool).await?;
    let Some(previous_failures) = previous_failures else {
        return Ok(());
    };
    match fetch(client, username).await {
        Ok((profile, submissions)) => {
            alpha_atlas_db::import(pool, submissions).await?;
            sqlx::query("UPDATE leetcode_sync SET profile_json=?, last_success=?, next_attempt=?, failures=0, last_error=NULL WHERE username=?")
                .bind(profile.to_string()).bind(now()).bind(now()+86_400).bind(username).execute(pool).await?;
            tracing::info!("LeetCode public data refreshed");
        }
        Err((error, retry_after)) => {
            let exponent = u32::try_from(previous_failures.clamp(0, 8)).unwrap_or_default();
            let delay = (300 * 2_i64.pow(exponent)).max(retry_after) + now().rem_euclid(31);
            sqlx::query("UPDATE leetcode_sync SET last_error=?, failures=failures+1, next_attempt=? WHERE username=?")
                .bind(error).bind(now().saturating_add(delay)).bind(username).execute(pool).await?;
            tracing::warn!(error, delay, "LeetCode public data refresh failed");
        }
    }
    Ok(())
}

async fn fetch(
    client: &Client,
    username: &str,
) -> Result<(Value, Vec<Submission>), (&'static str, i64)> {
    let response = client
        .post("https://leetcode.com/graphql/")
        .json(&json!({"query":QUERY,"variables":{"username":username}}))
        .send()
        .await
        .map_err(|_| ("network_unavailable", 0))?;
    if response.status() == reqwest::StatusCode::TOO_MANY_REQUESTS {
        let after = response
            .headers()
            .get(reqwest::header::RETRY_AFTER)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| {
                s.parse::<i64>().ok().or_else(|| {
                    chrono::DateTime::parse_from_rfc2822(s)
                        .ok()
                        .map(|time| time.timestamp().saturating_sub(now()))
                })
            })
            .unwrap_or(3600);
        return Err(("rate_limited", after.max(0)));
    }
    if !response.status().is_success() {
        return Err(("provider_http_error", 0));
    }
    let body: Value = response
        .json()
        .await
        .map_err(|_| ("invalid_provider_response", 0))?;
    let data = &body["data"];
    let profile = &data["matchedUser"];
    if body["errors"]
        .as_array()
        .is_some_and(|errors| !errors.is_empty())
        || !profile["username"]
            .as_str()
            .is_some_and(|name| name.eq_ignore_ascii_case(username))
    {
        return Err(("invalid_provider_response", 0));
    }
    let items = data["recentAcSubmissionList"]
        .as_array()
        .ok_or(("invalid_provider_response", 0))?;
    let submissions = items
        .iter()
        .map(|item| {
            let number = |key: &str| {
                item[key]
                    .as_i64()
                    .or_else(|| item[key].as_str()?.parse().ok())
            };
            serde_json::from_value(json!({"id":number("id"),"timestamp":number("timestamp"),
            "title":item["title"],"slug":item["titleSlug"],"status":"Accepted"}))
            .map_err(|_| ("invalid_provider_response", 0))
        })
        .collect::<Result<Vec<_>, _>>()?;
    Ok((
        json!({"profile":profile,"contest_ranking":data["userContestRanking"]}),
        submissions,
    ))
}
