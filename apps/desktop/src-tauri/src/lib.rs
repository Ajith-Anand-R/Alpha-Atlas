//! Alpha Atlas Tauri 2 cross-platform host (Windows Desktop + Android Mobile).

#[cfg(not(mobile))]
mod java_runner;
mod leetcode;
mod lc_workout;
mod cloud_sync;
mod cloud_vault;

use alpha_atlas_core::analytics::compute_analytics;
use alpha_atlas_core::fsrs::{apply_review, preview_intervals};
use alpha_atlas_core::models::{
    AnalyticsSummary, Application, ApplicationStage, AttemptLog, AttemptSource, ChecklistItem,
    Difficulty, DsaNodeStatus, IntervalPreview, JavaSnippet, NoteItem, PlacementLayer, Problem,
    ProblemStatus, RecallCard, RecallRating, ResumeDocument, ResumeFolder, ResumeVersion,
    StudyMode, StudyTask, StudyTaskKind, ThemeMode, WorkspaceState,
};
use alpha_atlas_core::planner::generate_daily_plan;
use alpha_atlas_core::seed::create_default_state;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use chrono::Local;
#[cfg(not(mobile))]
use java_runner::{check_jdk_status, compile_and_run, JavaRunResult, JdkStatus};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::RwLock;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

#[cfg(mobile)]
#[derive(Debug, Clone, Serialize)]
pub struct JavaRunResult {
    pub success: bool,
    pub stage: String,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub duration_ms: u64,
    pub timed_out: bool,
}

#[cfg(mobile)]
#[derive(Debug, Clone, Serialize)]
pub struct JdkStatus {
    pub available: bool,
    pub version: String,
    pub javac_path: String,
    pub java_path: String,
    pub timeout_secs: u64,
    pub max_heap: String,
    pub output_cap_kb: usize,
}

#[cfg(mobile)]
fn check_jdk_status() -> JdkStatus {
    JdkStatus {
        available: false,
        version: "Desktop-only (Windows OpenJDK 21 sandbox)".to_string(),
        javac_path: String::new(),
        java_path: String::new(),
        timeout_secs: 5,
        max_heap: "-Xmx128m".to_string(),
        output_cap_kb: 64,
    }
}

#[cfg(mobile)]
fn compile_and_run(_code: &str, _stdin_data: &str) -> JavaRunResult {
    JavaRunResult {
        success: false,
        stage: "platform".to_string(),
        stdout: String::new(),
        stderr: "Local JDK 21 execution is available on Windows Desktop only. Save your draft here and run it when back on desktop.".to_string(),
        exit_code: None,
        duration_ms: 0,
        timed_out: false,
    }
}

const MAX_IMPORT_BYTES: u64 = 25 * 1024 * 1024; // 25 MB cap

struct AppState {
    data: RwLock<WorkspaceState>,
    sync_busy: std::sync::atomic::AtomicBool,
    snapshot_path: PathBuf,
    resumes_dir: PathBuf,
}

#[derive(Serialize)]
struct SnapshotPayload {
    state: WorkspaceState,
    analytics: AnalyticsSummary,
    snapshot_path: String,
    jdk: JdkStatus,
    platform: String,
}

#[derive(Serialize)]
struct ImportResumePayload {
    payload: SnapshotPayload,
    duplicate_hash: bool,
    imported_id: String,
}

fn current_platform() -> &'static str {
    if cfg!(mobile) {
        "mobile"
    } else {
        "desktop"
    }
}

fn save_snapshot(state: &WorkspaceState, path: &PathBuf) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("create dir failed: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    let serialized = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(&tmp, serialized).map_err(|e| format!("write snapshot failed: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| format!("atomic rename failed: {e}"))?;
    Ok(())
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    if cleaned.is_empty() {
        "document.bin".to_string()
    } else {
        cleaned
    }
}

