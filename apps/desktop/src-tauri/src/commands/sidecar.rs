use serde_json::Value;
use tauri::{AppHandle, State};

use crate::core::sidecar_manager::SidecarStartRequest;
use crate::AppState;

#[tauri::command]
pub fn sidecar_start(
    app: AppHandle,
    state: State<'_, AppState>,
    req: SidecarStartRequest,
) -> Result<String, String> {
    state.sidecars.start(app, req)
}

#[tauri::command]
pub async fn sidecar_request(
    state: State<'_, AppState>,
    id: String,
    method: String,
    params: Option<Value>,
    timeout_ms: Option<u64>,
) -> Result<Value, String> {
    state.sidecars.request(&id, method, params, timeout_ms).await
}

#[tauri::command]
pub fn sidecar_notify(
    state: State<'_, AppState>,
    id: String,
    method: String,
    params: Option<Value>,
) -> Result<(), String> {
    state.sidecars.notify(&id, method, params)
}

#[tauri::command]
pub fn sidecar_stop(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state.sidecars.stop(&id)
}
