use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::platform;
use crate::AppState;

#[derive(Debug, Clone, Serialize)]
pub struct PlatformInfo {
    pub platform: &'static str,
    pub cwd: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoadedWorkspace {
    pub path: String,
    pub workspace: crate::core::config_store::WorkspaceMeta,
    #[serde(rename = "enabledPlugins")]
    pub enabled_plugins: Vec<String>,
    pub plugins: std::collections::HashMap<String, Value>,
}

#[tauri::command]
pub fn config_load(
    state: State<'_, AppState>,
    workspace_path: String,
) -> Result<LoadedWorkspace, String> {
    let (root, cfg) = state.config.load(&workspace_path)?;
    Ok(LoadedWorkspace {
        path: root.to_string_lossy().to_string(),
        workspace: cfg.workspace,
        enabled_plugins: cfg.enabled_plugins,
        plugins: cfg.plugins,
    })
}

#[tauri::command]
pub fn config_get_plugin(state: State<'_, AppState>, plugin_id: String) -> Option<Value> {
    state.config.get_plugin(&plugin_id)
}

#[tauri::command]
pub fn config_set_plugin(state: State<'_, AppState>, plugin_id: String, value: Value) {
    state.config.set_plugin(&plugin_id, value);
}

#[tauri::command]
pub fn config_open_file(app: AppHandle, state: State<'_, AppState>) -> Result<String, String> {
    let path = state
        .config
        .config_path()
        .ok_or_else(|| "no workspace is currently loaded".to_string())?;
    let path_str = path.to_string_lossy().to_string();
    app.opener()
        .open_path(&path_str, None::<&str>)
        .map_err(|e| format!("failed to open '{}': {}", path_str, e))?;
    Ok(path_str)
}

#[tauri::command]
pub fn get_platform_info() -> PlatformInfo {
    let cwd = std::env::current_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    PlatformInfo {
        platform: platform::current_platform(),
        cwd,
    }
}
