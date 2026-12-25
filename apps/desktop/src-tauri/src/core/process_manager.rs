use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use uuid::Uuid;
use crate::core::EventSink;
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

    pub fn spawn<E: EventSink>(&self, app: E, req: SpawnRequest) -> Result<String, String> {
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
            if let Ok(payload) = serde_json::to_value(ProcessExitPayload {
                id: exit_id,
                code,
            }) {
                app.emit_json("process:exit", payload);
            }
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

fn spawn_batched_reader<E: EventSink, R: Read + Send + 'static>(
    app: E,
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
        while let Ok(first) = rx.recv() {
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
                if let Ok(payload) = serde_json::to_value(ProcessOutputPayload {
                    id: id.clone(),
                    stream,
                    chunk: std::mem::take(&mut pending),
                }) {
                    app.emit_json("process:output", payload);
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::test_support::RecordingEmitter;

    fn shell_command(unix_script: &str, windows_script: &str) -> (String, Vec<String>) {
        #[cfg(unix)]
        {
            let _ = windows_script;
            (
                "/bin/sh".to_string(),
                vec!["-c".to_string(), unix_script.to_string()],
            )
        }
        #[cfg(windows)]
        {
            let _ = unix_script;
            (
                "cmd".to_string(),
                vec!["/C".to_string(), windows_script.to_string()],
            )
        }
    }

    #[test]
    fn spawn_rejects_missing_working_directory() {
        let mgr = ProcessManager::new();
        let emitter = RecordingEmitter::new();
        let (command, args) = shell_command("echo hi", "echo hi");
        let err = mgr
            .spawn(
                emitter,
                SpawnRequest {
                    plugin_id: "test".into(),
                    command,
                    args,
                    cwd: Some("/nonexistent-dir-all-the-things-test".into()),
                    env: HashMap::new(),
                    label: None,
                },
            )
            .unwrap_err();
        assert!(err.contains("does not exist"), "unexpected error: {err}");
    }

    #[test]
    fn spawn_streams_stdout_stderr_and_exit_code() {
        let mgr = ProcessManager::new();
        let emitter = RecordingEmitter::new();
        let (command, args) = shell_command(
            "printf 'hello-out\\n'; printf 'hello-err\\n' >&2; exit 7",
            "echo hello-out & echo hello-err 1>&2 & exit /b 7",
        );

        let id = mgr
            .spawn(
                emitter.clone(),
                SpawnRequest {
                    plugin_id: "services".into(),
                    command,
                    args,
                    cwd: None,
                    env: HashMap::new(),
                    label: Some("demo".into()),
                },
            )
            .expect("spawn failed");

        let exit_evt = emitter
            .wait_for(Duration::from_secs(5), |evt, val| {
                evt == "process:exit" && val["id"] == id
            })
            .expect("expected process:exit event");
        assert_eq!(exit_evt.1["code"], 7);

        let events = emitter.events();
        let stdout: String = events
            .iter()
            .filter(|(e, v)| e == "process:output" && v["id"] == id && v["stream"] == "stdout")
            .filter_map(|(_, v)| v["chunk"].as_str())
            .collect();
        let stderr: String = events
            .iter()
            .filter(|(e, v)| e == "process:output" && v["id"] == id && v["stream"] == "stderr")
            .filter_map(|(_, v)| v["chunk"].as_str())
            .collect();

        assert!(stdout.contains("hello-out"), "stdout was: {stdout:?}");
        assert!(stderr.contains("hello-err"), "stderr was: {stderr:?}");

        let list = mgr.list(Some("services"));
        assert_eq!(list.len(), 1);
        assert!(!list[0].running);
        assert_eq!(list[0].label.as_deref(), Some("demo"));
    }

    #[test]
    fn write_stdin_echoes_and_handles_unknown_process() {
        let mgr = ProcessManager::new();
        let emitter = RecordingEmitter::new();
        assert!(mgr.write("missing-id", "hi\n").is_err());

        let (command, args) = shell_command(
            "IFS= read -r line; printf 'got:%s\\n' \"$line\"",
            "set /p line= & echo got:%line%",
        );
        let id = mgr
            .spawn(
                emitter.clone(),
                SpawnRequest {
                    plugin_id: "scripts".into(),
                    command,
                    args,
                    cwd: None,
                    env: HashMap::new(),
                    label: None,
                },
            )
            .expect("spawn failed");

        mgr.write(&id, "ping-123\n").expect("write failed");

        let out_evt = emitter
            .wait_for(Duration::from_secs(5), |evt, val| {
                evt == "process:output"
                    && val["id"] == id
                    && val["stream"] == "stdout"
                    && val["chunk"]
                        .as_str()
                        .map(|s| s.contains("got:ping-123"))
                        .unwrap_or(false)
            });
        assert!(out_evt.is_some(), "expected echoed stdin output");
        mgr.kill_all();
    }

    #[test]
    fn list_filters_by_plugin_and_kill_all_cleans_up() {
        let mgr = ProcessManager::new();
        let emitter = RecordingEmitter::new();
        let (command, args) = shell_command("sleep 30", "ping -n 30 127.0.0.1 >nul");

        let id1 = mgr
            .spawn(
                emitter.clone(),
                SpawnRequest {
                    plugin_id: "p1".into(),
                    command: command.clone(),
                    args: args.clone(),
                    cwd: None,
                    env: HashMap::new(),
                    label: None,
                },
            )
            .expect("spawn p1 failed");
        let _id2 = mgr
            .spawn(
                emitter,
                SpawnRequest {
                    plugin_id: "p2".into(),
                    command,
                    args,
                    cwd: None,
                    env: HashMap::new(),
                    label: None,
                },
            )
            .expect("spawn p2 failed");

        assert_eq!(mgr.list(None).len(), 2);
        assert_eq!(mgr.list(Some("p1")).len(), 1);
        assert_eq!(mgr.list(Some("p2")).len(), 1);

        mgr.kill(&id1).expect("kill failed");
        assert_eq!(mgr.list(Some("p1")).len(), 0);
        assert_eq!(mgr.list(None).len(), 1);

        mgr.kill_all();
        assert_eq!(mgr.list(None).len(), 0);
    }

    #[cfg(unix)]
    #[test]
    fn kill_terminates_process_group_children() {
        let mgr = ProcessManager::new();
        let emitter = RecordingEmitter::new();

        let id = mgr
            .spawn(
                emitter.clone(),
                SpawnRequest {
                    plugin_id: "services".into(),
                    command: "/bin/sh".into(),
                    args: vec![
                        "-c".into(),
                        "sleep 30 & echo \"CHILD:$!\"; wait".into(),
                    ],
                    cwd: None,
                    env: HashMap::new(),
                    label: None,
                },
            )
            .expect("spawn failed");

        let child_evt = emitter
            .wait_for(Duration::from_secs(5), |evt, val| {
                evt == "process:output"
                    && val["id"] == id
                    && val["chunk"]
                        .as_str()
                        .map(|s| s.contains("CHILD:"))
                        .unwrap_or(false)
            })
            .expect("expected grandchild pid output");

        let chunk = child_evt.1["chunk"].as_str().unwrap();
        let child_pid: i32 = chunk
            .lines()
            .find_map(|l| l.strip_prefix("CHILD:"))
            .expect("missing CHILD: line")
            .trim()
            .parse()
            .expect("invalid pid");

        // Confirm grandchild is alive before killing the process group.
        assert_eq!(unsafe { libc::kill(child_pid, 0) }, 0);

        mgr.kill(&id).expect("kill failed");

        let deadline = Instant::now() + Duration::from_secs(5);
        let mut terminated = false;
        while Instant::now() < deadline {
            if unsafe { libc::kill(child_pid, 0) } != 0 {
                terminated = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        assert!(terminated, "grandchild pid {child_pid} was not terminated");
    }
}
