use portable_pty::{native_pty_system, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use uuid::Uuid;

use crate::core::EventSink;
use crate::platform::{self, ProcessGroupHandle};

const BATCH_WINDOW: Duration = Duration::from_millis(8);
const MAX_RING_BUFFER_BYTES: usize = 256 * 1024;

#[derive(Debug, Clone, Deserialize)]
pub struct PtyCreateRequest {
    pub plugin_id: String,
    #[serde(default)]
    pub command: Option<String>,
    #[serde(default)]
    pub args: Vec<String>,
    pub cwd: Option<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
    pub label: Option<String>,
    pub cols: Option<u16>,
    pub rows: Option<u16>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PtySessionInfo {
    pub id: String,
    #[serde(rename = "pluginId")]
    pub plugin_id: String,
    pub command: String,
    pub label: Option<String>,
    pub cols: u16,
    pub rows: u16,
    pub running: bool,
}

#[derive(Debug, Clone, Serialize)]
struct PtyDataPayload {
    id: String,
    data: String,
}

#[derive(Debug, Clone, Serialize)]
struct PtyExitPayload {
    id: String,
    code: Option<u32>,
}

struct RingBuffer {
    data: String,
    max_bytes: usize,
}

impl RingBuffer {
    fn new(max_bytes: usize) -> Self {
        Self {
            data: String::new(),
            max_bytes,
        }
    }

    fn push(&mut self, chunk: &str) {
        self.data.push_str(chunk);
        if self.data.len() > self.max_bytes {
            let excess = self.data.len() - self.max_bytes;
            let mut cut = excess;
            while cut < self.data.len() && !self.data.is_char_boundary(cut) {
                cut += 1;
            }
            self.data.drain(..cut);
        }
    }
}

struct ManagedPty {
    info: PtySessionInfo,
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    buffer: Arc<Mutex<RingBuffer>>,
    group: Option<ProcessGroupHandle>,
}

pub struct PtyManager {
    sessions: Arc<Mutex<HashMap<String, ManagedPty>>>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn create<E: EventSink>(
        &self,
        app: E,
        req: PtyCreateRequest,
    ) -> Result<PtySessionInfo, String> {
        let cols = req.cols.unwrap_or(100);
        let rows = req.rows.unwrap_or(30);
        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("failed to open PTY: {}", e))?;

        let shell_path = req
            .env
            .get("PATH")
            .map(String::as_str)
            .or(platform::cached_shell_path());
        let requested_command = req
            .command
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(platform::default_shell);
        let executable = platform::resolve_executable(&requested_command, shell_path);
        let mut cmd = CommandBuilder::new(&executable);
        cmd.args(&req.args);
        if let Some(cwd) = &req.cwd {
            cmd.cwd(cwd);
        }
        if let Some(path) = platform::cached_shell_path() {
            cmd.env("PATH", path);
        }
        if !req.env.contains_key("TERM") {
            cmd.env("TERM", "xterm-256color");
        }
        for (k, v) in &req.env {
            cmd.env(k, v);
        }

        let mut child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| format!("failed to spawn PTY command '{}': {}", requested_command, e))?;
        drop(pair.slave);

        let group = child.process_id().and_then(ProcessGroupHandle::assign_pid);
        let reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| format!("failed to clone PTY reader: {}", e))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| format!("failed to take PTY writer: {}", e))?;

        let id = Uuid::new_v4().to_string();
        let info = PtySessionInfo {
            id: id.clone(),
            plugin_id: req.plugin_id,
            command: requested_command,
            label: req.label,
            cols,
            rows,
            running: true,
        };

        let buffer = Arc::new(Mutex::new(RingBuffer::new(MAX_RING_BUFFER_BYTES)));
        self.sessions.lock().unwrap().insert(
            id.clone(),
            ManagedPty {
                info: info.clone(),
                master: pair.master,
                writer,
                buffer: buffer.clone(),
                group,
            },
        );

        let app_out = app.clone();
        let id_out = id.clone();
        let (tx, rx) = std::sync::mpsc::channel::<String>();

        // Reader thread forwards PTY bytes without blocking flushes.
        std::thread::spawn(move || {
            let mut reader = reader;
            let mut chunk = [0u8; 4096];

            loop {
                match reader.read(&mut chunk) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let text = String::from_utf8_lossy(&chunk[..n]).into_owned();
                        buffer.lock().unwrap().push(&text);
                        if tx.send(text).is_err() {
                            break;
                        }
                    }
                }
            }
        });

        // Flusher thread emits small interactive output immediately and batches bursts.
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
                    if let Ok(payload) = serde_json::to_value(PtyDataPayload {
                        id: id_out.clone(),
                        data: std::mem::take(&mut pending),
                    }) {
                        app_out.emit_json("pty:data", payload);
                    }
                }
            }
        });

        let sessions = self.sessions.clone();
        let id_exit = id.clone();
        std::thread::spawn(move || {
            let code = child.wait().ok().map(|s| s.exit_code());
            if let Some(session) = sessions.lock().unwrap().get_mut(&id_exit) {
                session.info.running = false;
            }
            if let Ok(payload) = serde_json::to_value(PtyExitPayload {
                id: id_exit,
                code,
            }) {
                app.emit_json("pty:exit", payload);
            }
        });

        Ok(info)
    }

    pub fn write(&self, id: &str, data: &str) -> Result<(), String> {
        let mut sessions = self.sessions.lock().unwrap();
        let session = sessions
            .get_mut(id)
            .ok_or_else(|| format!("PTY session '{}' not found", id))?;
        session
            .writer
            .write_all(data.as_bytes())
            .and_then(|_| session.writer.flush())
            .map_err(|e| format!("failed to write PTY: {}", e))
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let mut sessions = self.sessions.lock().unwrap();
        let session = sessions
            .get_mut(id)
            .ok_or_else(|| format!("PTY session '{}' not found", id))?;
        session
            .master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("failed to resize PTY: {}", e))?;
        session.info.cols = cols;
        session.info.rows = rows;
        Ok(())
    }

    pub fn get_buffer(&self, id: &str) -> Result<String, String> {
        let sessions = self.sessions.lock().unwrap();
        let session = sessions
            .get(id)
            .ok_or_else(|| format!("PTY session '{}' not found", id))?;
        let data = session.buffer.lock().unwrap().data.clone();
        Ok(data)
    }

    pub fn kill(&self, id: &str) -> Result<(), String> {
        let mut sessions = self.sessions.lock().unwrap();
        if let Some(mut session) = sessions.remove(id) {
            if let Some(group) = session.group.take() {
                group.terminate();
            }
        }
        Ok(())
    }

    pub fn list(&self, plugin_id: Option<&str>) -> Vec<PtySessionInfo> {
        let sessions = self.sessions.lock().unwrap();
        sessions
            .values()
            .filter(|s| match plugin_id {
                Some(pid) => s.info.plugin_id == pid,
                None => true,
            })
            .map(|s| s.info.clone())
            .collect()
    }

    pub fn kill_all(&self) {
        let ids: Vec<String> = self.sessions.lock().unwrap().keys().cloned().collect();
        for id in ids {
            let _ = self.kill(&id);
        }
    }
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
    fn ring_buffer_truncates_at_utf8_boundaries() {
        let mut buf = RingBuffer::new(10);
        buf.push("abcdef");
        assert_eq!(buf.data, "abcdef");

        // Push multi-byte UTF-8 characters (4 bytes each) past max_bytes.
        buf.push("🚀🚀🚀");
        assert!(buf.data.len() <= 10);
        assert!(buf.data.ends_with("🚀🚀"));
        assert!(std::str::from_utf8(buf.data.as_bytes()).is_ok());

        // Single chunk larger than max_bytes still trims cleanly.
        buf.push("éééééééé");
        assert!(buf.data.len() <= 10);
        assert!(buf.data.ends_with("ééééé"));
    }

    #[test]
    fn create_streams_output_populates_buffer_and_emits_exit() {
        let mgr = PtyManager::new();
        let emitter = RecordingEmitter::new();
        let (command, args) = shell_command("printf 'hello-pty\\n'; exit 0", "echo hello-pty");

        let info = mgr
            .create(
                emitter.clone(),
                PtyCreateRequest {
                    plugin_id: "terminals".into(),
                    command: Some(command),
                    args,
                    cwd: None,
                    env: HashMap::new(),
                    label: Some("test-pty".into()),
                    cols: Some(80),
                    rows: Some(24),
                },
            )
            .expect("pty create failed");

        assert_eq!(info.cols, 80);
        assert_eq!(info.rows, 24);
        assert_eq!(info.label.as_deref(), Some("test-pty"));

        let exit_evt = emitter.wait_for(Duration::from_secs(5), |evt, val| {
            evt == "pty:exit" && val["id"] == info.id
        });
        assert!(exit_evt.is_some(), "expected pty:exit event");

        // Wait briefly for the reader thread to drain into the ring buffer.
        let deadline = Instant::now() + Duration::from_secs(3);
        let mut buffer = String::new();
        while Instant::now() < deadline {
            buffer = mgr.get_buffer(&info.id).unwrap_or_default();
            if buffer.contains("hello-pty") {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(buffer.contains("hello-pty"), "buffer was: {buffer:?}");

        let list = mgr.list(Some("terminals"));
        assert_eq!(list.len(), 1);
        assert!(!list[0].running);

        mgr.kill_all();
    }

    #[test]
    fn write_resize_list_and_kill_lifecycle() {
        let mgr = PtyManager::new();
        let emitter = RecordingEmitter::new();

        assert!(mgr.write("missing", "x").is_err());
        assert!(mgr.resize("missing", 80, 24).is_err());
        assert!(mgr.get_buffer("missing").is_err());

        let (command, args) = shell_command("cat", "more");
        let info = mgr
            .create(
                emitter,
                PtyCreateRequest {
                    plugin_id: "terminals".into(),
                    command: Some(command),
                    args,
                    cwd: None,
                    env: HashMap::new(),
                    label: None,
                    cols: Some(100),
                    rows: Some(30),
                },
            )
            .expect("pty create failed");

        mgr.resize(&info.id, 132, 42).expect("resize failed");
        let listed = mgr.list(Some("terminals"));
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].cols, 132);
        assert_eq!(listed[0].rows, 42);
        assert_eq!(mgr.list(Some("other")).len(), 0);

        mgr.write(&info.id, "echo-me\r").expect("write failed");
        let deadline = Instant::now() + Duration::from_secs(3);
        let mut found = false;
        while Instant::now() < deadline {
            if mgr
                .get_buffer(&info.id)
                .map(|b| b.contains("echo-me"))
                .unwrap_or(false)
            {
                found = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(found, "expected written text to appear in PTY buffer");

        mgr.kill(&info.id).expect("kill failed");
        assert!(mgr.list(None).is_empty());
        assert!(mgr.get_buffer(&info.id).is_err());
    }
}
