use std::ffi::OsStr;
use std::process::Command;
use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
    SetInformationJobObject, TerminateJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};
use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_ALL_ACCESS};

/// Owns a Windows Job Object configured to terminate all assigned children on close.
pub struct ProcessGroupHandle {
    job: HANDLE,
}

unsafe impl Send for ProcessGroupHandle {}
unsafe impl Sync for ProcessGroupHandle {}

impl ProcessGroupHandle {
    pub fn assign_pid(pid: u32) -> Option<Self> {
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return None;
            }

            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let ok = SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            if ok == 0 {
                CloseHandle(job);
                return None;
            }

            let process = OpenProcess(PROCESS_ALL_ACCESS, 0, pid);
            if process.is_null() {
                CloseHandle(job);
                return None;
            }

            let assigned = AssignProcessToJobObject(job, process);
            CloseHandle(process);
            if assigned == 0 {
                CloseHandle(job);
                return None;
            }

            Some(Self { job })
        }
    }

    pub fn terminate(&self) {
        unsafe {
            TerminateJobObject(self.job, 1);
        }
    }
}

impl Drop for ProcessGroupHandle {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.job);
        }
    }
}

/// Applies Windows-specific spawn flags for child processes.
pub fn configure_command(_cmd: &mut Command) {}

/// Returns the preferred interactive shell on Windows (`pwsh` if available, else `COMSPEC`).
pub fn default_shell() -> String {
    let resolved = super::resolve_executable("pwsh", user_shell_path().as_deref());
    if resolved != "pwsh" {
        return resolved;
    }
    std::env::var("COMSPEC")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "powershell.exe".to_string())
}

/// Windows inherits the user environment directly from the shell/explorer.
pub fn user_shell_path() -> Option<String> {
    std::env::var_os("PATH").and_then(|p| OsStr::to_str(&p).map(String::from))
}
