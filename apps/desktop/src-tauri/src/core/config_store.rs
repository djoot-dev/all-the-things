use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cell::RefCell;
use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const WORKSPACE_SECRET_SCOPE: &str = "workspace";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceMeta {
    pub name: String,
    #[serde(default, rename = "envFiles", skip_serializing_if = "Vec::is_empty")]
    pub env_files: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct PluginSourceSpec {
    pub id: String,
    pub source: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct PluginRegistrySpec {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    pub url: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WorkspaceConfig {
    pub workspace: WorkspaceMeta,
    #[serde(default, rename = "enabledPlugins", skip_serializing_if = "Vec::is_empty")]
    pub enabled_plugins: Vec<String>,
    #[serde(default, rename = "disabledPlugins", skip_serializing_if = "Vec::is_empty")]
    pub disabled_plugins: Vec<String>,
    #[serde(default, rename = "pluginSources", skip_serializing_if = "Vec::is_empty")]
    pub plugin_sources: Vec<PluginSourceSpec>,
    #[serde(default, rename = "pluginRegistries", skip_serializing_if = "Vec::is_empty")]
    pub plugin_registries: Vec<PluginRegistrySpec>,
    #[serde(default)]
    pub plugins: HashMap<String, Value>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct LocalOverrideConfig {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace: Option<WorkspaceMeta>,
    #[serde(default, rename = "enabledPlugins", skip_serializing_if = "Vec::is_empty")]
    pub enabled_plugins: Vec<String>,
    #[serde(default, rename = "disabledPlugins", skip_serializing_if = "Vec::is_empty")]
    pub disabled_plugins: Vec<String>,
    #[serde(default, rename = "pluginSources", skip_serializing_if = "Vec::is_empty")]
    pub plugin_sources: Vec<PluginSourceSpec>,
    #[serde(default, rename = "pluginRegistries", skip_serializing_if = "Vec::is_empty")]
    pub plugin_registries: Vec<PluginRegistrySpec>,
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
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
    referenced_secrets: Mutex<Vec<String>>,
}

impl ConfigStore {
    pub fn new() -> Self {
        Self {
            app_config_dir: Mutex::new(None),
            registry: Mutex::new(WorkspaceRegistry::default()),
            root: Mutex::new(None),
            active_file: Mutex::new(None),
            config: Mutex::new(WorkspaceConfig::default()),
            referenced_secrets: Mutex::new(Vec::new()),
        }
    }

    pub fn referenced_secrets(&self) -> Vec<String> {
        self.referenced_secrets.lock().unwrap().clone()
    }

    pub fn reload(&self) -> Result<(PathBuf, WorkspaceConfig, WorkspaceRegistry), String> {
        let active_path = self
            .active_file
            .lock()
            .unwrap()
            .clone()
            .ok_or_else(|| "no workspace is currently loaded".to_string())?;
        let reg = self.registry.lock().unwrap().clone();
        let fallback_name = reg
            .workspaces
            .iter()
            .find(|w| w.id == reg.active)
            .map(|w| w.name.clone())
            .unwrap_or_else(|| "workspace".to_string());
        let (root, cfg) = self.load_file(&active_path, &fallback_name)?;
        Ok((root, cfg, reg))
    }

    /// Initializes the workspace registry from `app_config_dir/workspaces.json` (seeding a
    /// default workspace on first run) and loads the active workspace configuration.
    /// Returns `(root, config, registry, is_first_run)`.
    pub fn init_and_load(
        &self,
        launch_cwd: &str,
        app_config_dir: Option<&Path>,
    ) -> Result<(PathBuf, WorkspaceConfig, WorkspaceRegistry, bool), String> {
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

        let is_first_run = reg.workspaces.is_empty();
        if is_first_run {
            let start = PathBuf::from(launch_cwd);
            let default_entry = if let Some(repo_root) = find_workspace_root(&start) {
                let yaml_path = repo_root.join("all-the-things.yaml");
                let cfg_path = if yaml_path.is_file() {
                    yaml_path
                } else {
                    repo_root.join("all-the-things.yml")
                };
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
        Ok((root, cfg, reg, is_first_run))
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
        let local_path = find_local_override_path(base_path);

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
                plugin_sources: Vec::new(),
                plugin_registries: Vec::new(),
                plugins: HashMap::new(),
            }
        };

        if cfg.workspace.name.is_empty() {
            cfg.workspace.name = fallback_name.to_string();
        }

        if let Some(ref lp) = local_path {
            let local_cfg = read_local_override_config(lp)?;
            merge_workspace_config(&mut cfg, local_cfg);
        }

        // Collect `${secret:...}` references before interpolation so the UI can surface
        // missing or configured keychain keys without ever persisting secret values.
        let referenced = collect_workspace_secret_refs(&cfg);

        // Resolve platform overrides and `${...}` variable interpolation across plugin configs.
        let platform = crate::platform::current_platform();
        let env_map = load_env_files(&root, &cfg.workspace.env_files);
        let ctx = InterpolationContext::with_keychain(
            root.to_string_lossy().to_string(),
            resolve_home_dir(),
            platform.to_string(),
            env_map,
        );
        for spec in &mut cfg.plugin_sources {
            spec.source = interpolate_string(&spec.source, &ctx, None);
        }
        for reg in &mut cfg.plugin_registries {
            reg.url = interpolate_string(&reg.url, &ctx, None);
        }
        for (plugin_id, value) in cfg.plugins.iter_mut() {
            let taken = std::mem::take(value);
            *value = resolve_config_value(taken, &ctx, Some(plugin_id.as_str()));
        }

        *self.root.lock().unwrap() = Some(root.clone());
        *self.active_file.lock().unwrap() = Some(base_path.to_path_buf());
        *self.config.lock().unwrap() = cfg.clone();
        *self.referenced_secrets.lock().unwrap() = referenced;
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
        if enabled {
            self.set_plugins_enabled(&[plugin_id.to_string()], &[])
        } else {
            self.set_plugins_enabled(&[], &[plugin_id.to_string()])
        }
    }

    /// Batch-updates enabled/disabled plugin states and persists them to the local override file.
    pub fn set_plugins_enabled(
        &self,
        enabled_ids: &[String],
        disabled_ids: &[String],
    ) -> Result<Vec<String>, String> {
        let mut cfg = self.config.lock().unwrap();
        for plugin_id in enabled_ids {
            cfg.disabled_plugins.retain(|id| id != plugin_id);
        }
        for plugin_id in disabled_ids {
            if !cfg.disabled_plugins.iter().any(|id| id == plugin_id) {
                cfg.disabled_plugins.push(plugin_id.clone());
            }
        }
        let updated = cfg.disabled_plugins.clone();
        let active_path = self.active_file.lock().unwrap().clone();
        drop(cfg);

        // Persist UI enable/disable toggles to the gitignored local override file
        // so the checked-in `all-the-things.yaml` keeps its formatting and comments.
        if let Some(base_path) = active_path {
            let base_disabled = if base_path.is_file() {
                read_yaml_config(&base_path)
                    .map(|c| c.disabled_plugins)
                    .unwrap_or_default()
            } else {
                Vec::new()
            };

            let local_path = find_local_override_path(&base_path)
                .unwrap_or_else(|| local_override_path_for(&base_path));
            let mut local_cfg = if local_path.is_file() {
                read_local_override_config(&local_path)?
            } else {
                LocalOverrideConfig::default()
            };

            for plugin_id in enabled_ids {
                local_cfg.disabled_plugins.retain(|id| id != plugin_id);
                if base_disabled.iter().any(|id| id == plugin_id)
                    && !local_cfg.enabled_plugins.iter().any(|id| id == plugin_id)
                {
                    local_cfg.enabled_plugins.push(plugin_id.clone());
                }
            }
            for plugin_id in disabled_ids {
                local_cfg.enabled_plugins.retain(|id| id != plugin_id);
                if !local_cfg.disabled_plugins.iter().any(|id| id == plugin_id) {
                    local_cfg.disabled_plugins.push(plugin_id.clone());
                }
            }

            let yaml = serde_yaml_ng::to_string(&local_cfg)
                .map_err(|e| format!("failed to serialize local override config: {}", e))?;
            if let Some(parent) = local_path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("failed to create '{}': {}", parent.display(), e))?;
            }
            fs::write(&local_path, yaml)
                .map_err(|e| format!("failed to write '{}': {}", local_path.display(), e))?;
        }

        Ok(updated)
    }

    pub fn config_path(&self) -> Option<PathBuf> {
        self.active_file.lock().unwrap().clone()
    }

    pub fn plugin_sources(&self) -> Vec<PluginSourceSpec> {
        self.config.lock().unwrap().plugin_sources.clone()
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
        if dir.join("all-the-things.yaml").exists() || dir.join("all-the-things.yml").exists() {
            return Some(dir.to_path_buf());
        }
        current = dir.parent();
    }
    None
}

/// Returns the canonical `<stem>.local.<ext>` path alongside `base_path`.
pub(crate) fn local_override_path_for(base_path: &Path) -> PathBuf {
    let parent = base_path.parent().unwrap_or_else(|| Path::new("."));
    let stem = base_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("all-the-things");
    let ext = base_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("yaml");
    parent.join(format!("{}.local.{}", stem, ext))
}

/// Locates an existing local override file (`.local.yaml` or `.local.yml`) for `base_path`.
fn find_local_override_path(base_path: &Path) -> Option<PathBuf> {
    let primary = local_override_path_for(base_path);
    if primary.is_file() {
        return Some(primary);
    }
    let parent = base_path.parent().unwrap_or_else(|| Path::new("."));
    let stem = base_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("all-the-things");
    for ext in ["yaml", "yml"] {
        let candidate = parent.join(format!("{}.local.{}", stem, ext));
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

/// Merges a local override config onto the base workspace config without clobbering
/// unrelated plugin keys or sibling array items.
fn merge_workspace_config(base: &mut WorkspaceConfig, local: LocalOverrideConfig) {
    if let Some(ws) = local.workspace {
        if !ws.name.is_empty() {
            base.workspace.name = ws.name;
        }
        for env_file in ws.env_files {
            if !base.workspace.env_files.contains(&env_file) {
                base.workspace.env_files.push(env_file);
            }
        }
    }
    for plugin_id in &local.enabled_plugins {
        if !base.enabled_plugins.contains(plugin_id) {
            base.enabled_plugins.push(plugin_id.clone());
        }
        base.disabled_plugins.retain(|id| id != plugin_id);
    }
    for plugin_id in local.disabled_plugins {
        if !base.disabled_plugins.contains(&plugin_id) {
            base.disabled_plugins.push(plugin_id);
        }
    }
    for spec in local.plugin_sources {
        if let Some(existing) = base.plugin_sources.iter_mut().find(|s| s.id == spec.id) {
            existing.source = spec.source;
        } else {
            base.plugin_sources.push(spec);
        }
    }
    for reg in local.plugin_registries {
        if let Some(existing) = base.plugin_registries.iter_mut().find(|r| r.url == reg.url) {
            if reg.name.is_some() {
                existing.name = reg.name;
            }
        } else {
            base.plugin_registries.push(reg);
        }
    }
    for (plugin_id, overlay) in local.plugins {
        match base.plugins.remove(&plugin_id) {
            Some(existing) => {
                base.plugins
                    .insert(plugin_id, deep_merge_json(existing, overlay));
            }
            None => {
                base.plugins.insert(plugin_id, overlay);
            }
        }
    }
}

/// Recursively merges `overlay` onto `base`.
/// - Objects are merged key-by-key (`null` in overlay removes the key).
/// - Arrays of keyed objects (sharing a string `id` or `name` field) are merged by key in-place,
///   appending new entries.
/// - Other arrays and primitives are replaced by `overlay`.
fn deep_merge_json(base: Value, overlay: Value) -> Value {
    match (base, overlay) {
        (Value::Object(mut base_map), Value::Object(overlay_map)) => {
            for (k, v) in overlay_map {
                if v.is_null() {
                    base_map.remove(&k);
                } else if let Some(existing) = base_map.remove(&k) {
                    base_map.insert(k, deep_merge_json(existing, v));
                } else {
                    base_map.insert(k, v);
                }
            }
            Value::Object(base_map)
        }
        (Value::Array(mut base_arr), Value::Array(overlay_arr)) => {
            if let Some(key_field) = detect_merge_key(&base_arr, &overlay_arr) {
                for item in overlay_arr {
                    let key = item
                        .as_object()
                        .and_then(|o| o.get(key_field))
                        .and_then(|v| v.as_str())
                        .map(str::to_owned);
                    if let Some(key) = key {
                        if let Some(pos) = base_arr.iter().position(|existing| {
                            existing
                                .as_object()
                                .and_then(|o| o.get(key_field))
                                .and_then(|v| v.as_str())
                                == Some(key.as_str())
                        }) {
                            let existing = base_arr[pos].clone();
                            base_arr[pos] = deep_merge_json(existing, item);
                            continue;
                        }
                    }
                    base_arr.push(item);
                }
                Value::Array(base_arr)
            } else {
                Value::Array(overlay_arr)
            }
        }
        (_, overlay) => overlay,
    }
}

fn detect_merge_key(base: &[Value], overlay: &[Value]) -> Option<&'static str> {
    if overlay.is_empty() {
        return None;
    }
    for candidate in ["id", "name"] {
        let all_have_key = base.iter().chain(overlay.iter()).all(|item| {
            item.as_object()
                .and_then(|o| o.get(candidate))
                .and_then(|v| v.as_str())
                .is_some()
        });
        if all_have_key {
            return Some(candidate);
        }
    }
    None
}

fn read_local_override_config(path: &Path) -> Result<LocalOverrideConfig, String> {
    let raw = fs::read_to_string(path)
        .map_err(|e| format!("failed to read '{}': {}", path.display(), e))?;
    if raw.trim().is_empty() {
        return Ok(LocalOverrideConfig::default());
    }
    serde_yaml_ng::from_str::<LocalOverrideConfig>(&raw)
        .map_err(|e| format!("failed to parse '{}': {}", path.display(), e))
}

fn read_yaml_config(path: &Path) -> Result<WorkspaceConfig, String> {
    let raw = fs::read_to_string(path)
        .map_err(|e| format!("failed to read '{}': {}", path.display(), e))?;
    serde_yaml_ng::from_str::<WorkspaceConfig>(&raw)
        .map_err(|e| format!("failed to parse '{}': {}", path.display(), e))
}

type SecretLookup = Box<dyn Fn(&str, &str) -> Option<String>>;

struct InterpolationContext {
    workspace_root: String,
    home: String,
    platform: String,
    env_files: HashMap<String, String>,
    secret_lookup: SecretLookup,
    secret_cache: RefCell<HashMap<(String, String), Option<String>>>,
}

impl InterpolationContext {
    fn with_keychain(
        workspace_root: String,
        home: String,
        platform: String,
        env_files: HashMap<String, String>,
    ) -> Self {
        Self {
            workspace_root,
            home,
            platform,
            env_files,
            secret_lookup: Box::new(|scope, key| {
                crate::commands::secrets::read_secret_value(scope, key)
                    .ok()
                    .flatten()
            }),
            secret_cache: RefCell::new(HashMap::new()),
        }
    }

    fn lookup_secret(&self, scope: &str, key: &str) -> Option<String> {
        let cache_key = (scope.to_string(), key.to_string());
        if let Some(cached) = self.secret_cache.borrow().get(&cache_key) {
            return cached.clone();
        }
        let val = (self.secret_lookup)(scope, key).filter(|v| !v.is_empty());
        self.secret_cache.borrow_mut().insert(cache_key, val.clone());
        val
    }
}

/// Scans a raw workspace config for `${secret:...}` references before interpolation.
fn collect_workspace_secret_refs(cfg: &WorkspaceConfig) -> Vec<String> {
    let mut keys = BTreeSet::new();
    for spec in &cfg.plugin_sources {
        collect_secret_refs_from_str(&spec.source, &mut keys);
    }
    for reg in &cfg.plugin_registries {
        collect_secret_refs_from_str(&reg.url, &mut keys);
    }
    for value in cfg.plugins.values() {
        collect_secret_refs_from_value(value, &mut keys);
    }
    keys.into_iter().collect()
}

fn collect_secret_refs_from_value(value: &Value, out: &mut BTreeSet<String>) {
    match value {
        Value::String(s) => collect_secret_refs_from_str(s, out),
        Value::Array(items) => {
            for item in items {
                collect_secret_refs_from_value(item, out);
            }
        }
        Value::Object(map) => {
            for v in map.values() {
                collect_secret_refs_from_value(v, out);
            }
        }
        _ => {}
    }
}

fn collect_secret_refs_from_str(input: &str, out: &mut BTreeSet<String>) {
    let mut rest = input;
    while let Some(start) = rest.find("${secret:") {
        let after_prefix = &rest[start + 9..];
        let Some(end) = after_prefix.find('}') else {
            break;
        };
        let expr = &after_prefix[..end];
        let raw_key = match expr.split_once(":-") {
            Some((k, _)) => k.trim(),
            None => expr.trim(),
        };
        if !raw_key.is_empty() {
            out.insert(raw_key.to_string());
        }
        rest = &after_prefix[end + 1..];
    }
}

fn resolve_home_dir() -> String {
    std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_default()
}

/// Parses `.env`-style files listed in `workspace.envFiles` (relative to `root`).
/// Missing files are ignored so optional `.env.local` entries never fail workspace load.
fn load_env_files(root: &Path, env_files: &[String]) -> HashMap<String, String> {
    let mut vars = HashMap::new();
    for rel in env_files {
        let path = if Path::new(rel).is_absolute() {
            PathBuf::from(rel)
        } else {
            root.join(rel)
        };
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        for line in raw.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') {
                continue;
            }
            let stripped = trimmed.strip_prefix("export ").unwrap_or(trimmed);
            let Some((k, v)) = stripped.split_once('=') else {
                continue;
            };
            let key = k.trim();
            if key.is_empty() {
                continue;
            }
            let mut val = v.trim().to_string();
            if (val.starts_with('"') && val.ends_with('"') && val.len() >= 2)
                || (val.starts_with('\'') && val.ends_with('\'') && val.len() >= 2)
            {
                val = val[1..val.len() - 1].to_string();
            }
            vars.insert(key.to_string(), val);
        }
    }
    vars
}

/// Resolves `$platform` overrides and `${workspaceRoot}`, `${home}`, `${platform}`,
/// `${env:VAR}` / `${env:VAR:-default}`, and `${secret:KEY}` / `${secret:KEY:-default}`
/// expressions recursively in a JSON value.
fn resolve_config_value(
    value: Value,
    ctx: &InterpolationContext,
    plugin_scope: Option<&str>,
) -> Value {
    match value {
        Value::String(s) => Value::String(interpolate_string(&s, ctx, plugin_scope)),
        Value::Array(items) => Value::Array(
            items
                .into_iter()
                .map(|item| resolve_config_value(item, ctx, plugin_scope))
                .collect(),
        ),
        Value::Object(mut map) => {
            let platform_override = map.remove("$platform").and_then(|plat_val| {
                let plat_obj = plat_val.as_object()?;
                let aliases: &[&str] = match ctx.platform.as_str() {
                    "macos" => &["macos", "darwin"],
                    "windows" => &["windows", "win32"],
                    "linux" => &["linux"],
                    other => &[other],
                };
                for key in aliases {
                    if let Some(found) = plat_obj.get(*key) {
                        return Some(found.clone());
                    }
                }
                None
            });

            let base = Value::Object(map);
            let merged = match platform_override {
                Some(overlay) => deep_merge_json(base, overlay),
                None => base,
            };

            match merged {
                Value::Object(m) => Value::Object(
                    m.into_iter()
                        .map(|(k, v)| (k, resolve_config_value(v, ctx, plugin_scope)))
                        .collect(),
                ),
                other => resolve_config_value(other, ctx, plugin_scope),
            }
        }
        other => other,
    }
}

fn interpolate_string(
    input: &str,
    ctx: &InterpolationContext,
    plugin_scope: Option<&str>,
) -> String {
    if !input.contains("${") {
        return input.to_string();
    }
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find("${") {
        out.push_str(&rest[..start]);
        let after_open = &rest[start + 2..];
        let Some(end) = after_open.find('}') else {
            out.push_str(&rest[start..]);
            return out;
        };
        let expr = &after_open[..end];
        let replacement = match expr {
            "workspaceRoot" => Some(ctx.workspace_root.clone()),
            "home" => Some(ctx.home.clone()),
            "platform" => Some(ctx.platform.clone()),
            _ if expr.starts_with("env:") => {
                let env_expr = &expr[4..];
                let (var_name, default_val) = match env_expr.split_once(":-") {
                    Some((name, def)) => (name.trim(), Some(def)),
                    None => (env_expr.trim(), None),
                };
                let resolved = ctx
                    .env_files
                    .get(var_name)
                    .cloned()
                    .or_else(|| std::env::var(var_name).ok())
                    .filter(|v| !v.is_empty());
                match (resolved, default_val) {
                    (Some(v), _) => Some(v),
                    (None, Some(def)) => Some(def.to_string()),
                    (None, None) => Some(String::new()),
                }
            }
            _ if expr.starts_with("secret:") => {
                let secret_expr = &expr[7..];
                let (raw_key, default_val) = match secret_expr.split_once(":-") {
                    Some((k, def)) => (k.trim(), Some(def)),
                    None => (secret_expr.trim(), None),
                };
                let resolved = if let Some((scope, key)) = raw_key.split_once('/') {
                    let scope = scope.trim();
                    let key = key.trim();
                    if scope.is_empty() || key.is_empty() {
                        None
                    } else {
                        ctx.lookup_secret(scope, key)
                    }
                } else if raw_key.is_empty() {
                    None
                } else {
                    ctx.lookup_secret(WORKSPACE_SECRET_SCOPE, raw_key)
                        .or_else(|| plugin_scope.and_then(|pid| ctx.lookup_secret(pid, raw_key)))
                };
                match (resolved, default_val) {
                    (Some(v), _) => Some(v),
                    (None, Some(def)) => Some(def.to_string()),
                    (None, None) => Some(String::new()),
                }
            }
            _ => None,
        };
        match replacement {
            Some(val) => out.push_str(&val),
            None => {
                out.push_str("${");
                out.push_str(expr);
                out.push('}');
            }
        }
        rest = &after_open[end + 1..];
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn deep_merge_preserves_siblings_and_merges_keyed_arrays() {
        let base = json!({
            "groups": [
                {
                    "name": "Apps",
                    "items": [
                        { "id": "web", "command": "bun", "args": ["run", "dev"], "port": 5173 },
                        { "id": "api", "command": "cargo", "args": ["run"], "port": 8080 }
                    ]
                }
            ]
        });
        let overlay = json!({
            "groups": [
                {
                    "name": "Apps",
                    "items": [
                        { "id": "web", "port": 3000, "env": { "DEBUG": "1" } },
                        { "id": "worker", "command": "bun", "args": ["run", "worker"] }
                    ]
                }
            ]
        });

        let merged = deep_merge_json(base, overlay);
        let items = merged["groups"][0]["items"].as_array().unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0]["id"], "web");
        assert_eq!(items[0]["command"], "bun");
        assert_eq!(items[0]["port"], 3000);
        assert_eq!(items[0]["env"]["DEBUG"], "1");
        assert_eq!(items[1]["id"], "api");
        assert_eq!(items[1]["port"], 8080);
        assert_eq!(items[2]["id"], "worker");
    }

    #[test]
    fn deep_merge_null_removes_key() {
        let base = json!({ "port": 5173, "command": "bun" });
        let overlay = json!({ "port": null });
        let merged = deep_merge_json(base, overlay);
        assert!(merged.get("port").is_none());
        assert_eq!(merged["command"], "bun");
    }

    #[test]
    fn merge_workspace_config_unions_plugins_and_env_files() {
        let mut base = WorkspaceConfig {
            workspace: WorkspaceMeta {
                name: "team".into(),
                env_files: vec![".env".into()],
            },
            enabled_plugins: vec!["services".into()],
            disabled_plugins: vec!["docker".into()],
            plugin_sources: vec![PluginSourceSpec {
                id: "team-links".into(),
                source: "./tools/team-links".into(),
            }],
            plugin_registries: vec![PluginRegistrySpec {
                name: Some("Team".into()),
                url: "https://internal.example/plugins.json".into(),
            }],
            plugins: HashMap::from([("services".into(), json!({ "groups": [] }))]),
        };
        let local = LocalOverrideConfig {
            workspace: Some(WorkspaceMeta {
                name: String::new(),
                env_files: vec![".env.local".into()],
            }),
            enabled_plugins: vec!["docker".into(), "ports".into()],
            disabled_plugins: vec!["git".into()],
            plugin_sources: vec![PluginSourceSpec {
                id: "my-tool".into(),
                source: "github:me/att-my-tool@v1.0.0".into(),
            }],
            plugin_registries: vec![PluginRegistrySpec {
                name: Some("Personal".into()),
                url: "https://me.example/plugins.json".into(),
            }],
            plugins: HashMap::from([("ports".into(), json!({ "pollMs": 2000 }))]),
        };

        merge_workspace_config(&mut base, local);
        assert_eq!(base.workspace.name, "team");
        assert_eq!(base.workspace.env_files, vec![".env", ".env.local"]);
        assert_eq!(base.enabled_plugins, vec!["services", "docker", "ports"]);
        assert_eq!(base.disabled_plugins, vec!["git"]);
        assert_eq!(base.plugin_sources.len(), 2);
        assert_eq!(base.plugin_registries.len(), 2);
        assert!(base.plugins.contains_key("services"));
        assert_eq!(base.plugins["ports"]["pollMs"], 2000);
    }

    #[test]
    fn set_plugin_enabled_writes_local_override_and_preserves_base_yaml() {
        let dir = std::env::temp_dir().join(format!(
            "att-config-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        let base_path = dir.join("all-the-things.yaml");
        let original = "# Keep this comment!\nworkspace:\n  name: demo\ndisabledPlugins:\n  - docker\n";
        fs::write(&base_path, original).unwrap();

        let store = ConfigStore::new();
        store.load_file(&base_path, "demo").unwrap();

        // Disable git locally and re-enable docker locally
        let disabled = store.set_plugin_enabled("git", false).unwrap();
        assert!(disabled.contains(&"git".to_string()));
        let disabled = store.set_plugin_enabled("docker", true).unwrap();
        assert!(!disabled.contains(&"docker".to_string()));

        // Base YAML is untouched byte-for-byte
        assert_eq!(fs::read_to_string(&base_path).unwrap(), original);

        // Reloading picks up the local overrides cleanly
        let (_, reloaded) = store.load_file(&base_path, "demo").unwrap();
        assert!(reloaded.disabled_plugins.contains(&"git".to_string()));
        assert!(!reloaded.disabled_plugins.contains(&"docker".to_string()));
        assert!(reloaded.enabled_plugins.contains(&"docker".to_string()));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn local_override_path_matches_extension() {
        assert_eq!(
            local_override_path_for(Path::new("/repo/all-the-things.yaml")),
            PathBuf::from("/repo/all-the-things.local.yaml")
        );
        assert_eq!(
            local_override_path_for(Path::new("/repo/all-the-things.yml")),
            PathBuf::from("/repo/all-the-things.local.yml")
        );
    }

    #[test]
    fn interpolates_variables_and_resolves_platform_overrides() {
        let secrets = HashMap::from([
            (("workspace".into(), "API_KEY".into()), "sk-shared-123".into()),
            (("services".into(), "DB_PASS".into()), "svc-secret".into()),
            (("scripts".into(), "DEPLOY_TOKEN".into()), "tok-999".into()),
        ]);
        let ctx = InterpolationContext {
            workspace_root: "/repo/demo".into(),
            home: "/Users/dev".into(),
            platform: "windows".into(),
            env_files: HashMap::from([("API_PORT".into(), "9090".into())]),
            secret_lookup: Box::new(move |scope, key| {
                secrets.get(&(scope.to_string(), key.to_string())).cloned()
            }),
            secret_cache: RefCell::new(HashMap::new()),
        };

        let raw = json!({
            "cwd": "${workspaceRoot}/apps/api",
            "cache": "${home}/.cache/${platform}",
            "port": "${env:API_PORT:-8080}",
            "fallback": "${env:MISSING_ATT_VAR_XYZ:-default-val}",
            "apiKey": "${secret:API_KEY}",
            "pluginSecret": "${secret:DB_PASS}",
            "explicitScope": "${secret:scripts/DEPLOY_TOKEN}",
            "missingSecretFallback": "${secret:UNSET_SECRET:-local-dev}",
            "missingSecretEmpty": "${secret:UNSET_SECRET}",
            "unknown": "${keepMe}",
            "command": "./dev.sh",
            "$platform": {
                "windows": {
                    "command": "dev.cmd",
                    "args": ["--win"]
                },
                "macos": {
                    "command": "./dev-mac.sh"
                }
            }
        });

        let resolved = resolve_config_value(raw, &ctx, Some("services"));
        assert_eq!(resolved["cwd"], "/repo/demo/apps/api");
        assert_eq!(resolved["cache"], "/Users/dev/.cache/windows");
        assert_eq!(resolved["port"], "9090");
        assert_eq!(resolved["fallback"], "default-val");
        assert_eq!(resolved["apiKey"], "sk-shared-123");
        assert_eq!(resolved["pluginSecret"], "svc-secret");
        assert_eq!(resolved["explicitScope"], "tok-999");
        assert_eq!(resolved["missingSecretFallback"], "local-dev");
        assert_eq!(resolved["missingSecretEmpty"], "");
        assert_eq!(resolved["unknown"], "${keepMe}");
        assert_eq!(resolved["command"], "dev.cmd");
        assert_eq!(resolved["args"][0], "--win");
        assert!(resolved.get("$platform").is_none());
    }

    #[test]
    fn collects_secret_references_from_workspace_config() {
        let cfg = WorkspaceConfig {
            workspace: WorkspaceMeta::default(),
            enabled_plugins: Vec::new(),
            disabled_plugins: Vec::new(),
            plugin_sources: vec![PluginSourceSpec {
                id: "ext".into(),
                source: "https://${secret:GH_TOKEN}@example.com/plugin.zip".into(),
            }],
            plugin_registries: Vec::new(),
            plugins: HashMap::from([
                (
                    "services".into(),
                    json!({
                        "groups": [{
                            "name": "API",
                            "items": [{
                                "id": "api",
                                "env": {
                                    "OPENAI_API_KEY": "${secret:OPENAI_API_KEY}",
                                    "DB_URL": "postgres://user:${secret:DB_PASS:-dev}@localhost/app"
                                }
                            }]
                        }]
                    }),
                ),
                (
                    "scripts".into(),
                    json!({
                        "custom": [{
                            "id": "deploy",
                            "env": {
                                "OPENAI_API_KEY": "${secret:OPENAI_API_KEY}",
                                "TOKEN": "${secret:scripts/DEPLOY_TOKEN}"
                            }
                        }]
                    }),
                ),
            ]),
        };

        assert_eq!(
            collect_workspace_secret_refs(&cfg),
            vec![
                "DB_PASS".to_string(),
                "GH_TOKEN".to_string(),
                "OPENAI_API_KEY".to_string(),
                "scripts/DEPLOY_TOKEN".to_string(),
            ]
        );
    }

    #[test]
    fn init_and_load_reports_first_run_only_once_and_batch_disables_plugins() {
        let dir = std::env::temp_dir().join(format!(
            "att-first-run-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let app_dir = dir.join("app-config");
        let launch_dir = dir.join("launch");
        fs::create_dir_all(&app_dir).unwrap();
        fs::create_dir_all(&launch_dir).unwrap();

        let store = ConfigStore::new();
        let (_, _, _, first_run) = store
            .init_and_load(&launch_dir.to_string_lossy(), Some(&app_dir))
            .unwrap();
        assert!(first_run);

        let disabled = store
            .set_plugins_enabled(
                &["terminals".to_string()],
                &[
                    "services".to_string(),
                    "docker".to_string(),
                    "git".to_string(),
                ],
            )
            .unwrap();
        assert!(!disabled.contains(&"terminals".to_string()));
        assert!(disabled.contains(&"services".to_string()));
        assert!(disabled.contains(&"docker".to_string()));
        assert!(disabled.contains(&"git".to_string()));

        // Second launch against the same app_config_dir is no longer a first run
        // and preserves the batch-disabled plugins.
        let store2 = ConfigStore::new();
        let (_, cfg2, _, second_run) = store2
            .init_and_load(&launch_dir.to_string_lossy(), Some(&app_dir))
            .unwrap();
        assert!(!second_run);
        assert!(cfg2.disabled_plugins.contains(&"services".to_string()));
        assert!(cfg2.disabled_plugins.contains(&"docker".to_string()));
        assert!(cfg2.disabled_plugins.contains(&"git".to_string()));
        assert!(!cfg2.disabled_plugins.contains(&"terminals".to_string()));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn loads_dotenv_files_for_interpolation() {
        let dir = std::env::temp_dir().join(format!(
            "att-env-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&dir).unwrap();
        fs::write(
            dir.join(".env"),
            "# comment\nPORT=4000\nexport HOST=\"127.0.0.1\"\n",
        )
        .unwrap();
        fs::write(dir.join(".env.local"), "PORT='5050'\n").unwrap();

        let vars = load_env_files(&dir, &[".env".into(), ".env.local".into(), ".env.missing".into()]);
        assert_eq!(vars.get("PORT").map(String::as_str), Some("5050"));
        assert_eq!(vars.get("HOST").map(String::as_str), Some("127.0.0.1"));

        let _ = fs::remove_dir_all(&dir);
    }
}
