use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::AppState;

static WATCH_GENERATION: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Serialize)]
pub struct DiscoveredPlugin {
    pub id: String,
    pub manifest: Value,
    #[serde(rename = "entryPath")]
    pub entry_path: String,
    #[serde(rename = "dirPath")]
    pub dir_path: String,
    /// Origin scope: "user" (~/.all-the-things/plugins) or "workspace" (.all-the-things/plugins).
    pub scope: &'static str,
}

fn user_plugins_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join("plugins"))
}

fn scan_plugin_dir(
    path: &Path,
    scope: &'static str,
    id_override: Option<&str>,
    found: &mut HashMap<String, DiscoveredPlugin>,
) {
    if !path.is_dir() {
        return;
    }
    let manifest_path = path.join("manifest.json");
    if !manifest_path.is_file() {
        return;
    }
    let Ok(raw) = fs::read_to_string(&manifest_path) else {
        return;
    };
    let Ok(manifest) = serde_json::from_str::<Value>(&raw) else {
        return;
    };
    let Some(id) = id_override
        .map(String::from)
        .or_else(|| manifest.get("id").and_then(Value::as_str).map(String::from))
    else {
        return;
    };

    let entry_file = manifest
        .get("entry")
        .and_then(Value::as_str)
        .unwrap_or("index.js");
    let entry_path = path.join(entry_file);
    if !entry_path.is_file() {
        return;
    }

    found.insert(
        id.clone(),
        DiscoveredPlugin {
            id,
            manifest,
            entry_path: entry_path.to_string_lossy().to_string(),
            dir_path: path.to_string_lossy().to_string(),
            scope,
        },
    );
}

fn scan_dir(dir: &Path, scope: &'static str, found: &mut HashMap<String, DiscoveredPlugin>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    for entry in entries.flatten() {
        scan_plugin_dir(&entry.path(), scope, None, found);
    }
}

/// Discovers external plugins from the user directory, the active workspace's
/// `.all-the-things/plugins` folder, and any local path `pluginSources` in `all-the-things.yaml`.
/// Workspace plugins override user plugins sharing the same `id`.
#[tauri::command]
pub fn plugins_discover(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_path: String,
) -> Vec<DiscoveredPlugin> {
    let mut found: HashMap<String, DiscoveredPlugin> = HashMap::new();

    if let Some(user_dir) = user_plugins_dir(&app) {
        scan_dir(&user_dir, "user", &mut found);
    }
    let workspace_root = PathBuf::from(&workspace_path);
    let workspace_dir = workspace_root.join(".all-the-things").join("plugins");
    scan_dir(&workspace_dir, "workspace", &mut found);

    // Also load any local-path declarative `pluginSources` from all-the-things.yaml.
    for spec in state.config.plugin_sources() {
        let src = spec.source.trim();
        if src.is_empty()
            || src.starts_with("github:")
            || src.starts_with("http://")
            || src.starts_with("https://")
        {
            continue;
        }
        let candidate = if Path::new(src).is_absolute() {
            PathBuf::from(src)
        } else {
            workspace_root.join(src)
        };
        let id_hint = if spec.id.trim().is_empty() {
            None
        } else {
            Some(spec.id.trim())
        };
        scan_plugin_dir(&candidate, "workspace", id_hint, &mut found);
    }

    let mut list: Vec<DiscoveredPlugin> = found.into_values().collect();
    list.sort_by(|a, b| a.id.cmp(&b.id));
    list
}

