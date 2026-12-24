//! Live LeetCode problem fetcher (with local disk cache) and local OpenJDK 21
//! execution harness for LeetCode-style `class Solution` submissions.

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

use super::{cloud_sync, AppState};

const COMPILE_TIMEOUT: Duration = Duration::from_secs(10);
const RUN_TIMEOUT: Duration = Duration::from_secs(8);
const MAX_OUTPUT_BYTES: usize = 256 * 1024;
const LC_GRAPHQL_URL: &str = "https://leetcode.com/graphql";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcMetaParam {
    pub name: String,
    #[serde(rename = "type")]
    pub param_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcProblemDetail {
    pub question_id: String,
    pub question_frontend_id: String,
    pub title: String,
    pub title_slug: String,
    pub difficulty: String,
    pub is_paid_only: bool,
    pub likes: u64,
    pub dislikes: u64,
    pub ac_rate: String,
    pub total_accepted: String,
    pub total_submission: String,
    pub topic_tags: Vec<String>,
    pub hints: Vec<String>,
    pub content_html: String,
    pub java_code: String,
    pub sample_testcase: String,
    pub example_testcases: Vec<String>,
    pub expected_outputs: Vec<String>,
    pub meta_data: String,
    pub method_name: String,
    pub params: Vec<LcMetaParam>,
    pub return_type: String,
    pub output_param_index: Option<usize>,
    pub from_cache: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcCaseResult {
    pub index: usize,
    pub input: String,
    pub expected: String,
    pub output: String,
    pub stdout: String,
    pub error: String,
    pub passed: Option<bool>,
    pub runtime_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcRunResponse {
    pub status: String, // "Accepted" | "Wrong Answer" | "Compile Error" | "Runtime Error" | "Time Limit Exceeded" | "Ran"
    pub success: bool,
    pub compile_error: String,
    pub total_runtime_ms: u64,
    pub passed_count: usize,
    pub total_count: usize,
    pub cases: Vec<LcCaseResult>,
    pub jdk_version: String,
}

fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("lc_cache");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn sanitize_cache_key(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect()
}

fn decode_html_entities(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&#34;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
}

fn strip_html_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for ch in s.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    decode_html_entities(&out)
}

fn extract_expected_outputs(html: &str) -> Vec<String> {
    let mut results = Vec::new();
    let lower = html.to_ascii_lowercase();
    let mut search_from = 0usize;

    while let Some(rel_idx) = lower[search_from..].find("output:") {
        let start = search_from + rel_idx + "output:".len();
        // Advance past closing </strong> or </b> tag if immediately present
        let rest_orig = &html[start..];
        let rest_lower = &lower[start..];

        // Find the end of the Output line (either Explanation:, <br, </p, </pre, \n)
        let mut end = rest_orig.len();
        for marker in [
            "<strong>explanation",
            "<b>explanation",
            "explanation:",
            "<br",
            "</pre>",
            "</p>",
            "\n",
        ] {
            if let Some(pos) = rest_lower.find(marker) {
                // Skip leading whitespace/tags before deciding if newline is truly after value
                if marker == "\n" {
                    let candidate = strip_html_tags(&rest_orig[..pos]).trim().to_string();
                    if candidate.is_empty() {
                        continue;
                    }
                }
                if pos < end {
                    end = pos;
                }
            }
        }

        let val = strip_html_tags(&rest_orig[..end]).trim().to_string();
        if !val.is_empty() {
            results.push(val);
        }
        search_from = start + end.max(1);
    }

    results
}

fn parse_meta_data(meta_raw: &str) -> (String, Vec<LcMetaParam>, String, Option<usize>) {
    let Ok(val) = serde_json::from_str::<Value>(meta_raw) else {
        return (String::new(), Vec::new(), String::new(), None);
    };
    let method_name = val
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let params = val
        .get("params")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|p| {
                    let name = p.get("name").and_then(Value::as_str)?;
                    let param_type = p.get("type").and_then(Value::as_str)?;
                    Some(LcMetaParam {
                        name: name.to_string(),
                        param_type: param_type.to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    let return_type = val
        .get("return")
        .and_then(|r| r.get("type"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let output_param_index = val
        .get("output")
        .and_then(|o| o.get("paramindex"))
        .and_then(Value::as_u64)
        .map(|n| n as usize);
    (method_name, params, return_type, output_param_index)
}

async fn graphql_post(client: &reqwest::Client, body: Value) -> Result<Value, String> {
    let resp = client
        .post(LC_GRAPHQL_URL)
        .header("Content-Type", "application/json")
        .header("Referer", "https://leetcode.com/problemset/")
        .header(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        )
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Network error reaching LeetCode: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("LeetCode returned HTTP {}", resp.status()));
    }
    resp.json::<Value>()
        .await
        .map_err(|e| format!("Invalid JSON from LeetCode: {e}"))
}

async fn resolve_slug(client: &reqwest::Client, query: &str) -> Result<String, String> {
    let trimmed = query.trim().trim_start_matches('#').trim();
    if trimmed.is_empty() {
        return Err("Enter a LeetCode question number or slug.".to_string());
    }

    if trimmed.eq_ignore_ascii_case("random") {
        let skip = (Uuid::new_v4().as_u128() % 2800) as u64;
        let body = serde_json::json!({
            "query": "query randomQ($limit: Int, $skip: Int) { questionList(categorySlug: \"\", limit: $limit, skip: $skip, filters: {}) { data { titleSlug isPaidOnly } } }",
            "variables": { "limit": 10, "skip": skip }
        });
        let json = graphql_post(client, body).await?;
        let arr = json
            .pointer("/data/questionList/data")
            .and_then(Value::as_array)
            .ok_or_else(|| "Unable to pick a random problem.".to_string())?;
        for item in arr {
            let paid = item.get("isPaidOnly").and_then(Value::as_bool).unwrap_or(false);
            if !paid {
                if let Some(slug) = item.get("titleSlug").and_then(Value::as_str) {
                    return Ok(slug.to_string());
                }
            }
        }
        return arr
            .first()
            .and_then(|i| i.get("titleSlug"))
            .and_then(Value::as_str)
            .map(ToOwned::to_owned)
            .ok_or_else(|| "No random problem found.".to_string());
    }

    // If numeric, search by questionFrontendId exact match
    if trimmed.chars().all(|c| c.is_ascii_digit()) {
        let body = serde_json::json!({
            "query": "query findById($filters: QuestionListFilterInput, $limit: Int) { questionList(categorySlug: \"\", limit: $limit, skip: 0, filters: $filters) { data { questionFrontendId titleSlug } } }",
            "variables": {
                "limit": 50,
                "filters": { "searchKeywords": trimmed }
            }
        });
        let json = graphql_post(client, body).await?;
        let arr = json
            .pointer("/data/questionList/data")
            .and_then(Value::as_array)
            .ok_or_else(|| format!("LeetCode problem #{trimmed} not found."))?;
        for item in arr {
            if item.get("questionFrontendId").and_then(Value::as_str) == Some(trimmed) {
                if let Some(slug) = item.get("titleSlug").and_then(Value::as_str) {
                    return Ok(slug.to_string());
                }
            }
        }
        // Fallback: try direct skip = num - 1
        if let Ok(num) = trimmed.parse::<u64>() {
            if num > 0 {
                let body2 = serde_json::json!({
                    "query": "query findBySkip($limit: Int, $skip: Int) { questionList(categorySlug: \"\", limit: $limit, skip: $skip, filters: {}) { data { questionFrontendId titleSlug } } }",
                    "variables": { "limit": 5, "skip": num.saturating_sub(1) }
                });
                if let Ok(json2) = graphql_post(client, body2).await {
                    if let Some(arr2) = json2.pointer("/data/questionList/data").and_then(Value::as_array) {
                        for item in arr2 {
                            if item.get("questionFrontendId").and_then(Value::as_str) == Some(trimmed) {
                                if let Some(slug) = item.get("titleSlug").and_then(Value::as_str) {
                                    return Ok(slug.to_string());
                                }
                            }
                        }
                    }
                }
            }
        }
        return Err(format!("LeetCode problem #{trimmed} was not found."));
    }

    // If URL was pasted, extract slug
    if let Some(idx) = trimmed.find("/problems/") {
        let after = &trimmed[idx + "/problems/".len()..];
        let slug = after.split('/').next().unwrap_or("").trim();
        if !slug.is_empty() {
            return Ok(slug.to_string());
        }
    }

    // Otherwise assume it's a slug or search phrase
    if trimmed.contains(' ') {
        let body = serde_json::json!({
            "query": "query findByTitle($filters: QuestionListFilterInput, $limit: Int) { questionList(categorySlug: \"\", limit: $limit, skip: 0, filters: $filters) { data { titleSlug } } }",
            "variables": { "limit": 1, "filters": { "searchKeywords": trimmed } }
        });
        let json = graphql_post(client, body).await?;
        if let Some(slug) = json
            .pointer("/data/questionList/data/0/titleSlug")
            .and_then(Value::as_str)
        {
            return Ok(slug.to_string());
        }
    }

    Ok(trimmed.to_ascii_lowercase())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcCatalogStats {
    pub available: bool,
    pub total: i64,
    pub free_count: i64,
    pub paid_count: i64,
    pub updated_at: i64,
    pub raw_bytes: i64,
    pub compressed_bytes: i64,
    pub db_bytes: i64,
    pub archive_gz_bytes: i64,
    pub compression: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcCatalogItem {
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcCatalogListResponse {
    pub total: i64,
    pub offset: i64,
    pub limit: i64,
    pub items: Vec<LcCatalogItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcCatalogTag {
    pub name: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LcCatalogNeighbor {
    pub frontend_id: String,
    pub title: String,
    pub difficulty: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LcCloudProblemGz {
    pub frontend_id: String,
    pub gzip_b64: String,
}

#[tauri::command]
pub async fn lc_catalog_stats(state: State<'_, AppState>) -> Result<LcCatalogStats, String> {
    let pairing = cloud_sync::read_pairing(&state)?;
    let (client, mut url) = cloud_sync::transport(&pairing)?;
    url.set_path("/api/v1/leetcode/catalog/stats");
    client
        .get(url)
        .bearer_auth(pairing.token)
        .send()
        .await
        .map_err(cloud_sync::connection_error)?
        .error_for_status()
        .map_err(cloud_sync::connection_error)?
        .json::<LcCatalogStats>()
        .await
        .map_err(cloud_sync::connection_error)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn lc_catalog_list(
    state: State<'_, AppState>,
    q: Option<String>,
    difficulty: Option<String>,
    tag: Option<String>,
    paid: Option<String>,
    limit: Option<i64>,
    offset: Option<i64>,
) -> Result<LcCatalogListResponse, String> {
    let pairing = cloud_sync::read_pairing(&state)?;
    let (client, mut url) = cloud_sync::transport(&pairing)?;
    url.set_path("/api/v1/leetcode/catalog/list");
    {
        let mut pairs = url.query_pairs_mut();
        if let Some(ref v) = q {
            if !v.trim().is_empty() {
                pairs.append_pair("q", v.trim());
            }
        }
        if let Some(ref v) = difficulty {
            if !v.trim().is_empty() && v != "all" {
                pairs.append_pair("difficulty", v.trim());
            }
        }
        if let Some(ref v) = tag {
            if !v.trim().is_empty() && v != "all" {
                pairs.append_pair("tag", v.trim());
            }
        }
        if let Some(ref v) = paid {
            if !v.trim().is_empty() && v != "all" {
                pairs.append_pair("paid", v.trim());
            }
        }
        if let Some(v) = limit {
            pairs.append_pair("limit", &v.to_string());
        }
        if let Some(v) = offset {
            pairs.append_pair("offset", &v.to_string());
        }
    }
    client
        .get(url)
        .bearer_auth(pairing.token)
        .send()
        .await
        .map_err(cloud_sync::connection_error)?
        .error_for_status()
        .map_err(cloud_sync::connection_error)?
        .json::<LcCatalogListResponse>()
        .await
        .map_err(cloud_sync::connection_error)
}

#[tauri::command]
pub async fn lc_catalog_tags(state: State<'_, AppState>) -> Result<Vec<LcCatalogTag>, String> {
    let pairing = cloud_sync::read_pairing(&state)?;
    let (client, mut url) = cloud_sync::transport(&pairing)?;
    url.set_path("/api/v1/leetcode/catalog/tags");
    let body: Value = client
        .get(url)
        .bearer_auth(pairing.token)
        .send()
        .await
        .map_err(cloud_sync::connection_error)?
        .error_for_status()
        .map_err(cloud_sync::connection_error)?
        .json()
        .await
        .map_err(cloud_sync::connection_error)?;
    let tags = body
        .get("tags")
        .cloned()
        .unwrap_or_else(|| Value::Array(Vec::new()));
    serde_json::from_value(tags).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn lc_catalog_neighbor(
    state: State<'_, AppState>,
    id: String,
    dir: String,
) -> Result<LcCatalogNeighbor, String> {
    let pairing = cloud_sync::read_pairing(&state)?;
    let (client, mut url) = cloud_sync::transport(&pairing)?;
    let clean_id = id.trim().trim_start_matches('#');
    let clean_dir = if dir.eq_ignore_ascii_case("prev") {
        "prev"
    } else {
        "next"
    };
    url.set_path(&format!(
        "/api/v1/leetcode/catalog/neighbor/{clean_id}/{clean_dir}"
    ));
    client
        .get(url)
        .bearer_auth(pairing.token)
        .send()
        .await
        .map_err(cloud_sync::connection_error)?
        .error_for_status()
        .map_err(cloud_sync::connection_error)?
        .json::<LcCatalogNeighbor>()
        .await
        .map_err(cloud_sync::connection_error)
}

#[tauri::command]
pub async fn lc_catalog_fetch_problem_gz(
    state: State<'_, AppState>,
    query: String,
) -> Result<Option<LcCloudProblemGz>, String> {
    let pairing = cloud_sync::read_pairing(&state)?;
    let (client, mut url) = cloud_sync::transport(&pairing)?;
    let clean = query.trim().trim_start_matches('#').trim();
    if clean.is_empty() {
        return Err("Empty query".into());
    }
    url.set_path(&format!("/api/v1/leetcode/catalog/problem/{clean}"));
    let resp = client
        .get(url)
        .bearer_auth(pairing.token)
        .send()
        .await
        .map_err(cloud_sync::connection_error)?;
    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let resp = resp
        .error_for_status()
        .map_err(cloud_sync::connection_error)?;
    let frontend_id = resp
        .headers()
        .get("x-atlas-lc-id")
        .and_then(|v| v.to_str().ok())
        .unwrap_or(clean)
        .to_string();
    let bytes = resp.bytes().await.map_err(cloud_sync::connection_error)?;
    Ok(Some(LcCloudProblemGz {
        frontend_id,
        gzip_b64: BASE64.encode(bytes),
    }))
}

#[tauri::command]
pub async fn fetch_leetcode_problem(
    app: AppHandle,
    query: String,
    force_refresh: Option<bool>,
) -> Result<LcProblemDetail, String> {
    let trimmed = query.trim().trim_start_matches('#').trim().to_string();
    let refresh = force_refresh.unwrap_or(false);
    let cdir = cache_dir(&app)?;
    let is_random = trimmed.eq_ignore_ascii_case("random");

    if !refresh && !is_random {
        let key = sanitize_cache_key(&trimmed.to_ascii_lowercase());
        if !key.is_empty() {
            let cache_file = cdir.join(format!("{key}.json"));
            if let Ok(raw) = fs::read_to_string(&cache_file) {
                if let Ok(mut detail) = serde_json::from_str::<LcProblemDetail>(&raw) {
                    detail.from_cache = true;
                    return Ok(detail);
                }
            }
        }
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let slug = resolve_slug(&client, &trimmed).await?;

    if !refresh {
        let slug_file = cdir.join(format!("{}.json", sanitize_cache_key(&slug)));
        if let Ok(raw) = fs::read_to_string(&slug_file) {
            if let Ok(mut detail) = serde_json::from_str::<LcProblemDetail>(&raw) {
                detail.from_cache = true;
                return Ok(detail);
            }
        }
    }

    let body = serde_json::json!({
        "query": "query q($titleSlug: String!) { question(titleSlug: $titleSlug) { questionId questionFrontendId title titleSlug difficulty likes dislikes isPaidOnly topicTags { name } stats hints sampleTestCase exampleTestcaseList metaData content codeSnippets { langSlug code } } }",
        "variables": { "titleSlug": slug }
    });

    let json = graphql_post(&client, body).await?;
    let q = json
        .pointer("/data/question")
        .filter(|v| !v.is_null())
        .ok_or_else(|| format!("LeetCode problem '{slug}' not found."))?;

    let question_id = q.get("questionId").and_then(Value::as_str).unwrap_or("").to_string();
    let question_frontend_id = q
        .get("questionFrontendId")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let title = q.get("title").and_then(Value::as_str).unwrap_or("").to_string();
    let title_slug = q.get("titleSlug").and_then(Value::as_str).unwrap_or(&slug).to_string();
    let difficulty = q.get("difficulty").and_then(Value::as_str).unwrap_or("Medium").to_string();
    let is_paid_only = q.get("isPaidOnly").and_then(Value::as_bool).unwrap_or(false);
    let likes = q.get("likes").and_then(Value::as_u64).unwrap_or(0);
    let dislikes = q.get("dislikes").and_then(Value::as_u64).unwrap_or(0);

    let stats_str = q.get("stats").and_then(Value::as_str).unwrap_or("{}");
    let stats_val = serde_json::from_str::<Value>(stats_str).unwrap_or(Value::Null);
    let ac_rate = stats_val.get("acRate").and_then(Value::as_str).unwrap_or("—").to_string();
    let total_accepted = stats_val
        .get("totalAccepted")
        .and_then(Value::as_str)
        .unwrap_or("—")
        .to_string();
    let total_submission = stats_val
        .get("totalSubmission")
        .and_then(Value::as_str)
        .unwrap_or("—")
        .to_string();

    let topic_tags = q
        .get("topicTags")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|t| t.get("name").and_then(Value::as_str).map(ToOwned::to_owned))
                .collect()
        })
        .unwrap_or_default();

    let hints = q
        .get("hints")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|h| h.as_str().map(ToOwned::to_owned))
                .collect()
        })
        .unwrap_or_default();

    let content_html = q
        .get("content")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let java_code = q
        .get("codeSnippets")
        .and_then(Value::as_array)
        .and_then(|arr| {
            arr.iter().find(|s| s.get("langSlug").and_then(Value::as_str) == Some("java"))
        })
        .and_then(|s| s.get("code").and_then(Value::as_str))
        .unwrap_or("class Solution {\n    // Premium or unsupported starter snippet\n}")
        .to_string();

    let sample_testcase = q
        .get("sampleTestCase")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let example_testcases = q
        .get("exampleTestcaseList")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(ToOwned::to_owned))
                .collect()
        })
        .unwrap_or_else(|| {
            if sample_testcase.is_empty() {
                Vec::new()
            } else {
                vec![sample_testcase.clone()]
            }
        });

    let expected_outputs = extract_expected_outputs(&content_html);
    let meta_data = q.get("metaData").and_then(Value::as_str).unwrap_or("{}").to_string();
    let (method_name, params, return_type, output_param_index) = parse_meta_data(&meta_data);

    let detail = LcProblemDetail {
        question_id,
        question_frontend_id: question_frontend_id.clone(),
        title,
        title_slug: title_slug.clone(),
        difficulty,
        is_paid_only,
        likes,
        dislikes,
        ac_rate,
        total_accepted,
        total_submission,
        topic_tags,
        hints,
        content_html,
        java_code,
        sample_testcase,
        example_testcases,
        expected_outputs,
        meta_data,
        method_name,
        params,
        return_type,
        output_param_index,
        from_cache: false,
    };

    if let Ok(serialized) = serde_json::to_string(&detail) {
        if !question_frontend_id.is_empty() {
            let _ = fs::write(
                cdir.join(format!("{}.json", sanitize_cache_key(&question_frontend_id))),
                &serialized,
            );
        }
        if !title_slug.is_empty() {
            let _ = fs::write(
                cdir.join(format!("{}.json", sanitize_cache_key(&title_slug))),
                &serialized,
            );
        }
    }

    Ok(detail)
}

fn read_capped<R: std::io::Read>(mut reader: R) -> String {
    let mut buf = Vec::with_capacity(8192);
    let mut chunk = [0_u8; 4096];
    let mut truncated = false;
    loop {
        match reader.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                let remaining = MAX_OUTPUT_BYTES.saturating_sub(buf.len());
                if remaining == 0 {
                    truncated = true;
                    break;
                }
                let take = n.min(remaining);
                buf.extend_from_slice(&chunk[..take]);
                if take < n {
                    truncated = true;
                    break;
                }
            }
        }
    }
    let mut text = String::from_utf8_lossy(&buf).to_string();
    if truncated {
        text.push_str("\n...[output truncated]...");
    }
    text
}

fn wait_with_timeout(
    child: &mut std::process::Child,
    timeout: Duration,
) -> (Option<std::process::ExitStatus>, bool) {
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return (Some(status), false),
            Ok(None) => {
                if start.elapsed() >= timeout {
                    let _ = child.kill();
                    let _ = child.wait();
                    return (None, true);
                }
                std::thread::sleep(Duration::from_millis(15));
            }
            Err(_) => return (None, false),
        }
    }
}

fn java_string_literal(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            _ => out.push(ch),
        }
    }
    out.push('"');
    out
}

