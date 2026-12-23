use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

use crate::platform::{self, ProcessGroupHandle};

const BATCH_WINDOW: Duration = Duration::from_millis(20);

#[derive(Debug, Clone, Deserialize)]
pub struct SpawnRequest {
    pub plugin_id: String,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProcessInfo {
    pub id: String,
    #[serde(rename = "pluginId")]
    pub plugin_id: String,
    pub command: String,
    pub args: Vec<String>,
    pub cwd: Option<String>,
    pub label: Option<String>,
    pub pid: Option<u32>,
    pub running: bool,
}

#[derive(Debug, Clone, Serialize)]
struct ProcessOutputPayload {
    id: String,
    stream: &'static str,
    chunk: String,
}

#[derive(Debug, Clone, Serialize)]
struct ProcessExitPayload {
    id: String,
    code: Option<i32>,
}

struct ManagedProcess {
    info: ProcessInfo,
    stdin: Option<ChildStdin>,
    group: Option<ProcessGroupHandle>,
    child: Arc<Mutex<Child>>,
}

pub struct ProcessManager {
    processes: Arc<Mutex<HashMap<String, ManagedProcess>>>,
}

impl ProcessManager {
    pub fn new() -> Self {
        Self {
            processes: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn spawn(&self, app: AppHandle, req: SpawnRequest) -> Result<String, String> {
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
            .stderr(Stdio::piped());

        if let Some(cwd) = &req.cwd {
            if !std::path::Path::new(cwd).is_dir() {
                return Err(format!(
                    "failed to spawn '{}': working directory '{}' does not exist",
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
            .map_err(|e| format!("failed to spawn '{}': {}", req.command, e))?;

        let pid = child.id();
        let group = ProcessGroupHandle::assign_pid(pid);
        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let info = ProcessInfo {
            id: id.clone(),
            plugin_id: req.plugin_id,
            command: req.command,
            args: req.args,
            cwd: req.cwd,
            label: req.label,
            pid: Some(pid),
            running: true,
        };

        let child_arc = Arc::new(Mutex::new(child));
        self.processes.lock().unwrap().insert(
            id.clone(),
            ManagedProcess {
                info,
                stdin,
                group,
                child: child_arc.clone(),
            },
        );

        if let Some(out) = stdout {
            spawn_batched_reader(app.clone(), id.clone(), "stdout", out);
        }
        if let Some(err) = stderr {
            spawn_batched_reader(app.clone(), id.clone(), "stderr", err);
        }

        let map = self.processes.clone();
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
            if let Some(entry) = map.lock().unwrap().get_mut(&exit_id) {
                entry.info.running = false;
                entry.stdin = None;
            }
            let _ = app.emit(
                "process:exit",
                ProcessExitPayload {
                    id: exit_id,
                    code,
                },
            );
        });

        Ok(id)
    }

    pub fn write(&self, id: &str, data: &str) -> Result<(), String> {
        let mut map = self.processes.lock().unwrap();
        let entry = map
            .get_mut(id)
            .ok_or_else(|| format!("process '{}' not found", id))?;
        let stdin = entry
            .stdin
            .as_mut()
            .ok_or_else(|| format!("process '{}' stdin is closed", id))?;
        stdin
            .write_all(data.as_bytes())
            .and_then(|_| stdin.flush())
            .map_err(|e| format!("failed to write stdin: {}", e))
    }

    pub fn kill(&self, id: &str) -> Result<(), String> {
        let mut map = self.processes.lock().unwrap();
        if let Some(mut entry) = map.remove(id) {
            if let Some(group) = entry.group.take() {
                group.terminate();
            } else if let Ok(mut child) = entry.child.lock() {
                let _ = child.kill();
            }
            Ok(())
        } else {
            Ok(())
        }
    }

    pub fn list(&self, plugin_id: Option<&str>) -> Vec<ProcessInfo> {
        let map = self.processes.lock().unwrap();
        map.values()
            .filter(|entry| match plugin_id {
                Some(pid) => entry.info.plugin_id == pid,
                None => true,
            })
            .map(|entry| entry.info.clone())
            .collect()
    }

    pub fn kill_all(&self) {
        let ids: Vec<String> = self.processes.lock().unwrap().keys().cloned().collect();
        for id in ids {
            let _ = self.kill(&id);
        }
    }
}

fn spawn_batched_reader<R: Read + Send + 'static>(
    app: AppHandle,
    id: String,
    stream: &'static str,
    reader: R,
) {
    let (tx, rx) = std::sync::mpsc::channel::<String>();

    std::thread::spawn(move || {
        let mut buf_reader = BufReader::new(reader);
        let mut line = String::new();
        loop {
            line.clear();
            match buf_reader.read_line(&mut line) {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    if tx.send(line.clone()).is_err() {
                        break;
                    }
                }
            }
        }
    });

    std::thread::spawn(move || {
        let mut pending = String::new();
        loop {
            let first = match rx.recv() {
                Ok(chunk) => chunk,
                Err(_) => break,
            };
            pending.push_str(&first);

            let deadline = Instant::now() + BATCH_WINDOW;
            while pending.len() < 16_384 {
                let remaining = deadline.saturating_duration_since(Instant::now());
                if remaining.is_zero() {
                    break;
                }
                match rx.recv_timeout(remaining) {
                    Ok(more) => pending.push_str(&more),
                    Err(std::sync::mpsc::RecvTimeoutError::Timeout) => break,
                    Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
                }
            }

            if !pending.is_empty() {
                let _ = app.emit(
                    "process:output",
                    ProcessOutputPayload {
                        id: id.clone(),
                        stream,
                        chunk: std::mem::take(&mut pending),
                    },
                );
            }
        }
    });
}
