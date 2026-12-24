use super::{build_payload, save_snapshot, AppState, SnapshotPayload, WorkspaceState};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::State;

#[derive(Deserialize, Serialize)]
pub(super) struct Pairing {
    pub(super) endpoint: String,
    pub(super) certificate: String,
    pub(super) token: String,
}

#[derive(Deserialize)]
struct Revision {
    revision: i64,
    workspace: Option<WorkspaceState>,
}

struct SyncGuard<'a>(&'a AtomicBool);
impl Drop for SyncGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

fn lock(state: &AppState) -> Result<SyncGuard<'_>, String> {
    state
        .sync_busy
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "Workspace sync is already running".to_string())?;
    Ok(SyncGuard(&state.sync_busy))
}

fn path(state: &AppState, file: &str) -> PathBuf {
    state.snapshot_path.with_file_name(file)
}

fn save_json(path: &Path, data: &impl Serialize) -> Result<(), String> {
    let bytes = serde_json::to_vec(data).map_err(|error| error.to_string())?;
    let temporary = path.with_extension(format!("{}.tmp", uuid::Uuid::new_v4()));
    std::fs::write(&temporary, bytes).map_err(|error| error.to_string())?;
    if let Err(error) = std::fs::rename(&temporary, path) {
        let _ = std::fs::remove_file(temporary);
        return Err(error.to_string());
    }
    Ok(())
}

fn portable(mut workspace: WorkspaceState) -> Result<Value, String> {
    workspace.settings.device_id.clear();
    workspace.settings.last_snapshot_at.clear();
    workspace.settings.alpha_cloud_url.clear();
    for doc in &mut workspace.resume_docs {
        doc.local_path = None;
    }
    serde_json::to_value(workspace).map_err(|error| error.to_string())
}

pub(super) fn read_pairing(state: &AppState) -> Result<Pairing, String> {
    let raw = std::fs::read(path(state, "cloud-pairing.json"))
        .map_err(|_| "Pair this device with Alpha Cloud first")?;
    serde_json::from_slice(&raw).map_err(|_| "Atlas pairing file is invalid".to_string())
}

pub(super) fn transport(pairing: &Pairing) -> Result<(reqwest::Client, reqwest::Url), String> {
    let mut url =
        reqwest::Url::parse(&pairing.endpoint).map_err(|_| "Invalid Atlas HTTPS address")?;
    if url.scheme() != "https"
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.path() != "/"
        || url.query().is_some()
        || url.fragment().is_some()
        || pairing.token.len() != 64
        || !pairing.token.bytes().all(|byte| byte.is_ascii_hexdigit())
    {
        return Err("Pairing requires an HTTPS origin and a valid Atlas token".into());
    }
    url.set_path("/api/v1/workspace");
    let certificate = reqwest::Certificate::from_pem(pairing.certificate.as_bytes())
        .map_err(|_| "Invalid Atlas certificate")?;
    let client = reqwest::Client::builder()
        .tls_built_in_root_certs(false)
        .add_root_certificate(certificate)
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|_| "Unable to configure Atlas HTTPS")?;
    Ok((client, url))
}

async fn fetch(
    client: &reqwest::Client,
    url: &reqwest::Url,
    key: &str,
) -> Result<Revision, String> {
    client
        .get(url.clone())
        .bearer_auth(key)
        .send()
        .await
        .map_err(connection_error)?
        .error_for_status()
        .map_err(connection_error)?
        .json()
        .await
        .map_err(connection_error)
}

pub(super) fn connection_error(error: reqwest::Error) -> String {
    match error.status() {
        Some(reqwest::StatusCode::UNAUTHORIZED) => "Atlas rejected this pairing token".into(),
        Some(status) => format!("Atlas returned HTTP {status}"),
        None => "Alpha Cloud is unavailable or its TLS certificate could not be verified".into(),
    }
}

#[tauri::command]
pub fn workspace_sync_configured(state: State<'_, AppState>) -> bool {
    path(&state, "cloud-pairing.json").is_file()
}

#[tauri::command]
pub fn workspace_sync_ready(state: State<'_, AppState>) -> bool {
    workspace_sync_configured(state.clone()) && path(&state, "cloud-base.json").is_file()
}

#[tauri::command]
pub async fn pair_workspace(state: State<'_, AppState>, contents: String) -> Result<(), String> {
    let _guard = lock(&state)?;
    if contents.len() > 24 * 1024 {
        return Err("Pairing file exceeds 24 KiB".into());
    }
    let pairing: Pairing = serde_json::from_str(contents.trim_start_matches('\u{feff}'))
        .map_err(|_| "Invalid Atlas pairing file")?;
    let (client, url) = transport(&pairing)?;
    fetch(&client, &url, &pairing.token).await?;
    let base_path = path(&state, "cloud-base.json");
    if let Ok(old) = std::fs::read(path(&state, "cloud-pairing.json")) {
        let same_endpoint = serde_json::from_slice::<Pairing>(&old)
            .is_ok_and(|old| old.endpoint == pairing.endpoint);
        if !same_endpoint && base_path.exists() {
            std::fs::remove_file(&base_path).map_err(|error| error.to_string())?;
        }
    }
    save_json(&path(&state, "cloud-pairing.json"), &pairing)
}