/// Reads an external plugin's entry module source for dynamic loading.
#[tauri::command]
pub fn plugins_read_entry(entry_path: String) -> Result<String, String> {
    fs::read_to_string(&entry_path)
        .map_err(|e| format!("failed to read plugin entry '{}': {}", entry_path, e))
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreatePluginRequest {
    #[serde(rename = "workspacePath")]
    pub workspace_path: String,
    pub scope: String,
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub capabilities: Vec<String>,
    #[serde(default, rename = "includeSidecar")]
    pub include_sidecar: bool,
}

fn is_valid_plugin_id(id: &str) -> bool {
    let mut chars = id.chars();
    match chars.next() {
        Some(c) if c.is_ascii_lowercase() => {}
        _ => return false,
    }
    chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Scaffolds a new external plugin folder with `manifest.json`, `index.js`, and optional sidecar.
#[tauri::command]
pub fn plugins_create(app: AppHandle, req: CreatePluginRequest) -> Result<DiscoveredPlugin, String> {
    let id = req.id.trim();
    if !is_valid_plugin_id(id) {
        return Err(
            "Plugin ID must be kebab-case (lowercase letters, numbers, and hyphens).".to_string(),
        );
    }

    let (base_dir, scope): (PathBuf, &'static str) = match req.scope.as_str() {
        "user" => (
            user_plugins_dir(&app)
                .ok_or_else(|| "could not resolve OS app data directory".to_string())?,
            "user",
        ),
        _ => (
            PathBuf::from(&req.workspace_path)
                .join(".all-the-things")
                .join("plugins"),
            "workspace",
        ),
    };

    let plugin_dir = base_dir.join(id);
    if plugin_dir.exists() {
        return Err(format!("Plugin '{}' already exists at '{}'.", id, plugin_dir.display()));
    }
    fs::create_dir_all(&plugin_dir)
        .map_err(|e| format!("failed to create '{}': {}", plugin_dir.display(), e))?;

    let mut capabilities = req.capabilities;
    if !capabilities.iter().any(|c| c == "ui") {
        capabilities.push("ui".to_string());
    }
    if req.include_sidecar && !capabilities.iter().any(|c| c == "sidecar") {
        capabilities.push("sidecar".to_string());
    }

    let name = if req.name.trim().is_empty() {
        id.to_string()
    } else {
        req.name.trim().to_string()
    };

    let mut manifest = json!({
        "id": id,
        "name": name,
        "version": "0.1.0",
        "description": req.description.trim(),
        "icon": "puzzle",
        "capabilities": capabilities,
        "contributes": {
            "homeCard": true,
            "sidebar": { "label": name },
            "commands": [{ "id": "hello", "title": format!("{}: Say Hello", name) }]
        }
    });

    if req.include_sidecar {
        manifest["sidecar"] = json!({
            "command": "node",
            "args": ["sidecar.mjs"]
        });
    }

    let manifest_path = plugin_dir.join("manifest.json");
    let manifest_text = serde_json::to_string_pretty(&manifest)
        .map_err(|e| format!("failed to serialize manifest: {}", e))?;
    fs::write(&manifest_path, format!("{}\n", manifest_text))
        .map_err(|e| format!("failed to write '{}': {}", manifest_path.display(), e))?;

    let entry_path = plugin_dir.join("index.js");
    let entry_source = if req.include_sidecar {
        format!(
            r#"export default {{
  async activate(host) {{
    let sidecar = null;
    try {{
      sidecar = await host.sidecar.start({{
        command: "node",
        args: ["sidecar.mjs"],
        cwd: {cwd},
      }});
      const pong = await sidecar.request("ping");
      host.ui.setHomeCard({{
        badge: {{ label: "Sidecar: " + String(pong), tone: "ok" }},
        summary: {summary},
        actions: [
          {{
            id: "ping",
            label: "Ping",
            onClick: async () => {{
              const result = await sidecar.request("ping");
              host.ui.notify({{ level: "info", title: "{name} sidecar", body: String(result) }});
            }},
          }},
        ],
      }});
    }} catch (err) {{
      host.ui.setHomeCard({{
        badge: {{ label: "Error", tone: "error" }},
        summary: err instanceof Error ? err.message : String(err),
      }});
    }}

    host.ui.registerCommand("hello", () => {{
      host.ui.notify({{ level: "info", title: "Hello from {name}" }});
    }});
  }},
}};
"#,
            cwd = serde_json::to_string(&plugin_dir.to_string_lossy().to_string()).unwrap(),
            summary = serde_json::to_string(if req.description.trim().is_empty() {
                "Scaffolded plugin with JSON-RPC stdio sidecar."
            } else {
                req.description.trim()
            })
            .unwrap(),
            name = name,
        )
    } else {
        format!(
            r#"export default {{
  activate(host) {{
    host.ui.setHomeCard({{
      badge: {{ label: "Ready", tone: "ok" }},
      summary: {summary},
      actions: [
        {{
          id: "hello",
          label: "Say Hello",
          onClick: () => host.ui.notify({{ level: "info", title: "Hello from {name}" }}),
        }},
      ],
    }});

    host.ui.setView({{
      title: "{name}",
      subtitle: {summary},
      badge: {{ label: "Hot Reload", tone: "ok" }},
      actions: [
        {{
          id: "hello",
          label: "Say Hello",
          onClick: () => host.ui.notify({{ level: "info", title: "Hello from {name}" }}),
        }},
      ],
      sections: [
        {{
          type: "kv",
          title: "Workspace",
          items: [
            {{ label: "Name", value: host.workspace.name }},
            {{ label: "Path", value: host.workspace.path, mono: true }},
            {{ label: "Platform", value: host.workspace.platform, mono: true }},
          ],
        }},
        {{
          type: "text",
          title: "Editing",
          content: "Edit index.js or manifest.json in this plugin folder and save to hot-reload automatically.",
        }},
      ],
    }});

    host.ui.registerCommand("hello", () => {{
      host.ui.notify({{ level: "info", title: "Hello from {name}" }});
    }});
  }},
}};
"#,
            summary = serde_json::to_string(if req.description.trim().is_empty() {
                "Edit index.js in this plugin folder to customize behavior."
            } else {
                req.description.trim()
            })
            .unwrap(),
            name = name,
        )
    };

    fs::write(&entry_path, entry_source)
        .map_err(|e| format!("failed to write '{}': {}", entry_path.display(), e))?;

    if req.include_sidecar {
        let sidecar_path = plugin_dir.join("sidecar.mjs");
        let sidecar_source = r#"import readline from "node:readline";

const rl = readline.createInterface({ input: process.stdin });

rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }

  if (msg.method === "ping") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: "pong" }) + "\n");
    return;
  }

  if (msg.id !== undefined) {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32601, message: `Unknown method: ${msg.method}` },
      }) + "\n",
    );
  }
});
"#;
        fs::write(&sidecar_path, sidecar_source)
            .map_err(|e| format!("failed to write '{}': {}", sidecar_path.display(), e))?;
    }

    Ok(DiscoveredPlugin {
        id: id.to_string(),
        manifest,
        entry_path: entry_path.to_string_lossy().to_string(),
        dir_path: plugin_dir.to_string_lossy().to_string(),
        scope,
    })
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).ok().and_then(|m| m.modified().ok())
}

