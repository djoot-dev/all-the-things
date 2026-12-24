use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceMeta {
    pub name: String,
    #[serde(default, rename = "envFiles", skip_serializing_if = "Vec::is_empty")]
    pub env_files: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceConfig {
    pub workspace: WorkspaceMeta,
    #[serde(default, rename = "enabledPlugins", skip_serializing_if = "Vec::is_empty")]
    pub enabled_plugins: Vec<String>,
    #[serde(default, rename = "disabledPlugins", skip_serializing_if = "Vec::is_empty")]
    pub disabled_plugins: Vec<String>,
    #[serde(default)]
    pub plugins: HashMap<String, Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceEntry {
    pub id: String,
    pub name: String,
    #[serde(rename = "configPath")]
    pub config_path: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceRegistry {
    pub active: String,
    pub workspaces: Vec<WorkspaceEntry>,
}

const STARTER_YAML: &str = r#"workspace:
  name: default

enabledPlugins:
  - services
  - terminals

plugins:
  services:
    groups: []
  terminals:
    defaultShell: ""
"#;

pub struct ConfigStore {
    app_config_dir: Mutex<Option<PathBuf>>,
    registry: Mutex<WorkspaceRegistry>,
    root: Mutex<Option<PathBuf>>,
    active_file: Mutex<Option<PathBuf>>,
    config: Mutex<WorkspaceConfig>,
}

impl ConfigStore {
    pub fn new() -> Self {
        Self {
            app_config_dir: Mutex::new(None),
            registry: Mutex::new(WorkspaceRegistry::default()),
            root: Mutex::new(None),
            active_file: Mutex::new(None),
            config: Mutex::new(WorkspaceConfig::default()),
        }
    }

    /// Initializes the workspace registry from `app_config_dir/workspaces.json` (seeding a
    /// default workspace on first run) and loads the active workspace configuration.
    pub fn init_and_load(
        &self,
        launch_cwd: &str,
        app_config_dir: Option<&Path>,
    ) -> Result<(PathBuf, WorkspaceConfig, WorkspaceRegistry), String> {
        let mut reg = if let Some(dir) = app_config_dir {
            *self.app_config_dir.lock().unwrap() = Some(dir.to_path_buf());
            let reg_path = dir.join("workspaces.json");
            if reg_path.exists() {
                let raw = fs::read_to_string(&reg_path)
                    .map_err(|e| format!("failed to read '{}': {}", reg_path.display(), e))?;
                serde_json::from_str::<WorkspaceRegistry>(&raw)
                    .map_err(|e| format!("failed to parse '{}': {}", reg_path.display(), e))?
            } else {
                WorkspaceRegistry::default()
            }
        } else {
            WorkspaceRegistry::default()
        };

        if reg.workspaces.is_empty() {
            let start = PathBuf::from(launch_cwd);
            let default_entry = if let Some(repo_root) = find_workspace_root(&start) {
                let cfg_path = repo_root.join("all-the-things.yaml");
                let cfg = read_yaml_config(&cfg_path).unwrap_or_default();
                let name = if cfg.workspace.name.is_empty() {
                    "default".to_string()
                } else {
                    cfg.workspace.name
                };
                WorkspaceEntry {
                    id: "default".to_string(),
                    name,
                    config_path: cfg_path.to_string_lossy().to_string(),
                }
            } else if let Some(dir) = app_config_dir {
                let cfg_path = ensure_workspace_yaml(dir, "default", "Default")?;
                WorkspaceEntry {
                    id: "default".to_string(),
                    name: "Default".to_string(),
                    config_path: cfg_path.to_string_lossy().to_string(),
                }
            } else {
                let cfg_path = start.join("all-the-things.yaml");
                WorkspaceEntry {
                    id: "default".to_string(),
                    name: "Default".to_string(),
                    config_path: cfg_path.to_string_lossy().to_string(),
                }
            };

            reg.active = default_entry.id.clone();
            reg.workspaces.push(default_entry);
            self.save_registry_inner(&reg)?;
        }

        let active_entry = reg
            .workspaces
            .iter()
            .find(|w| w.id == reg.active)
            .cloned()
            .unwrap_or_else(|| reg.workspaces[0].clone());
        reg.active = active_entry.id.clone();

        let (root, cfg) = self.load_file(Path::new(&active_entry.config_path), &active_entry.name)?;
        *self.registry.lock().unwrap() = reg.clone();
        Ok((root, cfg, reg))
    }

    pub fn list_workspaces(&self) -> WorkspaceRegistry {
        self.registry.lock().unwrap().clone()
    }

    pub fn create_workspace(
        &self,
        name: &str,
        linked_config_path: Option<&str>,
    ) -> Result<(PathBuf, WorkspaceConfig, WorkspaceRegistry), String> {
        let trimmed_name = name.trim();
        if trimmed_name.is_empty() {
            return Err("Workspace name cannot be empty.".to_string());
        }

        let id = slugify(trimmed_name);
        if id.is_empty() {
            return Err("Workspace name must contain letters or numbers.".to_string());
        }

        let mut reg = self.registry.lock().unwrap().clone();
        if reg.workspaces.iter().any(|w| w.id == id) {
            return Err(format!("Workspace '{}' already exists.", id));
        }

        let config_path = if let Some(linked) = linked_config_path
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            let path = PathBuf::from(linked);
            if path.is_dir() {
                let yaml_path = path.join("all-the-things.yaml");
                let yml_path = path.join("all-the-things.yml");
                if yaml_path.is_file() {
                    yaml_path
                } else if yml_path.is_file() {
                    yml_path
                } else {
                    write_starter_yaml(&yaml_path, trimmed_name)?;
                    yaml_path
                }
            } else if path.is_file() {
                path
            } else {
                return Err(format!("Path '{}' does not exist.", path.display()));
            }
        } else {
            let dir = self
                .app_config_dir
                .lock()
                .unwrap()
                .clone()
                .ok_or_else(|| "OS config directory is unavailable".to_string())?;
            ensure_workspace_yaml(&dir, &id, trimmed_name)?
        };

        let entry = WorkspaceEntry {
            id: id.clone(),
            name: trimmed_name.to_string(),
            config_path: config_path.to_string_lossy().to_string(),
        };
        reg.workspaces.push(entry);
        reg.active = id;
        self.save_registry_inner(&reg)?;

        let (root, cfg) = self.load_file(&config_path, trimmed_name)?;
        *self.registry.lock().unwrap() = reg.clone();
        Ok((root, cfg, reg))
    }

    pub fn switch_workspace(
        &self,
        id: &str,
    ) -> Result<(PathBuf, WorkspaceConfig, WorkspaceRegistry), String> {
        let mut reg = self.registry.lock().unwrap().clone();
        let entry = reg
            .workspaces
            .iter()
            .find(|w| w.id == id)
            .cloned()
            .ok_or_else(|| format!("Workspace '{}' not found.", id))?;
        reg.active = entry.id.clone();
        self.save_registry_inner(&reg)?;

        let (root, cfg) = self.load_file(Path::new(&entry.config_path), &entry.name)?;
        *self.registry.lock().unwrap() = reg.clone();
        Ok((root, cfg, reg))
    }

    fn load_file(
        &self,
        base_path: &Path,
        fallback_name: &str,
    ) -> Result<(PathBuf, WorkspaceConfig), String> {
        let root = base_path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."));
        let local_path = root.join("all-the-things.local.yaml");

        let mut cfg = if base_path.exists() {
            read_yaml_config(base_path)?
        } else {
            WorkspaceConfig {
                workspace: WorkspaceMeta {
                    name: fallback_name.to_string(),
                    env_files: Vec::new(),
                },
                enabled_plugins: Vec::new(),
                disabled_plugins: Vec::new(),
                plugins: HashMap::new(),
            }
        };

        if cfg.workspace.name.is_empty() {
            cfg.workspace.name = fallback_name.to_string();
        }

        if local_path.exists() && base_path.file_name() == Some(std::ffi::OsStr::new("all-the-things.yaml")) {
            let local_cfg = read_yaml_config(&local_path)?;
            if !local_cfg.workspace.name.is_empty() {
                cfg.workspace.name = local_cfg.workspace.name;
            }
            if !local_cfg.enabled_plugins.is_empty() {
                cfg.enabled_plugins = local_cfg.enabled_plugins;
            }
            if !local_cfg.disabled_plugins.is_empty() {
                cfg.disabled_plugins = local_cfg.disabled_plugins;
            }
            for (plugin_id, value) in local_cfg.plugins {
                cfg.plugins.insert(plugin_id, value);
            }
        }

        *self.root.lock().unwrap() = Some(root.clone());
        *self.active_file.lock().unwrap() = Some(base_path.to_path_buf());
        *self.config.lock().unwrap() = cfg.clone();
        Ok((root, cfg))
    }

    fn save_registry_inner(&self, reg: &WorkspaceRegistry) -> Result<(), String> {
        let Some(dir) = self.app_config_dir.lock().unwrap().clone() else {
            return Ok(());
        };
        fs::create_dir_all(&dir)
            .map_err(|e| format!("failed to create '{}': {}", dir.display(), e))?;
        let reg_path = dir.join("workspaces.json");
        let text = serde_json::to_string_pretty(reg)
            .map_err(|e| format!("failed to serialize workspaces registry: {}", e))?;
        fs::write(&reg_path, format!("{}\n", text))
            .map_err(|e| format!("failed to write '{}': {}", reg_path.display(), e))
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

    pub fn set_plugin_enabled(&self, plugin_id: &str, enabled: bool) -> Result<Vec<String>, String> {
        let mut cfg = self.config.lock().unwrap();
        if enabled {
            cfg.disabled_plugins.retain(|id| id != plugin_id);
        } else if !cfg.disabled_plugins.iter().any(|id| id == plugin_id) {
            cfg.disabled_plugins.push(plugin_id.to_string());
        }
        let updated = cfg.disabled_plugins.clone();
        let active_path = self.active_file.lock().unwrap().clone();
        let snapshot = cfg.clone();
        drop(cfg);

        if let Some(path) = active_path {
            let yaml = serde_yaml_ng::to_string(&snapshot)
                .map_err(|e| format!("failed to serialize workspace config: {}", e))?;
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("failed to create '{}': {}", parent.display(), e))?;
            }
            fs::write(&path, yaml)
                .map_err(|e| format!("failed to write '{}': {}", path.display(), e))?;
        }

        Ok(updated)
    }

    pub fn config_path(&self) -> Option<PathBuf> {
        self.active_file.lock().unwrap().clone()
    }
}

fn write_starter_yaml(path: &Path, name: &str) -> Result<(), String> {
    let content = STARTER_YAML.replace("name: default", &format!("name: {}", name));
    fs::write(path, content)
        .map_err(|e| format!("failed to write '{}': {}", path.display(), e))
}

fn ensure_workspace_yaml(app_config_dir: &Path, id: &str, name: &str) -> Result<PathBuf, String> {
    let dir = app_config_dir.join("workspaces");
    fs::create_dir_all(&dir)
        .map_err(|e| format!("failed to create '{}': {}", dir.display(), e))?;
    let path = dir.join(format!("{}.yaml", id));
    if !path.exists() {
        write_starter_yaml(&path, name)?;
    }
    Ok(path)
}

fn slugify(input: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in input.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    out.trim_matches('-').to_string()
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
