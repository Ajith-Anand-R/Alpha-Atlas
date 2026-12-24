#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod java_runner;

use alpha_atlas_core::analytics::compute_analytics;
use alpha_atlas_core::fsrs::{apply_review, preview_intervals};
use alpha_atlas_core::models::{
    AnalyticsSummary, Application, ApplicationStage, AttemptLog, AttemptSource, Difficulty,
    IntervalPreview, NoteItem, PlacementLayer, Problem, ProblemStatus, RecallRating,
    ResumeDocument, ResumeVersion, StudyMode, ThemeMode, WorkspaceState,
};
use alpha_atlas_core::planner::generate_daily_plan;
use alpha_atlas_core::seed::create_default_state;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use chrono::Local;
use java_runner::{check_jdk_status, compile_and_run, JavaRunResult, JdkStatus};
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::RwLock;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

const MAX_IMPORT_BYTES: u64 = 25 * 1024 * 1024; // 25 MB cap

struct AppState {
    data: RwLock<WorkspaceState>,
    snapshot_path: PathBuf,
    resumes_dir: PathBuf,
}

#[derive(Serialize)]
struct SnapshotPayload {
    state: WorkspaceState,
    analytics: AnalyticsSummary,
    snapshot_path: String,
    jdk: JdkStatus,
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

fn build_payload(app_state: &AppState) -> Result<SnapshotPayload, String> {
    let guard = app_state.data.read().map_err(|_| "lock poisoned")?;
    let analytics = compute_analytics(&guard);
    Ok(SnapshotPayload {
        state: guard.clone(),
        analytics,
        snapshot_path: app_state.snapshot_path.to_string_lossy().to_string(),
        jdk: check_jdk_status(),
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
fn set_theme(theme: ThemeMode, app_state: State<'_, AppState>) -> Result<SnapshotPayload, String> {
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.settings.theme = theme;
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
    }
    persist_now(&app_state)?;
    build_payload(&app_state)
}

#[tauri::command]
fn add_problem(
    leetcode_num: u32,
    title: String,
    difficulty: Difficulty,
    layers: Vec<PlacementLayer>,
    topics: Vec<String>,
    url: String,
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
                    format!("https://leetcode.com/problems/")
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
                companies: Vec::new(),
                status: ProblemStatus::Todo,
                time_complexity: "—".to_string(),
                space_complexity: "—".to_string(),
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
                prompt_summary: "Custom added problem.".to_string(),
            },
        );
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
fn import_resume_file(
    source_path: String,
    folder_id: String,
    target_role: String,
    app_state: State<'_, AppState>,
) -> Result<SnapshotPayload, String> {
    let src = PathBuf::from(&source_path);
    let meta = fs::metadata(&src).map_err(|e| format!("Cannot read file metadata: {e}"))?;
    if meta.len() > MAX_IMPORT_BYTES {
        return Err("File exceeds 25 MB Phase 1 import limit".to_string());
    }
    let bytes = fs::read(&src).map_err(|e| format!("Cannot read file: {e}"))?;
    let hash = blake3::hash(&bytes).to_hex().to_string();

    let orig_name = src
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("resume.pdf");
    let safe_name = sanitize_filename(orig_name);
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("pdf")
        .to_ascii_lowercase();

    fs::create_dir_all(&app_state.resumes_dir).map_err(|e| e.to_string())?;
    let dest = app_state
        .resumes_dir
        .join(format!("{}_{}", &hash[..12], safe_name));
    if !dest.exists() {
        fs::write(&dest, &bytes).map_err(|e| format!("Failed to copy into vault: {e}"))?;
    }

    let today = Local::now().format("%Y-%m-%d").to_string();
    {
        let mut guard = app_state.data.write().map_err(|_| "lock poisoned")?;
        guard.resume_docs.insert(
            0,
            ResumeDocument {
                id: format!("doc-{}", &Uuid::new_v4().to_string()[..8]),
                folder_id,
                name: safe_name,
                ext,
                blake3_hash: hash.clone(),
                size_bytes: meta.len(),
                local_path: Some(dest.to_string_lossy().to_string()),
                is_imported: true,
                is_default: false,
                favorite: false,
                archived: false,
                tags: vec!["Imported".to_string(), "BLAKE3-Verified".to_string()],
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
                    size_bytes: meta.len(),
                    note: "Imported locally from disk with BLAKE3 integrity hash.".to_string(),
                }],
            },
        );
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

    let path = local_path.ok_or_else(|| "Seeded preview (import a real PDF to render)".to_string())?;
    let bytes = fs::read(&path).map_err(|e| format!("Failed reading file: {e}"))?;
    Ok(BASE64.encode(bytes))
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
fn add_application(
    company: String,
    role: String,
    layer: PlacementLayer,
    ctc_band: String,
    channel: String,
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
                location: "India".to_string(),
                channel: if channel.trim().is_empty() {
                    "Off-Campus".to_string()
                } else {
                    channel.trim().to_string()
                },
                deadline: None,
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

#[tauri::command]
fn upsert_note(
    id: Option<String>,
    title: String,
    category: String,
    content: String,
    tags: Vec<String>,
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
                    linked_problems: Vec::new(),
                    linked_topics: Vec::new(),
                    linked_companies: Vec::new(),
                    updated_at: today,
                },
            );
        }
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

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let (state, snapshot_path, resumes_dir) = load_or_seed(app.handle());
            app.manage(AppState {
                data: RwLock::new(state),
                snapshot_path,
                resumes_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_workspace,
            set_theme,
            update_study_preferences,
            toggle_task_complete,
            reorder_task,
            log_attempt,
            add_problem,
            get_recall_preview,
            submit_recall_review,
            run_java_code,
            save_java_snippet,
            import_resume_file,
            read_resume_preview_base64,
            toggle_resume_flag,
            move_application_stage,
            toggle_app_checklist,
            add_application,
            upsert_note,
            update_cloud_url,
            reset_workspace_seed,
            export_snapshot_json,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Alpha Atlas Desktop");
}