fn normalize_for_compare(s: &str) -> String {
    let t = s.trim();
    if t.is_empty() {
        return String::new();
    }
    // Remove whitespace outside quoted strings
    let mut out = String::with_capacity(t.len());
    let mut in_str = false;
    let mut prev_esc = false;
    for ch in t.chars() {
        if in_str {
            out.push(ch);
            if prev_esc {
                prev_esc = false;
            } else if ch == '\\' {
                prev_esc = true;
            } else if ch == '"' {
                in_str = false;
            }
        } else if ch == '"' {
            in_str = true;
            out.push(ch);
        } else if !ch.is_whitespace() {
            out.push(ch);
        }
    }
    out
}

fn values_match(expected: &str, actual: &str, return_type: &str) -> bool {
    let ne = normalize_for_compare(expected);
    let na = normalize_for_compare(actual);
    if ne == na {
        return true;
    }
    if return_type == "double" {
        if let (Ok(e), Ok(a)) = (ne.parse::<f64>(), na.parse::<f64>()) {
            return (e - a).abs() <= 1e-5;
        }
    }
    // Handle case where expected is unquoted string vs quoted string
    if (ne.starts_with('"') && ne.ends_with('"') && !na.starts_with('"'))
        || (na.starts_with('"') && na.ends_with('"') && !ne.starts_with('"'))
    {
        return ne.trim_matches('"') == na.trim_matches('"');
    }
    false
}

