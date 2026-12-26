use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::core::config_store::WorkspaceRegistry;
use crate::platform;
use crate::AppState;

#[derive(Debug, Clone, Serialize)]
pub struct PlatformInfo {
    pub platform: &'static str,
    pub cwd: String,
    #[serde(rename = "configDir")]
    pub config_dir: String,
    #[serde(rename = "pluginsDir")]
    pub plugins_dir: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoadedWorkspace {
    pub path: String,
    pub workspace: crate::core::config_store::WorkspaceMeta,
    #[serde(rename = "enabledPlugins")]
    pub enabled_plugins: Vec<String>,
    #[serde(rename = "disabledPlugins")]
    pub disabled_plugins: Vec<String>,
    #[serde(rename = "pluginSources")]
    pub plugin_sources: Vec<crate::core::config_store::PluginSourceSpec>,
    #[serde(rename = "pluginRegistries")]
    pub plugin_registries: Vec<crate::core::config_store::PluginRegistrySpec>,
    pub plugins: std::collections::HashMap<String, Value>,
    pub registry: WorkspaceRegistry,
    #[serde(rename = "isFirstRun")]
    pub is_first_run: bool,
    #[serde(rename = "referencedSecrets")]
    pub referenced_secrets: Vec<String>,
}

#[tauri::command]
pub fn config_load(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_path: String,
) -> Result<LoadedWorkspace, String> {
    let fallback_dir = app.path().app_config_dir().ok();
    let (root, cfg, registry, is_first_run) = state
        .config
        .init_and_load(&workspace_path, fallback_dir.as_deref())?;
    Ok(LoadedWorkspace {
        path: root.to_string_lossy().to_string(),
        workspace: cfg.workspace,
        enabled_plugins: cfg.enabled_plugins,
        disabled_plugins: cfg.disabled_plugins,
        plugin_sources: cfg.plugin_sources,
        plugin_registries: cfg.plugin_registries,
        plugins: cfg.plugins,
        registry,
        is_first_run,
        referenced_secrets: state.config.referenced_secrets(),
    })
}

#[tauri::command]
pub fn config_reload(state: State<'_, AppState>) -> Result<LoadedWorkspace, String> {
    let (root, cfg, registry) = state.config.reload()?;
    Ok(LoadedWorkspace {
        path: root.to_string_lossy().to_string(),
        workspace: cfg.workspace,
        enabled_plugins: cfg.enabled_plugins,
        disabled_plugins: cfg.disabled_plugins,
        plugin_sources: cfg.plugin_sources,
        plugin_registries: cfg.plugin_registries,
        plugins: cfg.plugins,
        registry,
        is_first_run: false,
        referenced_secrets: state.config.referenced_secrets(),
    })
}

#[tauri::command]
pub fn workspaces_list(state: State<'_, AppState>) -> WorkspaceRegistry {
    state.config.list_workspaces()
}

#[tauri::command]
pub fn workspace_create(
    state: State<'_, AppState>,
    name: String,
    linked_config_path: Option<String>,
) -> Result<LoadedWorkspace, String> {
    let (root, cfg, registry) = state
        .config
        .create_workspace(&name, linked_config_path.as_deref())?;
    Ok(LoadedWorkspace {
        path: root.to_string_lossy().to_string(),
        workspace: cfg.workspace,
        enabled_plugins: cfg.enabled_plugins,
        disabled_plugins: cfg.disabled_plugins,
        plugin_sources: cfg.plugin_sources,
        plugin_registries: cfg.plugin_registries,
        plugins: cfg.plugins,
        registry,
        is_first_run: false,
        referenced_secrets: state.config.referenced_secrets(),
    })
}

#[tauri::command]
pub fn workspace_switch(
    state: State<'_, AppState>,
    id: String,
) -> Result<LoadedWorkspace, String> {
    let (root, cfg, registry) = state.config.switch_workspace(&id)?;
    Ok(LoadedWorkspace {
        path: root.to_string_lossy().to_string(),
        workspace: cfg.workspace,
        enabled_plugins: cfg.enabled_plugins,
        disabled_plugins: cfg.disabled_plugins,
        plugin_sources: cfg.plugin_sources,
        plugin_registries: cfg.plugin_registries,
        plugins: cfg.plugins,
        registry,
        is_first_run: false,
        referenced_secrets: state.config.referenced_secrets(),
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
pub fn config_set_plugin_enabled(
    state: State<'_, AppState>,
    plugin_id: String,
    enabled: bool,
) -> Result<Vec<String>, String> {
    state.config.set_plugin_enabled(&plugin_id, enabled)
}

#[tauri::command]
pub fn config_set_plugins_enabled(
    state: State<'_, AppState>,
    enabled_ids: Vec<String>,
    disabled_ids: Vec<String>,
) -> Result<Vec<String>, String> {
    state
        .config
        .set_plugins_enabled(&enabled_ids, &disabled_ids)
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
pub fn config_write_schema(state: State<'_, AppState>, schema: Value) -> Result<String, String> {
    let base_path = state
        .config
        .config_path()
        .ok_or_else(|| "no workspace is currently loaded".to_string())?;
    let root = base_path
        .parent()
        .ok_or_else(|| "workspace config has no parent directory".to_string())?;
    let schema_dir = root.join(".all-the-things");
    std::fs::create_dir_all(&schema_dir)
        .map_err(|e| format!("failed to create '{}': {}", schema_dir.display(), e))?;
    let schema_path = schema_dir.join("schema.json");
    let json = serde_json::to_string_pretty(&schema)
        .map_err(|e| format!("failed to serialize workspace schema: {}", e))?;
    std::fs::write(&schema_path, format!("{}\n", json))
        .map_err(|e| format!("failed to write '{}': {}", schema_path.display(), e))?;
    Ok(schema_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_platform_info(app: AppHandle) -> PlatformInfo {
    let cwd = std::env::current_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let config_dir = app
        .path()
        .app_config_dir()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let plugins_dir = app
        .path()
        .app_data_dir()
        .map(|p| p.join("plugins").to_string_lossy().to_string())
        .unwrap_or_default();
    PlatformInfo {
        platform: platform::current_platform(),
        cwd,
        config_dir,
        plugins_dir,
    }
}
