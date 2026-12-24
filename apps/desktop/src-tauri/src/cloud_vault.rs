use alpha_atlas_core::models::WorkspaceState;
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
};

pub async fn sync_files(
    client: &reqwest::Client,
    origin: &reqwest::Url,
    token: &str,
    vault: &Path,
    local_files: &HashMap<String, PathBuf>,
    workspace: &mut WorkspaceState,
) -> Result<(), String> {
    let max = super::MAX_IMPORT_BYTES;
    std::fs::create_dir_all(vault).map_err(|error| error.to_string())?;
    let root = vault.canonicalize().map_err(|error| error.to_string())?;
    for doc in workspace
        .resume_docs
        .iter_mut()
        .filter(|doc| doc.is_imported)
    {
        let hash = &doc.blake3_hash;
        if hash.len() != 64
            || !hash
                .bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
            || doc.size_bytes > max
        {
            return Err("Invalid resume digest or file size".into());
        }
        let mut address = origin.clone();
        address.set_path(&format!("/api/v1/resume/blobs/{hash}"));
        let destination = root.join(format!("{hash}.blob"));
        let cached = local_files
            .get(hash)
            .filter(|path| verified(path, &root, hash, doc.size_bytes))
            .cloned()
            .or_else(|| {
                verified(&destination, &root, hash, doc.size_bytes).then(|| destination.clone())
            });

        let local_path = if let Some(path) = cached {
            let response = client
                .head(address.clone())
                .bearer_auth(token)
                .send()
                .await
                .map_err(super::cloud_sync::connection_error)?;
            if response.status() == reqwest::StatusCode::NOT_FOUND {
                let bytes = std::fs::read(&path).map_err(|error| error.to_string())?;
                client
                    .put(address)
                    .bearer_auth(token)
                    .body(bytes)
                    .send()
                    .await
                    .map_err(super::cloud_sync::connection_error)?
                    .error_for_status()
                    .map_err(super::cloud_sync::connection_error)?;
            } else {
                response
                    .error_for_status()
                    .map_err(super::cloud_sync::connection_error)?;
            }
            path
        } else {
            let mut response = client
                .get(address)
                .bearer_auth(token)
                .send()
                .await
                .map_err(super::cloud_sync::connection_error)?
                .error_for_status()
                .map_err(super::cloud_sync::connection_error)?;
            let mut bytes = Vec::new();
            while let Some(chunk) = response
                .chunk()
                .await
                .map_err(super::cloud_sync::connection_error)?
            {
                if bytes.len().saturating_add(chunk.len()) as u64 > doc.size_bytes {
                    return Err("Resume download exceeds its declared size".into());
                }
                bytes.extend_from_slice(&chunk);
            }
            if bytes.len() as u64 != doc.size_bytes
                || blake3::hash(&bytes).to_hex().as_str() != hash
            {
                return Err("Resume download failed integrity verification".into());
            }
            let temporary = root.join(format!(".{}.tmp", uuid::Uuid::new_v4()));
            std::fs::write(&temporary, bytes).map_err(|error| error.to_string())?;
            if let Err(error) = std::fs::rename(&temporary, &destination) {
                let _ = std::fs::remove_file(&temporary);
                return Err(error.to_string());
            }
            destination
        };
        doc.local_path = Some(local_path.to_string_lossy().into_owned());
    }
    Ok(())
}

fn verified(path: &Path, root: &Path, hash: &str, size: u64) -> bool {
    let Ok(path) = path.canonicalize() else {
        return false;
    };
    if !path.starts_with(root)
        || !std::fs::metadata(&path).is_ok_and(|m| m.is_file() && m.len() == size)
    {
        return false;
    }
    std::fs::read(path).is_ok_and(|bytes| blake3::hash(&bytes).to_hex().as_str() == hash)
}
