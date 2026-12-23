use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
pub struct DiscoveredPlugin {
    pub id: String,
    pub manifest: Value,
    #[serde(rename = "entryPath")]
    pub entry_path: String,
    #[serde(rename = "dirPath")]
    pub dir_path: String,
    /// Origin scope: "user" (~/.all-the-things/plugins) or "workspace" (.all-the-things/plugins).
    pub scope: &'static str,
}

fn user_plugins_dir() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)?;
    Some(home.join(".all-the-things").join("plugins"))
}

fn scan_dir(dir: &Path, scope: &'static str, found: &mut HashMap<String, DiscoveredPlugin>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let manifest_path = path.join("manifest.json");
        if !manifest_path.is_file() {
            continue;
        }
        let Ok(raw) = fs::read_to_string(&manifest_path) else {
            continue;
        };
        let Ok(manifest) = serde_json::from_str::<Value>(&raw) else {
            continue;
        };
        let Some(id) = manifest.get("id").and_then(Value::as_str).map(String::from) else {
            continue;
        };

        let entry_file = manifest
            .get("entry")
            .and_then(Value::as_str)
            .unwrap_or("index.js");
        let entry_path = path.join(entry_file);
        if !entry_path.is_file() {
            continue;
        }

        found.insert(
            id.clone(),
            DiscoveredPlugin {
                id,
                manifest,
                entry_path: entry_path.to_string_lossy().to_string(),
                dir_path: path.to_string_lossy().to_string(),
                scope,
            },
        );
    }
}

/// Discovers external plugins from the user directory and the active workspace.
/// Workspace plugins override user plugins sharing the same `id`.
#[tauri::command]
pub fn plugins_discover(workspace_path: String) -> Vec<DiscoveredPlugin> {
    let mut found: HashMap<String, DiscoveredPlugin> = HashMap::new();

    if let Some(user_dir) = user_plugins_dir() {
        scan_dir(&user_dir, "user", &mut found);
    }
    let workspace_dir = PathBuf::from(workspace_path)
        .join(".all-the-things")
        .join("plugins");
    scan_dir(&workspace_dir, "workspace", &mut found);

    let mut list: Vec<DiscoveredPlugin> = found.into_values().collect();
    list.sort_by(|a, b| a.id.cmp(&b.id));
    list
}

/// Reads an external plugin's entry module source for dynamic loading.
#[tauri::command]
pub fn plugins_read_entry(entry_path: String) -> Result<String, String> {
    fs::read_to_string(&entry_path)
        .map_err(|e| format!("failed to read plugin entry '{}': {}", entry_path, e))
}
