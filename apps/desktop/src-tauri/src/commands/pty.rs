use tauri::{AppHandle, State};

use crate::core::pty_manager::{PtyCreateRequest, PtySessionInfo};
use crate::AppState;

#[tauri::command]
pub fn pty_create(
    app: AppHandle,
    state: State<'_, AppState>,
    req: PtyCreateRequest,
) -> Result<PtySessionInfo, String> {
    state.ptys.create(app, req)
}

#[tauri::command]
pub fn pty_write(state: State<'_, AppState>, id: String, data: String) -> Result<(), String> {
    state.ptys.write(&id, &data)
}

#[tauri::command]
pub fn pty_resize(
    state: State<'_, AppState>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    state.ptys.resize(&id, cols, rows)
}

#[tauri::command]
pub fn pty_get_buffer(state: State<'_, AppState>, id: String) -> Result<String, String> {
    state.ptys.get_buffer(&id)
}

#[tauri::command]
pub fn pty_kill(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.ptys.kill(&id)
}

#[tauri::command]
pub fn pty_list(state: State<'_, AppState>, plugin_id: Option<String>) -> Vec<PtySessionInfo> {
    state.ptys.list(plugin_id.as_deref())
}