fn reconcile_daily_plan_state(state: &mut WorkspaceState) {
    // 1. Remove orphaned tasks referencing deleted problems or recall cards.
    let prob_ids: std::collections::HashSet<&str> =
        state.problems.iter().map(|p| p.id.as_str()).collect();
    let card_ids: std::collections::HashSet<&str> =
        state.recall_cards.iter().map(|c| c.id.as_str()).collect();
    state.daily_plan.retain(|t| {
        if let Some(pid) = t.id.strip_prefix("task-prob-") {
            return prob_ids.contains(pid);
        }
        if let Some(cid) = t.id.strip_prefix("task-recall-") {
            return card_ids.contains(cid);
        }
        true
    });

    // 2. Keep recall task completion strictly consistent with card due state.
    let overdue_map: std::collections::HashMap<&str, i32> = state
        .recall_cards
        .iter()
        .map(|c| (c.id.as_str(), c.overdue_days))
        .collect();
    for task in &mut state.daily_plan {
        if let Some(cid) = task.id.strip_prefix("task-recall-") {
            if let Some(&overdue) = overdue_map.get(cid) {
                task.completed = overdue < 0;
            }
        } else if let Some(pid) = task.id.strip_prefix("task-prob-") {
            if let Some(prob) = state.problems.iter().find(|p| p.id == pid) {
                if matches!(prob.status, ProblemStatus::Solved) {
                    task.completed = true;
                }
            }
        }
    }

    // 3. Re-normalize task ordering sequentially.
    state.daily_plan.sort_by_key(|t| t.order);
    for (i, t) in state.daily_plan.iter_mut().enumerate() {
        t.order = u32::try_from(i + 1).unwrap_or(1);
    }
}

fn build_payload(app_state: &AppState) -> Result<SnapshotPayload, String> {
    let guard = app_state.data.read().map_err(|_| "lock poisoned")?;
    let analytics = compute_analytics(&guard);
    Ok(SnapshotPayload {
        state: guard.clone(),
        analytics,
        snapshot_path: app_state.snapshot_path.to_string_lossy().to_string(),
        jdk: check_jdk_status(),
        platform: current_platform().to_string(),
    })
}

fn persist_now(app_state: &AppState) -> Result<(), String> {
    let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
    guard.settings.last_snapshot_at = Local::now().format("%Y-%m-%d %H:%M").to_string();
    save_snapshot(&guard, &app_state.snapshot_path)
}

#[tauri::command]
fn get_workspace(app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    build_payload(&app_state)
}

