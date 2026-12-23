use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::oneshot;
use uuid::Uuid;

use crate::platform::{self, ProcessGroupHandle};

#[derive(Debug, Clone, Deserialize)]
pub struct SidecarStartRequest {
    pub plugin_id: String,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize)]
struct SidecarNotificationPayload {
    id: String,
    method: String,
    params: Value,
}

#[derive(Debug, Clone, Serialize)]
struct SidecarExitPayload {
    id: String,
    code: Option<i32>,
}

type PendingMap = Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>;

struct ManagedSidecar {
    stdin: Option<ChildStdin>,
    group: Option<ProcessGroupHandle>,
    child: Arc<Mutex<Child>>,
    pending: PendingMap,
    next_id: AtomicU64,
}

/// Manages newline-delimited JSON-RPC 2.0 sidecar processes over stdio.
pub struct SidecarManager {
    sidecars: Arc<Mutex<HashMap<String, ManagedSidecar>>>,
}

impl SidecarManager {
    pub fn new() -> Self {
        Self {
            sidecars: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn start(&self, app: AppHandle, req: SidecarStartRequest) -> Result<String, String> {
        let id = Uuid::new_v4().to_string();
        let effective_path = req
            .env
            .get("PATH")
            .map(String::as_str)
            .or(platform::cached_shell_path());
        let resolved_program = platform::resolve_executable(&req.command, effective_path);

        let mut cmd = Command::new(&resolved_program);
        cmd.args(&req.args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());

        if let Some(cwd) = &req.cwd {
            if !std::path::Path::new(cwd).is_dir() {
                return Err(format!(
                    "failed to start sidecar '{}': working directory '{}' does not exist",
                    req.command, cwd
                ));
            }
            cmd.current_dir(cwd);
        }
        if let Some(path) = effective_path {
            cmd.env("PATH", path);
        }
        for (k, v) in &req.env {
            cmd.env(k, v);
        }
        platform::configure_command(&mut cmd);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("failed to start sidecar '{}': {}", req.command, e))?;

        let group = ProcessGroupHandle::assign_pid(child.id());
        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let pending: PendingMap = Arc::new(Mutex::new(HashMap::new()));
        let child_arc = Arc::new(Mutex::new(child));

        self.sidecars.lock().unwrap().insert(
            id.clone(),
            ManagedSidecar {
                stdin,
                group,
                child: child_arc.clone(),
                pending: pending.clone(),
                next_id: AtomicU64::new(1),
            },
        );

        if let Some(out) = stdout {
            let app_out = app.clone();
            let id_out = id.clone();
            let pending_out = pending.clone();
            std::thread::spawn(move || {
                let reader = BufReader::new(out);
                for line in reader.lines() {
                    let Ok(line) = line else { break };
                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let Ok(msg) = serde_json::from_str::<Value>(trimmed) else {
                        continue;
                    };

                    if let Some(resp_id) = msg.get("id").and_then(Value::as_u64) {
                        if let Some(tx) = pending_out.lock().unwrap().remove(&resp_id) {
                            if let Some(err) = msg.get("error") {
                                let message = err
                                    .get("message")
                                    .and_then(Value::as_str)
                                    .unwrap_or("JSON-RPC error")
                                    .to_string();
                                let _ = tx.send(Err(message));
                            } else {
                                let result = msg.get("result").cloned().unwrap_or(Value::Null);
                                let _ = tx.send(Ok(result));
                            }
                        }
                    } else if let Some(method) = msg.get("method").and_then(Value::as_str) {
                        let params = msg.get("params").cloned().unwrap_or(Value::Null);
                        let _ = app_out.emit(
                            "sidecar:notification",
                            SidecarNotificationPayload {
                                id: id_out.clone(),
                                method: method.to_string(),
                                params,
                            },
                        );
                    }
                }
            });
        }

        let sidecars = self.sidecars.clone();
        let exit_id = id.clone();
        std::thread::spawn(move || {
            let code = loop {
                let status = {
                    let mut guard = child_arc.lock().unwrap();
                    guard.try_wait()
                };
                match status {
                    Ok(Some(s)) => break s.code(),
                    Ok(None) => std::thread::sleep(Duration::from_millis(100)),
                    Err(_) => break None,
                }
            };
            if let Some(entry) = sidecars.lock().unwrap().remove(&exit_id) {
                for (_, tx) in entry.pending.lock().unwrap().drain() {
                    let _ = tx.send(Err("sidecar exited".to_string()));
                }
            }
            let _ = app.emit(
                "sidecar:exit",
                SidecarExitPayload {
                    id: exit_id,
                    code,
                },
            );
        });

        Ok(id)
    }

    pub async fn request(
        &self,
        id: &str,
        method: String,
        params: Option<Value>,
        timeout_ms: Option<u64>,
    ) -> Result<Value, String> {
        let (req_id, rx, pending_ref) = {
            let mut map = self.sidecars.lock().unwrap();
            let entry = map
                .get_mut(id)
                .ok_or_else(|| format!("sidecar '{}' not found", id))?;
            let req_id = entry.next_id.fetch_add(1, Ordering::Relaxed);
            let payload = json!({
                "jsonrpc": "2.0",
                "id": req_id,
                "method": method,
                "params": params.unwrap_or(Value::Null),
            });
            let line = format!("{}\n", payload);
            let stdin = entry
                .stdin
                .as_mut()
                .ok_or_else(|| format!("sidecar '{}' stdin is closed", id))?;
            stdin
                .write_all(line.as_bytes())
                .and_then(|_| stdin.flush())
                .map_err(|e| format!("failed to write sidecar request: {}", e))?;

            let (tx, rx) = oneshot::channel();
            entry.pending.lock().unwrap().insert(req_id, tx);
            (req_id, rx, entry.pending.clone())
        };

        let timeout = Duration::from_millis(timeout_ms.unwrap_or(15_000));
        match tokio::time::timeout(timeout, rx).await {
            Ok(Ok(res)) => res,
            Ok(Err(_)) => Err("sidecar response channel closed".to_string()),
            Err(_) => {
                pending_ref.lock().unwrap().remove(&req_id);
                Err(format!("sidecar request '{}' timed out", method))
            }
        }
    }

    pub fn notify(&self, id: &str, method: String, params: Option<Value>) -> Result<(), String> {
        let mut map = self.sidecars.lock().unwrap();
        let entry = map
            .get_mut(id)
            .ok_or_else(|| format!("sidecar '{}' not found", id))?;
        let payload = json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params.unwrap_or(Value::Null),
        });
        let line = format!("{}\n", payload);
        let stdin = entry
            .stdin
            .as_mut()
            .ok_or_else(|| format!("sidecar '{}' stdin is closed", id))?;
        stdin
            .write_all(line.as_bytes())
            .and_then(|_| stdin.flush())
            .map_err(|e| format!("failed to write sidecar notification: {}", e))
    }

    pub fn stop(&self, id: &str) -> Result<(), String> {
        let mut map = self.sidecars.lock().unwrap();
        if let Some(mut entry) = map.remove(id) {
            entry.stdin = None;
            for (_, tx) in entry.pending.lock().unwrap().drain() {
                let _ = tx.send(Err("sidecar stopped".to_string()));
            }
            if let Some(group) = entry.group.take() {
                group.terminate();
            } else if let Ok(mut child) = entry.child.lock() {
                let _ = child.kill();
            }
        }
        Ok(())
    }

    pub fn kill_all(&self) {
        let ids: Vec<String> = self.sidecars.lock().unwrap().keys().cloned().collect();
        for id in ids {
            let _ = self.stop(&id);
        }
    }
}
