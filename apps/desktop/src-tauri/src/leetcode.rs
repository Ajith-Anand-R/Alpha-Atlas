use alpha_atlas_db::{Export, Summary};
use tauri::{AppHandle, Manager};

fn database_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("leetcode.sqlite3"))
}

#[tauri::command]
pub async fn leetcode_summary(app: AppHandle) -> Result<Summary, String> {
    let path = database_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        tauri::async_runtime::block_on(async move {
            let pool = alpha_atlas_db::open(&path)
                .await
                .map_err(|error| error.to_string())?;
            alpha_atlas_db::summary(&pool)
                .await
                .map_err(|error| error.to_string())
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn import_leetcode(app: AppHandle, contents: String) -> Result<Summary, String> {
    if contents.len() > 25 * 1024 * 1024 {
        return Err("LeetCode export exceeds 25 MiB".into());
    }
    let path = database_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let export: Export = serde_json::from_str(contents.trim_start_matches('\u{feff}'))
            .map_err(|error| format!("Invalid LeetCode export: {error}"))?;
        tauri::async_runtime::block_on(async move {
            let pool = alpha_atlas_db::open(&path)
                .await
                .map_err(|error| error.to_string())?;
            alpha_atlas_db::import(&pool, export.submissions)
                .await
                .map_err(|error| error.to_string())?;
            alpha_atlas_db::summary(&pool)
                .await
                .map_err(|error| error.to_string())
        })
    })
    .await
    .map_err(|error| error.to_string())?
}