#[tauri::command]
fn save_snapshot_now(app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn set_theme(theme: ThemeMode, app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.settings.theme = theme;
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn update_profile_settings(
    user_name: String,
    daily_target_minutes: u32,
    streak_days: u32,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        let trimmed = user_name.trim();
        if !trimmed.is_empty() {
            guard.settings.user_name = trimmed.to_string();
        }
        guard.settings.daily_target_minutes = daily_target_minutes.clamp(30, 600);
        guard.settings.streak_days = streak_days.min(3650);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn update_study_preferences(
    active_layers: Vec<PlacementLayer>,
    study_mode: StudyMode,
    daily_target_minutes: u32,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.settings.active_layers = if active_layers.is_empty() {
            PlacementLayer::all().to_vec()
        } else {
            active_layers
        };
        guard.settings.study_mode = study_mode;
        guard.settings.daily_target_minutes = daily_target_minutes.clamp(30, 600);
        guard.daily_plan = generate_daily_plan(
            &guard,
            guard.settings.study_mode,
            guard.settings.daily_target_minutes,
        );
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn regenerate_daily_plan(app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.daily_plan = generate_daily_plan(
            &guard,
            guard.settings.study_mode,
            guard.settings.daily_target_minutes,
        );
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn add_custom_task(
    title: String,
    kind: StudyTaskKind,
    layer: PlacementLayer,
    duration_min: u32,
    reason: String,
    target_view: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    if title.trim().is_empty() {
        return Err("Task title is required".to_string());
    }
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        let next_order = guard.daily_plan.iter().map(|t| t.order).max().unwrap_or(0) + 1;
        guard.daily_plan.push(StudyTask {
            id: format!("task-custom-{}", &Uuid::new_v4().to_string()[..8]),
            title: title.trim().to_string(),
            kind,
            layer,
            duration_min: duration_min.clamp(5, 240),
            reason: if reason.trim().is_empty() {
                "Custom task added by you".to_string()
            } else {
                reason.trim().to_string()
            },
            target_view: if target_view.trim().is_empty() {
                "today".to_string()
            } else {
                target_view
            },
            completed: false,
            order: next_order,
        });
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_task(task_id: String, app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.daily_plan.retain(|t| t.id != task_id);
        guard.daily_plan.sort_by_key(|t| t.order);
        for (i, t) in guard.daily_plan.iter_mut().enumerate() {
            t.order = u32::try_from(i + 1).unwrap_or(1);
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn toggle_task_complete(
    task_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(task) = guard.daily_plan.iter_mut().find(|t| t.id == task_id) {
            task.completed = !task.completed;
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn reorder_task(
    task_id: String,
    direction: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.daily_plan.sort_by_key(|t| t.order);
        if let Some(idx) = guard.daily_plan.iter().position(|t| t.id == task_id) {
            let swap_idx = match direction.as_str() {
                "up" if idx > 0 => Some(idx - 1),
                "down" if idx + 1 < guard.daily_plan.len() => Some(idx + 1),
                _ => None,
            };
            if let Some(target) = swap_idx {
                guard.daily_plan.swap(idx, target);
                for (i, t) in guard.daily_plan.iter_mut().enumerate() {
                    t.order = u32::try_from(i + 1).unwrap_or(1);
                }
            }
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn log_attempt(
    problem_id: String,
    duration_min: u32,
    hints_used: u32,
    confidence: u8,
    source: AttemptSource,
    note: String,
    status: ProblemStatus,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let now = Local::now().format("%Y-%m-%d %H:%M").to_string();
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(prob) = guard.problems.iter_mut().find(|p| p.id == problem_id) {
            let total_time = prob.avg_minutes.saturating_mul(prob.attempts) + duration_min;
            prob.attempts = prob.attempts.saturating_add(1);
            prob.avg_minutes = total_time / prob.attempts.max(1);
            prob.hints_used = prob.hints_used.saturating_add(hints_used);
            prob.confidence = confidence.clamp(1, 5);
            prob.status = status;
            if matches!(source, AttemptSource::Independent) {
                prob.independent_solves = prob.independent_solves.saturating_add(1);
            } else {
                prob.assisted_solves = prob.assisted_solves.saturating_add(1);
            }
            if matches!(status, ProblemStatus::Solved | ProblemStatus::Review) {
                if prob.first_solved_at.is_none() {
                    prob.first_solved_at = Some(today.clone());
                }
                prob.last_solved_at = Some(today);
            }
            if !note.trim().is_empty() {
                prob.mistakes = note.trim().to_string();
            }
        } else {
            return Err("Problem not found".to_string());
        }

        guard.attempts.insert(
            0,
            AttemptLog {
                id: format!("att-{}", Uuid::new_v4()),
                problem_id,
                timestamp: now,
                duration_min,
                hints_used,
                confidence: confidence.clamp(1, 5),
                source,
                note,
            },
        );
        reconcile_daily_plan_state(&mut guard);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn add_problem(
    leetcode_num: u32,
    title: String,
    difficulty: Difficulty,
    layers: Vec<PlacementLayer>,
    topics: Vec<String>,
    companies: Option<Vec<String>>,
    url: String,
    prompt_summary: Option<String>,
    time_complexity: Option<String>,
    space_complexity: Option<String>,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    if title.trim().is_empty() {
        return Err("Problem title is required".to_string());
    }
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        let id = format!("lc-{leetcode_num}-{}", &Uuid::new_v4().to_string()[..6]);
        guard.problems.insert(
            0,
            Problem {
                id,
                leetcode_num,
                title: title.trim().to_string(),
                url: if url.trim().is_empty() {
                    "https://leetcode.com/problems/".to_string()
                } else {
                    url.trim().to_string()
                },
                difficulty,
                layers: if layers.is_empty() {
                    vec![PlacementLayer::CoreSde]
                } else {
                    layers
                },
                topics: if topics.is_empty() {
                    vec!["General".to_string()]
                } else {
                    topics
                },
                companies: companies.unwrap_or_default(),
                status: ProblemStatus::Todo,
                time_complexity: time_complexity
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "—".to_string()),
                space_complexity: space_complexity
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "—".to_string()),
                attempts: 0,
                independent_solves: 0,
                assisted_solves: 0,
                avg_minutes: 0,
                hints_used: 0,
                confidence: 1,
                first_solved_at: None,
                last_solved_at: None,
                mistakes: String::new(),
                java_solution: "// Add your Java solution draft here".to_string(),
                prompt_summary: prompt_summary
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "Custom added problem.".to_string()),
            },
        );
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn update_problem(
    problem_id: String,
    title: String,
    difficulty: Difficulty,
    status: ProblemStatus,
    layers: Vec<PlacementLayer>,
    topics: Vec<String>,
    companies: Vec<String>,
    url: String,
    time_complexity: String,
    space_complexity: String,
    mistakes: String,
    java_solution: String,
    prompt_summary: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(p) = guard.problems.iter_mut().find(|p| p.id == problem_id) {
            if !title.trim().is_empty() {
                p.title = title.trim().to_string();
            }
            p.difficulty = difficulty;
            p.status = status;
            if !layers.is_empty() {
                p.layers = layers;
            }
            p.topics = topics;
            p.companies = companies;
            p.url = url.trim().to_string();
            p.time_complexity = time_complexity.trim().to_string();
            p.space_complexity = space_complexity.trim().to_string();
            p.mistakes = mistakes;
            p.java_solution = java_solution;
            p.prompt_summary = prompt_summary;
        } else {
            return Err("Problem not found".to_string());
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_problem(
    problem_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.problems.retain(|p| p.id != problem_id);
        guard.attempts.retain(|a| a.problem_id != problem_id);
        guard.recall_cards.retain(|c| c.problem_id != problem_id);
        reconcile_daily_plan_state(&mut guard);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn add_recall_card(
    problem_id: String,
    pattern: String,
    hints: Vec<String>,
    variation_prompt: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if guard.recall_cards.iter().any(|c| c.problem_id == problem_id) {
            return Err("Problem is already in the Recall Queue".to_string());
        }
        let prob = guard
            .problems
            .iter()
            .find(|p| p.id == problem_id)
            .cloned()
            .ok_or_else(|| "Problem not found".to_string())?;
        guard.recall_cards.insert(
            0,
            RecallCard {
                id: format!("rc-{}", &Uuid::new_v4().to_string()[..8]),
                problem_id: prob.id,
                title: prob.title,
                pattern: if pattern.trim().is_empty() {
                    prob.topics
                        .first()
                        .cloned()
                        .unwrap_or_else(|| "Core Pattern".to_string())
                } else {
                    pattern.trim().to_string()
                },
                difficulty: prob.difficulty,
                layers: prob.layers,
                fsrs_difficulty: 5.0,
                stability_days: 1.5,
                retrievability: 0.72,
                elapsed_days: 1,
                interval_days: 1,
                due_date: today,
                overdue_days: 0,
                reps: 0,
                lapses: 0,
                mastery_score: 40,
                hints: if hints.is_empty() {
                    vec![
                        "Identify the core constraint and brute-force bottleneck.".to_string(),
                        "What data structure or invariant eliminates repeated work?".to_string(),
                    ]
                } else {
                    hints
                },
                variation_prompt: if variation_prompt.trim().is_empty() {
                    "How would your solution change if input were streamed or sorted?".to_string()
                } else {
                    variation_prompt.trim().to_string()
                },
            },
        );
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_recall_card(
    card_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.recall_cards.retain(|c| c.id != card_id);
        reconcile_daily_plan_state(&mut guard);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn update_dsa_node(
    node_id: String,
    status: DsaNodeStatus,
    mastery_pct: u8,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(node) = guard.dsa_nodes.iter_mut().find(|n| n.id == node_id) {
            node.status = status;
            node.mastery_pct = mastery_pct.min(100);
        } else {
            return Err("DSA node not found".to_string());
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn get_recall_preview(
    card_id: String,
    app_state: State<'_, AppState>,
) -> Result<IntervalPreview, String> {
    let guard = app_state.data.read().map_err(|_| "lock poisoned")?;
    let card = guard
        .recall_cards
        .iter()
        .find(|c| c.id == card_id)
        .ok_or_else(|| "Recall card not found".to_string())?;
    Ok(preview_intervals(card))
}

#[tauri::command]
fn submit_recall_review(
    card_id: String,
    rating: RecallRating,
    hints_used: u32,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(card) = guard.recall_cards.iter_mut().find(|c| c.id == card_id) {
            apply_review(card, rating, hints_used);
        } else {
            return Err("Recall card not found".to_string());
        }
        reconcile_daily_plan_state(&mut guard);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn run_java_code(code: String, stdin_data: String) -> JavaRunResult {
    compile_and_run(&code, &stdin_data)
}

#[tauri::command]
fn save_java_snippet(
    id: String,
    code: String,
    stdin: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(snip) = guard.java_snippets.iter_mut().find(|s| s.id == id) {
            snip.code = code;
            snip.stdin = stdin;
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn add_java_snippet(
    title: String,
    category: String,
    code: Option<String>,
    stdin: Option<String>,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    if title.trim().is_empty() {
        return Err("Snippet title is required".to_string());
    }
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.java_snippets.insert(
            0,
            JavaSnippet {
                id: format!("snip-{}", &Uuid::new_v4().to_string()[..8]),
                title: title.trim().to_string(),
                category: if category.trim().is_empty() {
                    "DSA Pattern".to_string()
                } else {
                    category.trim().to_string()
                },
                code: code.unwrap_or_else(|| {
                    "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello Alpha Atlas!\");\n    }\n}\n".to_string()
                }),
                stdin: stdin.unwrap_or_default(),
                expected_hint: String::new(),
            },
        );
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_java_snippet(
    snippet_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.java_snippets.retain(|s| s.id != snippet_id);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn update_cs_module_mastery(
    module_id: String,
    mastery_pct: u8,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(m) = guard.cs_modules.iter_mut().find(|m| m.id == module_id) {
            m.mastery_pct = mastery_pct.min(100);
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn create_resume_folder(
    name: String,
    parent_id: Option<String>,
    color: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    if name.trim().is_empty() {
        return Err("Folder name is required".to_string());
    }
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.resume_folders.push(ResumeFolder {
            id: format!("f-{}", &Uuid::new_v4().to_string()[..8]),
            name: name.trim().to_string(),
            parent_id: parent_id.filter(|p| !p.trim().is_empty()),
            color: if color.trim().is_empty() {
                "indigo".to_string()
            } else {
                color
            },
        });
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_resume_folder(
    folder_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        let has_docs = guard.resume_docs.iter().any(|d| d.folder_id == folder_id);
        let has_children = guard
            .resume_folders
            .iter()
            .any(|f| f.parent_id.as_deref() == Some(folder_id.as_str()));
        if has_docs || has_children {
            return Err("Move or remove documents/subfolders before deleting this folder".to_string());
        }
        guard.resume_folders.retain(|f| f.id != folder_id);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn import_resume_file(
    source_path: String,
    folder_id: String,
    target_role: String,
    tags: Option<Vec<String>>,
    app_state: State<'_, AppState>,
) -> Result<ImportResumePayload, String> {
    let src = PathBuf::from(&source_path);
    let meta = fs::metadata(&src).map_err(|e| format!("Cannot read file metadata: {e}"))?;
    if meta.len() > MAX_IMPORT_BYTES {
        return Err("File exceeds 25 MB Phase 1 import limit".to_string());
    }
    use std::io::Read;
    let mut bytes = Vec::new();
    fs::File::open(&src).map_err(|e| format!("Cannot read file: {e}"))?
        .take(MAX_IMPORT_BYTES + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    let name = src.file_name().and_then(|n| n.to_str()).unwrap_or("resume.pdf");
    store_resume(name, bytes, folder_id, target_role, tags, &app_state)
}

#[tauri::command]
fn import_resume_bytes(
    name: String, content: String, folder_id: String, target_role: String, tags: Option<Vec<String>>,
    app_state: State<'_, AppState>,
) -> Result<ImportResumePayload, String> {
    if content.len() as u64 > MAX_IMPORT_BYTES.div_ceil(3) * 4 {
        return Err("File exceeds 25 MiB".into());
    }
    let bytes = BASE64.decode(content).map_err(|_| "Invalid resume file encoding")?;
    store_resume(&name, bytes, folder_id, target_role, tags, &app_state)
}

fn store_resume(
    name: &str, bytes: Vec<u8>, folder_id: String, target_role: String, tags: Option<Vec<String>>,
    app_state: &AppState,
) -> Result<ImportResumePayload, String> {
    let size = bytes.len() as u64;
    if size > MAX_IMPORT_BYTES { return Err("File exceeds 25 MiB".into()); }
    let hash = blake3::hash(&bytes).to_hex().to_string();
    let safe_name = sanitize_filename(name);
    let ext = std::path::Path::new(name).extension().and_then(|value| value.to_str())
        .unwrap_or("pdf").to_ascii_lowercase();
    if !matches!(ext.as_str(), "pdf" | "docx" | "md" | "txt") {
        return Err("Choose a PDF, DOCX, Markdown, or text document".into());
    }

    fs::create_dir_all(&app_state.resumes_dir).map_err(|e| e.to_string())?;
    let dest = app_state
        .resumes_dir
        .join(format!("{hash}.blob"));
    if !dest.exists() {
        fs::write(&dest, &bytes).map_err(|e| format!("Failed to copy into vault: {e}"))?;
    }

    let today = Local::now().format("%Y-%m-%d").to_string();
    let doc_id = format!("doc-{}", &Uuid::new_v4().to_string()[..8]);
    let duplicate_hash;
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        duplicate_hash = guard.resume_docs.iter().any(|d| d.blake3_hash == hash);
        let mut doc_tags = tags.unwrap_or_default();
        if !doc_tags.iter().any(|t| t == "Imported") {
            doc_tags.push("Imported".to_string());
        }
        if !doc_tags.iter().any(|t| t == "BLAKE3-Verified") {
            doc_tags.push("BLAKE3-Verified".to_string());
        }
        guard.resume_docs.insert(
            0,
            ResumeDocument {
                id: doc_id.clone(),
                folder_id,
                name: safe_name,
                ext,
                blake3_hash: hash.clone(),
                size_bytes: size,
                local_path: Some(dest.to_string_lossy().to_string()),
                is_imported: true,
                is_default: false,
                favorite: false,
                archived: false,
                tags: doc_tags,
                target_role: if target_role.trim().is_empty() {
                    "General SDE".to_string()
                } else {
                    target_role.trim().to_string()
                },
                updated_at: today.clone(),
                versions: vec![ResumeVersion {
                    version: "v1.0".to_string(),
                    updated_at: today,
                    blake3_hash: hash,
                    size_bytes: size,
                    note: if duplicate_hash {
                        "Imported locally (matching BLAKE3 digest already exists in vault)."
                            .to_string()
                    } else {
                        "Imported locally from disk with BLAKE3 integrity hash.".to_string()
                    },
                }],
            },
        );
    }
    persist_now(app_state)?;
    let payload = build_payload(app_state)?;
    Ok(ImportResumePayload {
        payload,
        duplicate_hash,
        imported_id: doc_id,
    })
}

#[tauri::command]
fn update_resume_doc(
    doc_id: String,
    folder_id: String,
    target_role: String,
    tags: Vec<String>,
    version_note: Option<String>,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(d) = guard.resume_docs.iter_mut().find(|d| d.id == doc_id) {
            d.folder_id = folder_id;
            if !target_role.trim().is_empty() {
                d.target_role = target_role.trim().to_string();
            }
            d.tags = tags;
            d.updated_at = today.clone();
            if let Some(note) = version_note.filter(|n| !n.trim().is_empty()) {
                let next_ver = format!("v1.{}", d.versions.len());
                d.versions.insert(
                    0,
                    ResumeVersion {
                        version: next_ver,
                        updated_at: today,
                        blake3_hash: d.blake3_hash.clone(),
                        size_bytes: d.size_bytes,
                        note: note.trim().to_string(),
                    },
                );
            }
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_resume_doc(
    doc_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.resume_docs.retain(|d| d.id != doc_id);
        for app in &mut guard.applications {
            if app.resume_id.as_deref() == Some(doc_id.as_str()) {
                app.resume_id = None;
            }
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn read_resume_preview_base64(
    doc_id: String,
    app_state: State<'_, AppState>,
) -> Result<String, String> {
    let local_path = {
        let guard = app_state.data.read().map_err(|_| "lock poisoned")?;
        let doc = guard
            .resume_docs
            .iter()
            .find(|d| d.id == doc_id)
            .ok_or_else(|| "Document not found".to_string())?;
        doc.local_path.clone()
    };

    let path =
        local_path.ok_or_else(|| "Seeded preview (import a real PDF to render)".to_string())?;
    let bytes = fs::read(&path).map_err(|e| format!("Failed reading file: {e}"))?;
    Ok(BASE64.encode(bytes))
}

#[tauri::command]
fn read_resume_text_preview(
    doc_id: String,
    app_state: State<'_, AppState>,
) -> Result<String, String> {
    let local_path = {
        let guard = app_state.data.read().map_err(|_| "lock poisoned")?;
        let doc = guard
            .resume_docs
            .iter()
            .find(|d| d.id == doc_id)
            .ok_or_else(|| "Document not found".to_string())?;
        doc.local_path.clone()
    };

    let path = local_path.ok_or_else(|| "No local text file attached".to_string())?;
    let bytes = fs::read(&path).map_err(|e| format!("Failed reading file: {e}"))?;
    let slice = &bytes[..bytes.len().min(256 * 1024)];
    Ok(String::from_utf8_lossy(slice).to_string())
}

#[tauri::command]
fn toggle_resume_flag(
    doc_id: String,
    flag: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        let folder_id = guard
            .resume_docs
            .iter()
            .find(|d| d.id == doc_id)
            .map(|d| d.folder_id.clone());

        if let Some(fid) = folder_id {
            if flag == "default" {
                for d in &mut guard.resume_docs {
                    if d.folder_id == fid {
                        d.is_default = d.id == doc_id;
                    }
                }
            } else if let Some(d) = guard.resume_docs.iter_mut().find(|d| d.id == doc_id) {
                match flag.as_str() {
                    "favorite" => d.favorite = !d.favorite,
                    "archive" => d.archived = !d.archived,
                    _ => {}
                }
            }
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn move_application_stage(
    app_id: String,
    stage: ApplicationStage,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(app) = guard.applications.iter_mut().find(|a| a.id == app_id) {
            app.stage = stage;
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn toggle_app_checklist(
    app_id: String,
    item_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(app) = guard.applications.iter_mut().find(|a| a.id == app_id) {
            if let Some(item) = app.checklist.iter_mut().find(|i| i.id == item_id) {
                item.done = !item.done;
            }
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn add_app_checklist(
    app_id: String,
    label: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    if label.trim().is_empty() {
        return Err("Checklist label required".to_string());
    }
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(app) = guard.applications.iter_mut().find(|a| a.id == app_id) {
            app.checklist.push(ChecklistItem {
                id: format!("chk-{}", &Uuid::new_v4().to_string()[..6]),
                label: label.trim().to_string(),
                done: false,
            });
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_app_checklist(
    app_id: String,
    item_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(app) = guard.applications.iter_mut().find(|a| a.id == app_id) {
            app.checklist.retain(|i| i.id != item_id);
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn add_application(
    company: String,
    role: String,
    layer: PlacementLayer,
    ctc_band: String,
    channel: String,
    location: Option<String>,
    deadline: Option<String>,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    if company.trim().is_empty() {
        return Err("Company name required".to_string());
    }
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.applications.insert(
            0,
            Application {
                id: format!("app-{}", &Uuid::new_v4().to_string()[..8]),
                company: company.trim().to_string(),
                role: if role.trim().is_empty() {
                    "SDE / Java Developer".to_string()
                } else {
                    role.trim().to_string()
                },
                layer,
                stage: ApplicationStage::Saved,
                ctc_band: if ctc_band.trim().is_empty() {
                    "TBD".to_string()
                } else {
                    ctc_band.trim().to_string()
                },
                location: location
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "India".to_string()),
                channel: if channel.trim().is_empty() {
                    "Off-Campus".to_string()
                } else {
                    channel.trim().to_string()
                },
                deadline: deadline.filter(|s| !s.trim().is_empty()),
                resume_id: None,
                checklist: Vec::new(),
                notes: String::new(),
                focus_topics: Vec::new(),
            },
        );
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn update_application(
    app_id: String,
    company: String,
    role: String,
    layer: PlacementLayer,
    stage: ApplicationStage,
    ctc_band: String,
    location: String,
    channel: String,
    deadline: Option<String>,
    resume_id: Option<String>,
    notes: String,
    focus_topics: Vec<String>,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(app) = guard.applications.iter_mut().find(|a| a.id == app_id) {
            if !company.trim().is_empty() {
                app.company = company.trim().to_string();
            }
            app.role = role.trim().to_string();
            app.layer = layer;
            app.stage = stage;
            app.ctc_band = ctc_band.trim().to_string();
            app.location = location.trim().to_string();
            app.channel = channel.trim().to_string();
            app.deadline = deadline.filter(|s| !s.trim().is_empty());
            app.resume_id = resume_id.filter(|s| !s.trim().is_empty());
            app.notes = notes;
            app.focus_topics = focus_topics;
        } else {
            return Err("Application not found".to_string());
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_application(
    app_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.applications.retain(|a| a.id != app_id);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
fn upsert_note(
    id: Option<String>,
    title: String,
    category: String,
    content: String,
    tags: Vec<String>,
    linked_problems: Option<Vec<String>>,
    linked_companies: Option<Vec<String>>,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(existing_id) = id {
            if let Some(note) = guard.notes.iter_mut().find(|n| n.id == existing_id) {
                note.title = title;
                note.category = category;
                note.content = content;
                note.tags = tags;
                if let Some(lp) = linked_problems {
                    note.linked_problems = lp;
                }
                if let Some(lc) = linked_companies {
                    note.linked_companies = lc;
                }
                note.updated_at = today;
            }
        } else {
            guard.notes.insert(
                0,
                NoteItem {
                    id: format!("note-{}", &Uuid::new_v4().to_string()[..8]),
                    title: if title.trim().is_empty() {
                        "Untitled Note".to_string()
                    } else {
                        title
                    },
                    category,
                    content,
                    tags,
                    favorite: false,
                    linked_problems: linked_problems.unwrap_or_default(),
                    linked_topics: Vec::new(),
                    linked_companies: linked_companies.unwrap_or_default(),
                    updated_at: today,
                },
            );
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn toggle_note_favorite(
    note_id: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        if let Some(note) = guard.notes.iter_mut().find(|n| n.id == note_id) {
            note.favorite = !note.favorite;
        }
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn delete_note(note_id: String, app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.notes.retain(|n| n.id != note_id);
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn update_cloud_url(
    url: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.settings.alpha_cloud_url = url.trim().to_string();
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn reset_workspace_seed(app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        *guard = create_default_state();
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn export_snapshot_json(app_state: State<'_, AppState>) -> Result<String, String> {
    let guard = app_state.data.read().map_err(|_| "lock poisoned")?;
    serde_json::to_string_pretty(&*guard).map_err(|e| e.to_string())
}

#[tauri::command]
fn import_snapshot_json(
    json: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    let parsed: WorkspaceState =
        serde_json::from_str(&json).map_err(|e| format!("Invalid snapshot JSON: {e}"))?;
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        *guard = parsed;
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

fn load_or_seed(app: &AppHandle) -> (WorkspaceState, PathBuf, PathBuf) {
    let base_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let snapshot_path = base_dir.join("workspace_snapshot_v1.json");
    let resumes_dir = base_dir.join("resumes");

    let state = fs::read_to_string(&snapshot_path)
        .ok()
        .and_then(|txt| serde_json::from_str::<WorkspaceState>(&txt).ok())
        .unwrap_or_else(create_default_state);

    let _ = save_snapshot(&state, &snapshot_path);
    (state, snapshot_path, resumes_dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let (state, snapshot_path, resumes_dir) = load_or_seed(app.handle());
            app.manage(AppState {
                data: RwLock::new(state),
                sync_busy: std::sync::atomic::AtomicBool::new(false),
                snapshot_path,
                resumes_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            cloud_sync::workspace_sync_configured,
            cloud_sync::workspace_sync_ready,
            cloud_sync::pair_workspace,
            cloud_sync::sync_workspace,
            cloud_sync::career_resources,
            leetcode::leetcode_summary,
            leetcode::import_leetcode,
            lc_workout::fetch_leetcode_problem,
            lc_workout::run_leetcode_java,
            lc_workout::lc_catalog_stats,
            lc_workout::lc_catalog_list,
            lc_workout::lc_catalog_tags,
            lc_workout::lc_catalog_neighbor,
            lc_workout::lc_catalog_fetch_problem_gz,
            get_workspace,
            save_snapshot_now,
            set_theme,
            update_profile_settings,
            update_study_preferences,
            regenerate_daily_plan,
            add_custom_task,
            delete_task,
            toggle_task_complete,
            reorder_task,
            log_attempt,
            add_problem,
            update_problem,
            delete_problem,
            add_recall_card,
            delete_recall_card,
            update_dsa_node,
            get_recall_preview,
            submit_recall_review,
            run_java_code,
            save_java_snippet,
            add_java_snippet,
            delete_java_snippet,
            update_cs_module_mastery,
            create_resume_folder,
            delete_resume_folder,
            import_resume_file,
            import_resume_bytes,
            update_resume_doc,
            delete_resume_doc,
            read_resume_preview_base64,
            read_resume_text_preview,
            toggle_resume_flag,
            move_application_stage,
            toggle_app_checklist,
            add_app_checklist,
            delete_app_checklist,
            add_application,
            update_application,
            delete_application,
            upsert_note,
            toggle_note_favorite,
            delete_note,
            update_cloud_url,
            reset_workspace_seed,
            export_snapshot_json,
            import_snapshot_json,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Alpha Atlas");
}