fn java_param_expr(lc_type: &str, line_var: &str) -> Option<(String, String)> {
    // Returns (Java variable type, Java conversion expression)
    let expr = match lc_type {
        "integer" => ("int", format!("Integer.parseInt({line_var}.trim())")),
        "long" => ("long", format!("Long.parseLong({line_var}.trim())")),
        "double" => ("double", format!("Double.parseDouble({line_var}.trim())")),
        "boolean" => ("boolean", format!("Boolean.parseBoolean({line_var}.trim())")),
        "character" => ("char", format!("__LcCodec.parseChar({line_var})")),
        "string" => ("String", format!("__LcCodec.parseString({line_var})")),
        "integer[]" => ("int[]", format!("__LcCodec.parseIntArray({line_var})")),
        "long[]" => ("long[]", format!("__LcCodec.parseLongArray({line_var})")),
        "double[]" => ("double[]", format!("__LcCodec.parseDoubleArray({line_var})")),
        "boolean[]" => ("boolean[]", format!("__LcCodec.parseBoolArray({line_var})")),
        "character[]" => ("char[]", format!("__LcCodec.parseCharArray({line_var})")),
        "string[]" => ("String[]", format!("__LcCodec.parseStringArray({line_var})")),
        "integer[][]" => ("int[][]", format!("__LcCodec.parseInt2D({line_var})")),
        "long[][]" => ("long[][]", format!("__LcCodec.parseLong2D({line_var})")),
        "double[][]" => ("double[][]", format!("__LcCodec.parseDouble2D({line_var})")),
        "boolean[][]" => ("boolean[][]", format!("__LcCodec.parseBool2D({line_var})")),
        "character[][]" => ("char[][]", format!("__LcCodec.parseChar2D({line_var})")),
        "string[][]" => ("String[][]", format!("__LcCodec.parseString2D({line_var})")),
        "list<integer>" => ("List<Integer>", format!("__LcCodec.parseIntList({line_var})")),
        "list<long>" => ("List<Long>", format!("__LcCodec.parseLongList({line_var})")),
        "list<double>" => ("List<Double>", format!("__LcCodec.parseDoubleList({line_var})")),
        "list<boolean>" => ("List<Boolean>", format!("__LcCodec.parseBoolList({line_var})")),
        "list<string>" => ("List<String>", format!("__LcCodec.parseStringList({line_var})")),
        "list<list<integer>>" => ("List<List<Integer>>", format!("__LcCodec.parseInt2DList({line_var})")),
        "list<list<string>>" => ("List<List<String>>", format!("__LcCodec.parseString2DList({line_var})")),
        "list<list<double>>" => ("List<List<Double>>", format!("__LcCodec.parseDouble2DList({line_var})")),
        "ListNode" => ("ListNode", format!("__LcCodec.parseListNode({line_var})")),
        "ListNode[]" => ("ListNode[]", format!("__LcCodec.parseListNodeArray({line_var})")),
        "TreeNode" => ("TreeNode", format!("__LcCodec.parseTreeNode({line_var})")),
        _ => return None,
    };
    Some((expr.0.to_string(), expr.1))
}

