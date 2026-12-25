use serde::Serialize;
use std::fs;
use std::path::Path;
use tauri::{AppHandle, State};

use crate::AppState;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsDirEntry {
    pub name: String,
    pub path: String,
    pub is_directory: bool,
    pub is_file: bool,
}

#[tauri::command]
pub fn fs_read_text(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("failed to read '{}': {}", path, e))
}

#[tauri::command]
pub fn fs_write_text(path: String, content: String) -> Result<(), String> {
    if let Some(parent) = Path::new(&path).parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("failed to create parent directory: {}", e))?;
    }
    fs::write(&path, content).map_err(|e| format!("failed to write '{}': {}", path, e))
}

#[tauri::command]
pub fn fs_exists(path: String) -> bool {
    Path::new(&path).exists()
}

#[tauri::command]
pub fn fs_read_dir(path: String) -> Result<Vec<FsDirEntry>, String> {
    let reader = fs::read_dir(&path)
        .map_err(|e| format!("failed to read directory '{}': {}", path, e))?;
    let mut entries = Vec::new();
    for item in reader {
        let entry = item.map_err(|e| format!("failed to read entry in '{}': {}", path, e))?;
        let file_type = entry
            .file_type()
            .map_err(|e| format!("failed to inspect entry in '{}': {}", path, e))?;
        entries.push(FsDirEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            path: entry.path().to_string_lossy().into_owned(),
            is_directory: file_type.is_dir(),
            is_file: file_type.is_file(),
        });
    }
    entries.sort_by(|a, b| {
        b.is_directory
            .cmp(&a.is_directory)
            .then_with(|| a.name.cmp(&b.name))
    });
    Ok(entries)
}

#[tauri::command]
pub fn fs_watch(
    app: AppHandle,
    state: State<'_, AppState>,
    plugin_id: String,
    path: String,
) -> Result<String, String> {
    state.watcher.watch(app, plugin_id, path)
}

#[tauri::command]
pub fn fs_unwatch(state: State<'_, AppState>, id: String) {
    state.watcher.unwatch(&id);
}
