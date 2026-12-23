use std::os::unix::process::CommandExt;
use std::process::Command;
use std::time::Duration;

/// Tracks a Unix process group ID for recursive termination.
pub struct ProcessGroupHandle {
    pgid: i32,
}

impl ProcessGroupHandle {
    pub fn assign_pid(pid: u32) -> Option<Self> {
        Some(Self { pgid: pid as i32 })
    }

    /// Sends SIGTERM to the process group and escalates to SIGKILL after a short grace period.
    pub fn terminate(&self) {
        let pgid = self.pgid;
        unsafe {
            libc::killpg(pgid, libc::SIGTERM);
        }
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(1500));
            unsafe {
                if libc::killpg(pgid, 0) == 0 {
                    libc::killpg(pgid, libc::SIGKILL);
                }
            }
        });
    }
}

/// Places the spawned process in its own process group so its subtree can be signaled together.
pub fn configure_command(cmd: &mut Command) {
    cmd.process_group(0);
}

/// Returns the user's configured login shell, falling back to `/bin/sh`.
pub fn default_shell() -> String {
    std::env::var("SHELL")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "/bin/sh".to_string())
}

/// Resolves the user's login shell PATH when launched outside a terminal.
pub fn user_shell_path() -> Option<String> {
    let shell = default_shell();
    let is_fish = std::path::Path::new(&shell)
        .file_name()
        .and_then(|n| n.to_str())
        .map(|n| n == "fish")
        .unwrap_or(false);
    let script = if is_fish {
        "string join : $PATH"
    } else {
        "printf %s \"$PATH\""
    };
    let output = Command::new(shell)
        .args(["-ilc", script])
        .output()
        .ok()?;
    if output.status.success() {
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !path.is_empty() {
            return Some(path);
        }
    }
    std::env::var("PATH").ok()
}
