//! Alpha Atlas synchronization protocol and client.

/// Returns the sync module version.
pub const fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Returns the core domain crate version.
pub const fn core_version() -> &'static str {
    alpha_atlas_core::version()
}

/// Returns the storage layer crate version.
pub const fn db_version() -> &'static str {
    alpha_atlas_db::version()
}

/// Merges independent changes and reports the first conflicting field.
/// Objects and arrays of records with stable IDs are merged recursively.
///
/// # Errors
/// Returns the path at which both replicas made incompatible changes.
pub fn merge(
    base: &serde_json::Value,
    local: &serde_json::Value,
    remote: &serde_json::Value,
) -> Result<serde_json::Value, String> {
    merge_value(Some(base), Some(local), Some(remote), "workspace")?
        .ok_or_else(|| "workspace was removed".into())
}

use serde_json::{Map, Value};

fn merge_value(
    base: Option<&Value>,
    local: Option<&Value>,
    remote: Option<&Value>,
    path: &str,
) -> Result<Option<Value>, String> {
    if local == remote || remote == base {
        return Ok(local.cloned());
    }
    if local == base {
        return Ok(remote.cloned());
    }
    match (base, local, remote) {
        (Some(Value::Object(base)), Some(Value::Object(local)), Some(Value::Object(remote))) => {
            merge_fields(base, local, remote, path)
                .map(Value::Object)
                .map(Some)
        }
        (Some(Value::Array(base)), Some(Value::Array(local)), Some(Value::Array(remote))) => {
            let (Some(b), Some(l), Some(r)) = (records(base), records(local), records(remote))
            else {
                return Err(path.into());
            };
            let mut merged = merge_fields(&b, &l, &r, path)?;
            // Keep local order, then append records first seen in the cloud.
            let items = local
                .iter()
                .chain(remote)
                .filter_map(|item| merged.remove(item["id"].as_str()?))
                .collect();
            Ok(Some(Value::Array(items)))
        }
        _ => Err(path.into()),
    }
}

fn records(items: &[Value]) -> Option<Map<String, Value>> {
    let mut by_id = Map::new();
    for item in items {
        let id = item.get("id")?.as_str()?;
        if by_id.insert(id.to_owned(), item.clone()).is_some() {
            return None;
        }
    }
    Some(by_id)
}

fn merge_fields(
    base: &Map<String, Value>,
    local: &Map<String, Value>,
    remote: &Map<String, Value>,
    path: &str,
) -> Result<Map<String, Value>, String> {
    let keys: std::collections::BTreeSet<_> = base
        .keys()
        .chain(local.keys())
        .chain(remote.keys())
        .collect();
    let mut fields = Map::new();
    for key in keys {
        if let Some(value) = merge_value(
            base.get(key),
            local.get(key),
            remote.get(key),
            &format!("{path}.{key}"),
        )? {
            fields.insert(key.clone(), value);
        }
    }
    Ok(fields)
}

#[cfg(test)]
mod tests {
    use super::merge;
    use serde_json::json;

    #[test]
    fn merges_offline_notes_and_preserves_deleted_records() {
        let base = json!({"notes":[{"id":"a","title":"remove"}]});
        let local = json!({"notes":[{"id":"b","title":"Windows"}]});
        let remote = json!({"notes":[{"id":"a","title":"remove"},{"id":"c","title":"Android"}]});
        assert_eq!(
            merge(&base, &local, &remote).unwrap(),
            json!({"notes":[
                {"id":"b","title":"Windows"},{"id":"c","title":"Android"}
            ]})
        );
    }

    #[test]
    fn refuses_concurrent_different_edits() {
        let snapshot = |title| json!({"notes":[{"id":"a","title":title}]});
        assert_eq!(
            merge(&snapshot("old"), &snapshot("one"), &snapshot("two")).unwrap_err(),
            "workspace.notes.a.title"
        );
    }
}
