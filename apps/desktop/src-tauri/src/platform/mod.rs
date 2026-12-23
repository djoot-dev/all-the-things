#[cfg(windows)]
pub mod windows;

#[cfg(unix)]
pub mod unix;

#[cfg(windows)]
pub use self::windows::*;

#[cfg(unix)]
pub use self::unix::*;

use std::path::Path;
use std::sync::OnceLock;

/// Returns the normalized platform identifier exposed to the host API.
pub fn current_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

/// Returns the cached user shell PATH so GUI launches resolve CLI tools consistently.
pub fn cached_shell_path() -> Option<&'static str> {
    static PATH: OnceLock<Option<String>> = OnceLock::new();
    PATH.get_or_init(user_shell_path).as_deref()
}

/// Resolves a bare command name against `path_env` before spawning.
pub fn resolve_executable(command: &str, path_env: Option<&str>) -> String {
    if command.contains('/') || command.contains('\\') {
        return command.to_string();
    }
    let Some(path_str) = path_env else {
        return command.to_string();
    };

    #[cfg(windows)]
    let exts: Vec<String> = std::env::var("PATHEXT")
        .unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".to_string())
        .split(';')
        .filter(|e| !e.is_empty())
        .map(|e| e.to_string())
        .collect();

    for dir in std::env::split_paths(path_str) {
        let candidate = dir.join(command);
        if is_executable_file(&candidate) {
            return candidate.to_string_lossy().to_string();
        }
        #[cfg(windows)]
        {
            if candidate.extension().is_none() {
                for ext in &exts {
                    let with_ext = Path::new(&dir).join(format!("{}{}", command, ext));
                    if with_ext.is_file() {
                        return with_ext.to_string_lossy().to_string();
                    }
                }
            }
        }
    }

    command.to_string()
}

fn is_executable_file(path: &Path) -> bool {
    if !path.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        path.metadata()
            .map(|m| m.permissions().mode() & 0o111 != 0)
            .unwrap_or(false)
    }
    #[cfg(not(unix))]
    {
        true
    }
}
