use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceMeta {
    pub name: String,
    #[serde(default, rename = "envFiles")]
    pub env_files: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceConfig {
    pub workspace: WorkspaceMeta,
    #[serde(default, rename = "enabledPlugins")]
    pub enabled_plugins: Vec<String>,
    #[serde(default)]
    pub plugins: HashMap<String, Value>,
}

pub struct ConfigStore {
    root: Mutex<Option<PathBuf>>,
    config: Mutex<WorkspaceConfig>,
}

impl ConfigStore {
    pub fn new() -> Self {
        Self {
            root: Mutex::new(None),
            config: Mutex::new(WorkspaceConfig::default()),
        }
    }

    /// Loads `all-the-things.yaml` and merges optional `all-the-things.local.yaml`.
    /// Walks upward from `workspace_path` so dev launches inside subdirectories still find it.
    pub fn load(&self, workspace_path: &str) -> Result<(PathBuf, WorkspaceConfig), String> {
        let start = PathBuf::from(workspace_path);
        let root = find_workspace_root(&start).unwrap_or(start);
        let base_path = root.join("all-the-things.yaml");
        let local_path = root.join("all-the-things.local.yaml");

        let mut cfg = if base_path.exists() {
            read_yaml_config(&base_path)?
        } else {
            WorkspaceConfig {
                workspace: WorkspaceMeta {
                    name: root
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_else(|| "workspace".to_string()),
                    env_files: Vec::new(),
                },
                enabled_plugins: Vec::new(),
                plugins: HashMap::new(),
            }
        };

        if local_path.exists() {
            let local_cfg = read_yaml_config(&local_path)?;
            if !local_cfg.workspace.name.is_empty() {
                cfg.workspace.name = local_cfg.workspace.name;
            }
            if !local_cfg.enabled_plugins.is_empty() {
                cfg.enabled_plugins = local_cfg.enabled_plugins;
            }
            for (plugin_id, value) in local_cfg.plugins {
                cfg.plugins.insert(plugin_id, value);
            }
        }

        *self.root.lock().unwrap() = Some(root.clone());
        *self.config.lock().unwrap() = cfg.clone();
        Ok((root, cfg))
    }

    pub fn get_plugin(&self, plugin_id: &str) -> Option<Value> {
        self.config.lock().unwrap().plugins.get(plugin_id).cloned()
    }

    pub fn set_plugin(&self, plugin_id: &str, value: Value) {
        self.config
            .lock()
            .unwrap()
            .plugins
            .insert(plugin_id.to_string(), value);
    }

    pub fn config_path(&self) -> Option<PathBuf> {
        self.root
            .lock()
            .unwrap()
            .as_ref()
            .map(|r| r.join("all-the-things.yaml"))
    }
}

fn find_workspace_root(start: &Path) -> Option<PathBuf> {
    let mut current = Some(start);
    while let Some(dir) = current {
        if dir.join("all-the-things.yaml").exists() {
            return Some(dir.to_path_buf());
        }
        current = dir.parent();
    }
    None
}

fn read_yaml_config(path: &Path) -> Result<WorkspaceConfig, String> {
    let raw = fs::read_to_string(path)
        .map_err(|e| format!("failed to read '{}': {}", path.display(), e))?;
    serde_yaml_ng::from_str::<WorkspaceConfig>(&raw)
        .map_err(|e| format!("failed to parse '{}': {}", path.display(), e))
}
