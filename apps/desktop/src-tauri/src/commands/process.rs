use tauri::{AppHandle, State};

use crate::core::process_manager::{ProcessInfo, SpawnRequest};
use crate::AppState;

#[tauri::command]
pub fn process_spawn(
    app: AppHandle,
    state: State<'_, AppState>,
    req: SpawnRequest,
) -> Result<String, String> {
    state.processes.spawn(app, req)
}

#[tauri::command]
pub fn process_write(
    state: State<'_, AppState>,
    id: String,
    data: String,
) -> Result<(), String> {
    state.processes.write(&id, &data)
}

#[tauri::command]
pub fn process_kill(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.processes.kill(&id)
}

#[tauri::command]
pub fn process_list(
    state: State<'_, AppState>,
    plugin_id: Option<String>,
) -> Vec<ProcessInfo> {
    state.processes.list(plugin_id.as_deref())
}