fn collect_discovered(
    app: &AppHandle,
    state: &AppState,
    workspace_path: &str,
) -> HashMap<String, DiscoveredPlugin> {
    let mut found: HashMap<String, DiscoveredPlugin> = HashMap::new();
    if let Some(user_dir) = user_plugins_dir(app) {
        scan_dir(&user_dir, "user", &mut found);
    }
    let workspace_root = PathBuf::from(workspace_path);
    let workspace_dir = workspace_root.join(".all-the-things").join("plugins");
    scan_dir(&workspace_dir, "workspace", &mut found);

    for spec in state.config.plugin_sources() {
        let src = spec.source.trim();
        if src.is_empty()
            || src.starts_with("github:")
            || src.starts_with("http://")
            || src.starts_with("https://")
        {
            continue;
        }
        let candidate = if Path::new(src).is_absolute() {
            PathBuf::from(src)
        } else {
            workspace_root.join(src)
        };
        let id_hint = if spec.id.trim().is_empty() {
            None
        } else {
            Some(spec.id.trim())
        };
        scan_plugin_dir(&candidate, "workspace", id_hint, &mut found);
    }
    found
}

/// Polls discovered external plugins for `manifest.json` or entry file edits and emits
/// `plugins:external-changed` so the frontend can hot-reload them without restarting.
#[tauri::command]
pub fn plugins_start_watch(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_path: String,
) {
    let gen = WATCH_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    let app_state = state.inner().clone();

    tauri::async_runtime::spawn(async move {
        let mut last_mtimes: HashMap<String, (Option<SystemTime>, Option<SystemTime>)> =
            HashMap::new();

        // Seed initial timestamps so we only emit on subsequent saves.
        for (id, plugin) in collect_discovered(&app, &app_state, &workspace_path) {
            let manifest_mtime = file_mtime(&PathBuf::from(&plugin.dir_path).join("manifest.json"));
            let entry_mtime = file_mtime(Path::new(&plugin.entry_path));
            last_mtimes.insert(id, (manifest_mtime, entry_mtime));
        }

        loop {
            tokio::time::sleep(Duration::from_millis(1000)).await;
            if WATCH_GENERATION.load(Ordering::SeqCst) != gen {
                break;
            }

            let current = collect_discovered(&app, &app_state, &workspace_path);
            for (id, plugin) in current {
                let manifest_mtime =
                    file_mtime(&PathBuf::from(&plugin.dir_path).join("manifest.json"));
                let entry_mtime = file_mtime(Path::new(&plugin.entry_path));
                let pair = (manifest_mtime, entry_mtime);
                let changed = match last_mtimes.get(&id) {
                    Some(prev) => *prev != pair,
                    None => true,
                };
                if changed {
                    last_mtimes.insert(id, pair);
                    let _ = app.emit("plugins:external-changed", &plugin);
                }
            }
        }
    });
}
