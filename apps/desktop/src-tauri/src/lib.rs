mod commands;
mod core;
mod platform;

use std::sync::Arc;
use tauri::RunEvent;

use core::config_store::ConfigStore;
use core::process_manager::ProcessManager;
use core::pty_manager::PtyManager;
use core::sidecar_manager::SidecarManager;
use core::watcher::FsWatcherManager;

#[derive(Clone)]
pub struct AppState {
    pub processes: Arc<ProcessManager>,
    pub ptys: Arc<PtyManager>,
    pub sidecars: Arc<SidecarManager>,
    pub config: Arc<ConfigStore>,
    pub watcher: Arc<FsWatcherManager>,
}

pub fn run() {
    let state = AppState {
        processes: Arc::new(ProcessManager::new()),
        ptys: Arc::new(PtyManager::new()),
        sidecars: Arc::new(SidecarManager::new()),
        config: Arc::new(ConfigStore::new()),
        watcher: Arc::new(FsWatcherManager::new()),
    };

    let shutdown_state = state.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::process::process_spawn,
            commands::process::process_write,
            commands::process::process_kill,
            commands::process::process_list,
            commands::pty::pty_create,
            commands::pty::pty_write,
            commands::pty::pty_resize,
            commands::pty::pty_get_buffer,
            commands::pty::pty_kill,
            commands::pty::pty_list,
            commands::fs::fs_read_text,
            commands::fs::fs_write_text,
            commands::fs::fs_exists,
            commands::fs::fs_read_dir,
            commands::fs::fs_watch,
            commands::fs::fs_unwatch,
            commands::net::net_is_port_open,
            commands::net::net_find_free_port,
            commands::config::config_load,
            commands::config::config_reload,
            commands::config::workspaces_list,
            commands::config::workspace_create,
            commands::config::workspace_switch,
            commands::config::config_get_plugin,
            commands::config::config_set_plugin,
            commands::config::config_set_plugin_enabled,
            commands::config::config_set_plugins_enabled,
            commands::config::config_open_file,
            commands::config::config_write_schema,
            commands::config::get_platform_info,
            commands::plugins::plugins_discover,
            commands::plugins::plugins_read_entry,
            commands::plugins::plugins_create,
            commands::plugins::plugins_install_from_source,
            commands::plugins::plugins_uninstall,
            commands::plugins::plugins_update,
            commands::plugins::plugins_fetch_registry,
            commands::plugins::plugins_start_watch,
            commands::sidecar::sidecar_start,
            commands::sidecar::sidecar_request,
            commands::sidecar::sidecar_notify,
            commands::sidecar::sidecar_stop,
            commands::secrets::secrets_get,
            commands::secrets::secrets_set,
            commands::secrets::secrets_delete,
        ])
        .build(tauri::generate_context!())
        .expect("error while building All the Things")
        .run(move |_app, event| {
            if let RunEvent::ExitRequested { .. } = event {
                shutdown_state.watcher.unwatch_all();
                shutdown_state.ptys.kill_all();
                shutdown_state.processes.kill_all();
                shutdown_state.sidecars.kill_all();
            }
        });
}