fn generate_harness_source(
    user_code: &str,
    method_name: &str,
    params: &[LcMetaParam],
    return_type: &str,
    output_param_index: Option<usize>,
    test_cases: &[String],
) -> Result<String, String> {
    if method_name.is_empty() || params.is_empty() {
        return Err("Unsupported problem signature for auto-harness (e.g., design class). Add a main() method or run in Java Studio.".to_string());
    }

    let cleaned_user = user_code
        .replace("public class Solution", "class Solution")
        .replace("public final class Solution", "final class Solution");

    let needs_list_node = params.iter().any(|p| p.param_type.contains("ListNode"))
        || return_type.contains("ListNode")
        || cleaned_user.contains("ListNode");
    let defines_list_node = cleaned_user.contains("class ListNode");

    let needs_tree_node = params.iter().any(|p| p.param_type.contains("TreeNode"))
        || return_type.contains("TreeNode")
        || cleaned_user.contains("TreeNode");
    let defines_tree_node = cleaned_user.contains("class TreeNode");

    let mut case_array_items = Vec::new();
    for tc in test_cases {
        case_array_items.push(java_string_literal(tc));
    }

    let mut call_setup = String::new();
    let mut call_args = Vec::new();
    for (i, p) in params.iter().enumerate() {
        let Some((java_ty, expr)) = java_param_expr(&p.param_type, &format!("__lines[{i}]")) else {
            return Err(format!(
                "Parameter type '{}' ({}) is not yet supported by the local Java harness.",
                p.param_type, p.name
            ));
        };
        call_setup.push_str(&format!(
            "                if (__lines.length <= {i}) throw new IllegalArgumentException(\"Missing input line for parameter '{name}'\");\n                {java_ty} __p{i} = {expr};\n",
            name = p.name
        ));
        call_args.push(format!("__p{i}"));
    }

    let invocation = if return_type == "void" {
        let idx = output_param_index.unwrap_or(0).min(params.len() - 1);
        format!(
            "                __sol.{method_name}({});\n                __formatted = __LcCodec.format(__p{idx});",
            call_args.join(", ")
        )
    } else {
        format!(
            "                Object __ret = __sol.{method_name}({});\n                __formatted = __LcCodec.format(__ret);",
            call_args.join(", ")
        )
    };

    let list_node_def = if needs_list_node && !defines_list_node {
        r#"
class ListNode {
    int val;
    ListNode next;
    ListNode() {}
    ListNode(int val) { this.val = val; }
    ListNode(int val, ListNode next) { this.val = val; this.next = next; }
}
"#
    } else {
        ""
    };

    let tree_node_def = if needs_tree_node && !defines_tree_node {
        r#"
class TreeNode {
    int val;
    TreeNode left;
    TreeNode right;
    TreeNode() {}
    TreeNode(int val) { this.val = val; }
    TreeNode(int val, TreeNode left, TreeNode right) {
        this.val = val;
        this.left = left;
        this.right = right;
    }
}
"#
    } else {
        ""
    };

    let list_node_codec = if needs_list_node {
        r#"
    static ListNode parseListNode(String s) {
        int[] arr = parseIntArray(s);
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int v : arr) { cur.next = new ListNode(v); cur = cur.next; }
        return dummy.next;
    }
    static ListNode[] parseListNodeArray(String s) {
        int[][] arr = parseInt2D(s);
        ListNode[] out = new ListNode[arr.length];
        for (int i = 0; i < arr.length; i++) {
            ListNode dummy = new ListNode(0), cur = dummy;
            for (int v : arr[i]) { cur.next = new ListNode(v); cur = cur.next; }
            out[i] = dummy.next;
        }
        return out;
    }
"#
    } else {
        r#"
    static Object parseListNode(String s) { return null; }
    static Object parseListNodeArray(String s) { return null; }
"#
    };

    let tree_node_codec = if needs_tree_node {
        r#"
    static TreeNode parseTreeNode(String s) {
        List<String> parts = splitTopLevel(s);
        if (parts.isEmpty() || parts.get(0).trim().equals("null")) return null;
        TreeNode root = new TreeNode(Integer.parseInt(parts.get(0).trim()));
        Queue<TreeNode> q = new ArrayDeque<>();
        q.add(root);
        int i = 1;
        while (!q.isEmpty() && i < parts.size()) {
            TreeNode node = q.poll();
            if (i < parts.size()) {
                String t = parts.get(i++).trim();
                if (!t.equals("null") && !t.isEmpty()) {
                    node.left = new TreeNode(Integer.parseInt(t));
                    q.add(node.left);
                }
            }
            if (i < parts.size()) {
                String t = parts.get(i++).trim();
                if (!t.equals("null") && !t.isEmpty()) {
                    node.right = new TreeNode(Integer.parseInt(t));
                    q.add(node.right);
                }
            }
        }
        return root;
    }
"#
    } else {
        r#"
    static Object parseTreeNode(String s) { return null; }
"#
    };

    let format_nodes = format!(
        "{}{}",
        if needs_list_node {
            r#"
        if (obj instanceof ListNode) {
            StringBuilder sb = new StringBuilder("[");
            ListNode cur = (ListNode) obj;
            int guard = 0;
            while (cur != null && guard++ < 10000) {
                if (sb.length() > 1) sb.append(",");
                sb.append(cur.val);
                cur = cur.next;
            }
            return sb.append("]").toString();
        }
"#
        } else {
            ""
        },
        if needs_tree_node {
            r#"
        if (obj instanceof TreeNode) {
            List<String> out = new ArrayList<>();
            Queue<TreeNode> q = new LinkedList<>();
            q.add((TreeNode) obj);
            while (!q.isEmpty()) {
                TreeNode n = q.poll();
                if (n == null) { out.add("null"); continue; }
                out.add(String.valueOf(n.val));
                q.add(n.left);
                q.add(n.right);
            }
            while (!out.isEmpty() && out.get(out.size() - 1).equals("null")) {
                out.remove(out.size() - 1);
            }
            return "[" + String.join(",", out) + "]";
        }
"#
        } else {
            ""
        }
    );

    Ok(format!(
        r#"import java.util.*;
import java.math.*;
import java.io.*;
{list_node_def}
{tree_node_def}
{cleaned_user}

class __LcCodec {{
    static String stripBrackets(String s) {{
        s = s.trim();
        if (s.length() >= 2 && s.charAt(0) == '[' && s.charAt(s.length() - 1) == ']') {{
            return s.substring(1, s.length() - 1).trim();
        }}
        return s;
    }}
    static List<String> splitTopLevel(String s) {{
        String inner = stripBrackets(s);
        List<String> res = new ArrayList<>();
        if (inner.isEmpty()) return res;
        int depth = 0;
        boolean inStr = false;
        boolean esc = false;
        StringBuilder cur = new StringBuilder();
        for (int i = 0; i < inner.length(); i++) {{
            char c = inner.charAt(i);
            if (inStr) {{
                cur.append(c);
                if (esc) esc = false;
                else if (c == '\\') esc = true;
                else if (c == '"') inStr = false;
            }} else {{
                if (c == '"') {{ inStr = true; cur.append(c); }}
                else if (c == '[' || c == '{{') {{ depth++; cur.append(c); }}
                else if (c == ']' || c == '}}') {{ depth--; cur.append(c); }}
                else if (c == ',' && depth == 0) {{
                    res.add(cur.toString().trim());
                    cur.setLength(0);
                }} else {{
                    cur.append(c);
                }}
            }}
        }}
        if (cur.length() > 0) res.add(cur.toString().trim());
        return res;
    }}
    static String parseString(String s) {{
        s = s.trim();
        if (s.length() >= 2 && ((s.charAt(0) == '"' && s.charAt(s.length() - 1) == '"') || (s.charAt(0) == '\'' && s.charAt(s.length() - 1) == '\''))) {{
            StringBuilder sb = new StringBuilder();
            for (int i = 1; i < s.length() - 1; i++) {{
                char c = s.charAt(i);
                if (c == '\\' && i + 1 < s.length() - 1) {{
                    char n = s.charAt(++i);
                    switch (n) {{
                        case 'n': sb.append('\n'); break;
                        case 'r': sb.append('\r'); break;
                        case 't': sb.append('\t'); break;
                        case '"': sb.append('"'); break;
                        case '\'': sb.append('\''); break;
                        case '\\': sb.append('\\'); break;
                        default: sb.append(n); break;
                    }}
                }} else {{
                    sb.append(c);
                }}
            }}
            return sb.toString();
        }}
        return s;
    }}
    static char parseChar(String s) {{
        String p = parseString(s);
        return p.isEmpty() ? '\0' : p.charAt(0);
    }}
    static int[] parseIntArray(String s) {{
        List<String> parts = splitTopLevel(s);
        int[] out = new int[parts.size()];
        for (int i = 0; i < parts.size(); i++) out[i] = Integer.parseInt(parts.get(i).trim());
        return out;
    }}
    static long[] parseLongArray(String s) {{
        List<String> parts = splitTopLevel(s);
        long[] out = new long[parts.size()];
        for (int i = 0; i < parts.size(); i++) out[i] = Long.parseLong(parts.get(i).trim());
        return out;
    }}
    static double[] parseDoubleArray(String s) {{
        List<String> parts = splitTopLevel(s);
        double[] out = new double[parts.size()];
        for (int i = 0; i < parts.size(); i++) out[i] = Double.parseDouble(parts.get(i).trim());
        return out;
    }}
    static boolean[] parseBoolArray(String s) {{
        List<String> parts = splitTopLevel(s);
        boolean[] out = new boolean[parts.size()];
        for (int i = 0; i < parts.size(); i++) out[i] = Boolean.parseBoolean(parts.get(i).trim());
        return out;
    }}
    static char[] parseCharArray(String s) {{
        List<String> parts = splitTopLevel(s);
        char[] out = new char[parts.size()];
        for (int i = 0; i < parts.size(); i++) out[i] = parseChar(parts.get(i));
        return out;
    }}
    static String[] parseStringArray(String s) {{
        List<String> parts = splitTopLevel(s);
        String[] out = new String[parts.size()];
        for (int i = 0; i < parts.size(); i++) out[i] = parseString(parts.get(i));
        return out;
    }}
    static int[][] parseInt2D(String s) {{
        List<String> parts = splitTopLevel(s);
        int[][] out = new int[parts.size()][];
        for (int i = 0; i < parts.size(); i++) out[i] = parseIntArray(parts.get(i));
        return out;
    }}
    static long[][] parseLong2D(String s) {{
        List<String> parts = splitTopLevel(s);
        long[][] out = new long[parts.size()][];
        for (int i = 0; i < parts.size(); i++) out[i] = parseLongArray(parts.get(i));
        return out;
    }}
    static double[][] parseDouble2D(String s) {{
        List<String> parts = splitTopLevel(s);
        double[][] out = new double[parts.size()][];
        for (int i = 0; i < parts.size(); i++) out[i] = parseDoubleArray(parts.get(i));
        return out;
    }}
    static boolean[][] parseBool2D(String s) {{
        List<String> parts = splitTopLevel(s);
        boolean[][] out = new boolean[parts.size()][];
        for (int i = 0; i < parts.size(); i++) out[i] = parseBoolArray(parts.get(i));
        return out;
    }}
    static char[][] parseChar2D(String s) {{
        List<String> parts = splitTopLevel(s);
        char[][] out = new char[parts.size()][];
        for (int i = 0; i < parts.size(); i++) out[i] = parseCharArray(parts.get(i));
        return out;
    }}
    static String[][] parseString2D(String s) {{
        List<String> parts = splitTopLevel(s);
        String[][] out = new String[parts.size()][];
        for (int i = 0; i < parts.size(); i++) out[i] = parseStringArray(parts.get(i));
        return out;
    }}
    static List<Integer> parseIntList(String s) {{
        List<Integer> out = new ArrayList<>();
        for (int v : parseIntArray(s)) out.add(v);
        return out;
    }}
    static List<Long> parseLongList(String s) {{
        List<Long> out = new ArrayList<>();
        for (long v : parseLongArray(s)) out.add(v);
        return out;
    }}
    static List<Double> parseDoubleList(String s) {{
        List<Double> out = new ArrayList<>();
        for (double v : parseDoubleArray(s)) out.add(v);
        return out;
    }}
    static List<Boolean> parseBoolList(String s) {{
        List<Boolean> out = new ArrayList<>();
        for (boolean v : parseBoolArray(s)) out.add(v);
        return out;
    }}
    static List<String> parseStringList(String s) {{
        return new ArrayList<>(Arrays.asList(parseStringArray(s)));
    }}
    static List<List<Integer>> parseInt2DList(String s) {{
        List<List<Integer>> out = new ArrayList<>();
        for (String p : splitTopLevel(s)) out.add(parseIntList(p));
        return out;
    }}
    static List<List<String>> parseString2DList(String s) {{
        List<List<String>> out = new ArrayList<>();
        for (String p : splitTopLevel(s)) out.add(parseStringList(p));
        return out;
    }}
    static List<List<Double>> parseDouble2DList(String s) {{
        List<List<Double>> out = new ArrayList<>();
        for (String p : splitTopLevel(s)) out.add(parseDoubleList(p));
        return out;
    }}
{list_node_codec}
{tree_node_codec}
    static String quote(String s) {{
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {{
            char c = s.charAt(i);
            switch (c) {{
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default: sb.append(c); break;
            }}
        }}
        return sb.append("\"").toString();
    }}
    static String format(Object obj) {{
        if (obj == null) return "null";
        if (obj instanceof String) return quote((String) obj);
        if (obj instanceof Character) return quote(String.valueOf(obj));
        if (obj instanceof Number || obj instanceof Boolean) return String.valueOf(obj);
        if (obj instanceof int[]) {{
            int[] a = (int[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{ if (i > 0) sb.append(","); sb.append(a[i]); }}
            return sb.append("]").toString();
        }}
        if (obj instanceof long[]) {{
            long[] a = (long[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{ if (i > 0) sb.append(","); sb.append(a[i]); }}
            return sb.append("]").toString();
        }}
        if (obj instanceof double[]) {{
            double[] a = (double[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{ if (i > 0) sb.append(","); sb.append(a[i]); }}
            return sb.append("]").toString();
        }}
        if (obj instanceof boolean[]) {{
            boolean[] a = (boolean[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{ if (i > 0) sb.append(","); sb.append(a[i]); }}
            return sb.append("]").toString();
        }}
        if (obj instanceof char[]) {{
            char[] a = (char[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{ if (i > 0) sb.append(","); sb.append(quote(String.valueOf(a[i]))); }}
            return sb.append("]").toString();
        }}
        if (obj instanceof Object[]) {{
            Object[] a = (Object[]) obj;
            StringBuilder sb = new StringBuilder("[");
            for (int i = 0; i < a.length; i++) {{ if (i > 0) sb.append(","); sb.append(format(a[i])); }}
            return sb.append("]").toString();
        }}
        if (obj instanceof Collection<?>) {{
            StringBuilder sb = new StringBuilder("[");
            boolean first = true;
            for (Object item : (Collection<?>) obj) {{
                if (!first) sb.append(",");
                first = false;
                sb.append(format(item));
            }}
            return sb.append("]").toString();
        }}
{format_nodes}
        return String.valueOf(obj);
    }}
}}

public class Main {{
    public static void main(String[] args) {{
        String[] __cases = new String[] {{ {cases_joined} }};
        PrintStream __origOut = System.out;
        for (int __i = 0; __i < __cases.length; __i++) {{
            ByteArrayOutputStream __baos = new ByteArrayOutputStream();
            PrintStream __cap = new PrintStream(__baos);
            String __formatted = "";
            String __err = "";
            long __t0 = System.nanoTime();
            try {{
                System.setOut(__cap);
                String[] __lines = __cases[__i].split("\\r?\\n", -1);
{call_setup}
                Solution __sol = new Solution();
{invocation}
            }} catch (Throwable __t) {{
                StringWriter __sw = new StringWriter();
                __t.printStackTrace(new PrintWriter(__sw));
                __err = __t.getClass().getSimpleName() + ": " + (__t.getMessage() == null ? "" : __t.getMessage());
            }} finally {{
                System.out.flush();
                System.setOut(__origOut);
            }}
            long __ms = (System.nanoTime() - __t0) / 1_000_000L;
            String __stdout = __baos.toString();
            __origOut.println("__AA_BEGIN__" + __i);
            __origOut.println("__AA_TIME__" + __ms);
            __origOut.println("__AA_OUT__" + __formatted.replace("\n", "\\n"));
            __origOut.println("__AA_ERR__" + __err.replace("\n", "\\n"));
            __origOut.println("__AA_STDOUT_BEGIN__");
            __origOut.print(__stdout);
            if (!__stdout.isEmpty() && !__stdout.endsWith("\n")) __origOut.println();
            __origOut.println("__AA_STDOUT_END__");
            __origOut.println("__AA_END__" + __i);
        }}
    }}
}}
"#,
        cases_joined = case_array_items.join(", ")
    ))
}

struct TempDirGuard(PathBuf);
impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn jdk_version_string() -> String {
    Command::new("java")
        .arg("-version")
        .output()
        .ok()
        .map(|o| {
            let txt = if o.stderr.is_empty() {
                String::from_utf8_lossy(&o.stdout)
            } else {
                String::from_utf8_lossy(&o.stderr)
            };
            txt.lines().next().unwrap_or("JDK").to_string()
        })
        .unwrap_or_else(|| "JDK unavailable".to_string())
}

#[tauri::command]
pub fn run_leetcode_java(
    code: String,
    meta_data: String,
    test_cases: Vec<String>,
    expected_outputs: Vec<String>,
) -> LcRunResponse {
    let jdk_version = jdk_version_string();
    let (method_name, params, return_type, output_param_index) = parse_meta_data(&meta_data);

    let driver = match generate_harness_source(
        &code,
        &method_name,
        &params,
        &return_type,
        output_param_index,
        &test_cases,
    ) {
        Ok(src) => src,
        Err(msg) => {
            return LcRunResponse {
                status: "Compile Error".to_string(),
                success: false,
                compile_error: msg,
                total_runtime_ms: 0,
                passed_count: 0,
                total_count: test_cases.len(),
                cases: Vec::new(),
                jdk_version,
            };
        }
    };

    let dir = std::env::temp_dir().join(format!("alpha-atlas-lc-{}", Uuid::new_v4()));
    if let Err(e) = fs::create_dir_all(&dir) {
        return LcRunResponse {
            status: "Runtime Error".to_string(),
            success: false,
            compile_error: format!("Failed to create temp sandbox: {e}"),
            total_runtime_ms: 0,
            passed_count: 0,
            total_count: test_cases.len(),
            cases: Vec::new(),
            jdk_version,
        };
    }
    let _guard = TempDirGuard(dir.clone());

    let src_path = dir.join("Main.java");
    if let Err(e) = fs::write(&src_path, &driver) {
        return LcRunResponse {
            status: "Runtime Error".to_string(),
            success: false,
            compile_error: format!("Failed to write Main.java: {e}"),
            total_runtime_ms: 0,
            passed_count: 0,
            total_count: test_cases.len(),
            cases: Vec::new(),
            jdk_version,
        };
    }

    // 1. Compile with system javac
    let mut compile_child = match Command::new("javac")
        .arg("-encoding")
        .arg("UTF-8")
        .arg(&src_path)
        .current_dir(&dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(e) => {
            return LcRunResponse {
                status: "Compile Error".to_string(),
                success: false,
                compile_error: format!("Unable to launch javac: {e}"),
                total_runtime_ms: 0,
                passed_count: 0,
                total_count: test_cases.len(),
                cases: Vec::new(),
                jdk_version,
            };
        }
    };

    let (compile_status, compile_to) = wait_with_timeout(&mut compile_child, COMPILE_TIMEOUT);
    let compile_stderr = compile_child
        .stderr
        .take()
        .map(read_capped)
        .unwrap_or_default();

    if compile_to {
        return LcRunResponse {
            status: "Compile Error".to_string(),
            success: false,
            compile_error: "Compilation timed out (10s limit).".to_string(),
            total_runtime_ms: 0,
            passed_count: 0,
            total_count: test_cases.len(),
            cases: Vec::new(),
            jdk_version,
        };
    }

    if !compile_status.is_some_and(|s| s.success()) {
        // Make line numbers in error messages cleaner by stripping temp path prefix
        let clean_err = compile_stderr
            .replace(&src_path.to_string_lossy().to_string(), "Solution.java");
        return LcRunResponse {
            status: "Compile Error".to_string(),
            success: false,
            compile_error: clean_err,
            total_runtime_ms: 0,
            passed_count: 0,
            total_count: test_cases.len(),
            cases: Vec::new(),
            jdk_version,
        };
    }

    // 2. Run with system java -Xmx128m
    let mut run_child = match Command::new("java")
        .arg("-Xmx128m")
        .arg("-cp")
        .arg(&dir)
        .arg("Main")
        .current_dir(&dir)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(e) => {
            return LcRunResponse {
                status: "Runtime Error".to_string(),
                success: false,
                compile_error: format!("Unable to launch java: {e}"),
                total_runtime_ms: 0,
                passed_count: 0,
                total_count: test_cases.len(),
                cases: Vec::new(),
                jdk_version,
            };
        }
    };

    let (run_status, run_to) = wait_with_timeout(&mut run_child, RUN_TIMEOUT);
    let raw_stdout = run_child.stdout.take().map(read_capped).unwrap_or_default();
    let raw_stderr = run_child.stderr.take().map(read_capped).unwrap_or_default();

    if run_to {
        return LcRunResponse {
            status: "Time Limit Exceeded".to_string(),
            success: false,
            compile_error: "Execution timed out (8s limit).".to_string(),
            total_runtime_ms: RUN_TIMEOUT.as_millis() as u64,
            passed_count: 0,
            total_count: test_cases.len(),
            cases: Vec::new(),
            jdk_version,
        };
    }

    // Parse structured case outputs
    let mut cases = Vec::new();
    let mut total_runtime_ms = 0u64;
    let mut passed_count = 0usize;
    let mut any_runtime_err = false;
    let mut any_wrong = false;
    let mut any_expected = false;

    for (i, input) in test_cases.iter().enumerate() {
        let begin_tag = format!("__AA_BEGIN__{i}");
        let end_tag = format!("__AA_END__{i}");
        let expected = expected_outputs.get(i).cloned().unwrap_or_default();
        if !expected.trim().is_empty() {
            any_expected = true;
        }

        let Some(b_pos) = raw_stdout.find(&begin_tag) else {
            any_runtime_err = true;
            cases.push(LcCaseResult {
                index: i,
                input: input.clone(),
                expected,
                output: String::new(),
                stdout: String::new(),
                error: if raw_stderr.is_empty() {
                    "Process exited before producing output for this case.".to_string()
                } else {
                    raw_stderr.trim().to_string()
                },
                passed: Some(false),
                runtime_ms: 0,
            });
            continue;
        };
        let after_begin = &raw_stdout[b_pos..];
        let block = after_begin
            .find(&end_tag)
            .map(|e| &after_begin[..e])
            .unwrap_or(after_begin);

        let mut runtime_ms = 0u64;
        let mut output = String::new();
        let mut err = String::new();
        let mut stdout = String::new();
        let mut in_stdout = false;

        for line in block.lines() {
            if line == "__AA_STDOUT_BEGIN__" {
                in_stdout = true;
                continue;
            }
            if line == "__AA_STDOUT_END__" {
                in_stdout = false;
                continue;
            }
            if in_stdout {
                if !stdout.is_empty() {
                    stdout.push('\n');
                }
                stdout.push_str(line);
                continue;
            }
            if let Some(v) = line.strip_prefix("__AA_TIME__") {
                runtime_ms = v.trim().parse::<u64>().unwrap_or(0);
            } else if let Some(v) = line.strip_prefix("__AA_OUT__") {
                output = v.replace("\\n", "\n");
            } else if let Some(v) = line.strip_prefix("__AA_ERR__") {
                err = v.replace("\\n", "\n");
            }
        }

        total_runtime_ms += runtime_ms;
        let passed = if !err.is_empty() {
            any_runtime_err = true;
            Some(false)
        } else if !expected.trim().is_empty() {
            let ok = values_match(&expected, &output, &return_type);
            if ok {
                passed_count += 1;
            } else {
                any_wrong = true;
            }
            Some(ok)
        } else {
            None
        };

        cases.push(LcCaseResult {
            index: i,
            input: input.clone(),
            expected,
            output,
            stdout,
            error: err,
            passed,
            runtime_ms,
        });
    }

    let ok_exit = run_status.is_some_and(|s| s.success());
    let status = if any_runtime_err || !ok_exit {
        "Runtime Error"
    } else if any_wrong {
        "Wrong Answer"
    } else if any_expected && passed_count == test_cases.len() {
        "Accepted"
    } else {
        "Ran"
    };

    LcRunResponse {
        status: status.to_string(),
        success: status == "Accepted" || status == "Ran",
        compile_error: if !ok_exit && cases.iter().all(|c| c.error.is_empty()) {
            raw_stderr
        } else {
            String::new()
        },
        total_runtime_ms,
        passed_count,
        total_count: test_cases.len(),
        cases,
        jdk_version,
    }
}