#[tauri::command]
pub async fn sync_workspace(
    state: State<'_, AppState>,
    join: bool,
) -> Result<SnapshotPayload, String> {
    let _guard = lock(&state)?;
    let raw = std::fs::read(path(&state, "cloud-pairing.json"))
        .map_err(|_| "Pair this device with Alpha Cloud first")?;
    let pairing: Pairing =
        serde_json::from_slice(&raw).map_err(|_| "Atlas pairing file is invalid")?;
    let (client, url) = transport(&pairing)?;
    let snapshot = state.data.read().map_err(|_| "lock poisoned")?.clone();
    let local_files = snapshot
        .resume_docs
        .iter()
        .filter_map(|doc| {
            doc.local_path
                .as_ref()
                .map(|p| (doc.blake3_hash.clone(), PathBuf::from(p)))
        })
        .collect();
    let local = portable(snapshot)?;
    let base_path = path(&state, "cloud-base.json");
    let base: Option<Value> = match std::fs::read(&base_path) {
        Ok(raw) => {
            Some(serde_json::from_slice(&raw).map_err(|_| "Local sync baseline is invalid")?)
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => None,
        Err(error) => return Err(error.to_string()),
    };

    for _ in 0..3 {
        let version = fetch(&client, &url, &pairing.token).await?;
        let remote = version.workspace.map(portable).transpose()?;
        let merged = match (&base, &remote) {
            (_, Some(remote)) if join => remote.clone(),
            (Some(base), Some(remote)) => alpha_atlas_sync::merge(base, &local, remote)
                .map_err(|path| format!("Both devices changed {path}. Local edits are still saved. Resolve the difference or restore the cloud copy."))?,
            (None, Some(remote)) if &local == remote => local.clone(),
            (None, Some(_)) => return Err("This cloud workspace already has data. Choose Join cloud workspace to keep a local recovery copy and download it.".into()),
            (Some(_), None) => return Err("The cloud workspace is missing. Local changes are saved on this device.".into()),
            (None, None) if join => return Err("The cloud workspace is empty. Use Sync now to publish this device's workspace.".into()),
            (None, None) => local.clone(),
        };
        let mut incoming: WorkspaceState =
            serde_json::from_value(merged.clone()).map_err(|error| error.to_string())?;
        super::cloud_vault::sync_files(
            &client,
            &url,
            &pairing.token,
            &state.resumes_dir,
            &local_files,
            &mut incoming,
        )
        .await?;
        if remote.as_ref() != Some(&merged) {
            let reply = client
                .put(url.clone())
                .bearer_auth(&pairing.token)
                .json(&serde_json::json!({"revision":version.revision,"workspace":merged}))
                .send()
                .await
                .map_err(connection_error)?;
            if reply.status() == reqwest::StatusCode::CONFLICT {
                continue;
            }
            reply.error_for_status().map_err(connection_error)?;
        }

        {
            let mut current = state.data.write().map_err(|_| "lock poisoned")?;
            if portable(current.clone())? != local {
                return Err(
                    "The workspace changed during sync. Sync again to pick up the latest edits."
                        .into(),
                );
            }
            let changed_paths = incoming.resume_docs.iter().any(|doc| {
                current
                    .resume_docs
                    .iter()
                    .find(|old| old.id == doc.id)
                    .is_some_and(|old| old.local_path != doc.local_path)
            });
            if merged != local || changed_paths {
                if join {
                    let filename = format!("before-cloud-join-{}.json", uuid::Uuid::new_v4());
                    save_snapshot(&current, &path(&state, &filename))?;
                }
                incoming
                    .settings
                    .device_id
                    .clone_from(&current.settings.device_id);
                incoming
                    .settings
                    .alpha_cloud_url
                    .clone_from(&current.settings.alpha_cloud_url);
                incoming
                    .settings
                    .last_snapshot_at
                    .clone_from(&current.settings.last_snapshot_at);
                save_snapshot(&incoming, &state.snapshot_path)?;
                *current = incoming;
            }
            save_json(&base_path, &merged)?;
        }
        return build_payload(&state);
    }
    Err("Another device is syncing. Try again in a moment.".into())
}

#[derive(Serialize, Deserialize)]
pub struct CareerResource {
    id: String,
    company: String,
    title: String,
    kind: String,
    source: String,
    summary: String,
}

#[derive(Serialize)]
pub struct CareerResources {
    records: Vec<CareerResource>,
    cached: bool,
}

#[tauri::command]
pub async fn career_resources(state: State<'_, AppState>) -> Result<CareerResources, String> {
    let pairing: Pairing = serde_json::from_slice(
        &std::fs::read(path(&state, "cloud-pairing.json"))
            .map_err(|_| "Pair with Alpha Cloud in Settings to load preparation resources.")?,
    )
    .map_err(|_| "Atlas pairing file is invalid")?;
    let (client, mut url) = transport(&pairing)?;
    url.set_path("/api/v1/career/resources");
    let result = async {
        client
            .get(url)
            .bearer_auth(pairing.token)
            .send()
            .await?
            .error_for_status()?
            .json::<Vec<CareerResource>>()
            .await
    }
    .await;
    let cache = path(&state, "career-resources.json");
    match result {
        Ok(records) => {
            save_json(&cache, &records)?;
            Ok(CareerResources {
                records,
                cached: false,
            })
        }
        Err(error) => {
            let records = std::fs::read(cache)
                .ok()
                .and_then(|bytes| serde_json::from_slice(&bytes).ok())
                .ok_or_else(|| connection_error(error))?;
            Ok(CareerResources {
                records,
                cached: true,
            })
        }
    }
}
