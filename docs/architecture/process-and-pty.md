# Process & PTY Engine

The Rust backend (`apps/desktop/src-tauri/`) provides reliable, cross-platform process and terminal management shared by all plugins.

## Reliable Process-Tree Cleanup

Dev tools frequently spawn nested child processes (for example, `bun run dev` → `vite` → `esbuild`). Killing only the parent PID leaves orphaned background processes holding ports.

All the Things prevents orphans using OS-native process grouping:

- **Windows:** Spawned processes and PTY children are assigned to a Windows **Job Object** configured with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`. Closing the handle terminates the entire process tree.
- **macOS & Linux:** Processes are spawned into a dedicated **process group** (PGID). Termination sends `SIGTERM` to the PGID, waits for a grace period, and escalates to `SIGKILL` if any children remain.

## Interactive Terminals (`portable-pty`)

Interactive terminals use `portable-pty` on the Rust side (ConPTY on Windows, native PTY on Unix) paired with `@xterm/xterm` (`fit`, `search`, and `web-links` addons) on the frontend.

### IPC Performance & Scrollback

- **Output batching:** High-throughput stdout/PTY output is batched in ~16–30 ms windows before emitting over Tauri IPC, keeping the UI responsive during noisy builds.
- **Bounded ring buffer:** Each PTY session maintains a bounded in-memory ring buffer so switching tabs or remounting the Terminals view preserves recent output via `session.getBuffer()`.

## Login Shell `PATH` & Environment

When launched from a desktop launcher (Finder, Spotlight, Start Menu, desktop entry) rather than a terminal, GUI apps on macOS and Linux often inherit a minimal `PATH`. The backend resolves the user's login shell `PATH` and merges per-process `env` overrides on top.

## Graceful Shutdown

On application exit (`RunEvent::ExitRequested`), the Rust core tears down all active PTY sessions, managed processes, and sidecars cleanly before exiting.
