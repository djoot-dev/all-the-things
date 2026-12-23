# AGENTS.md

Guidelines and architectural decisions for **All the Things** — a modular, Windows-first cross-platform desktop dev hub built with **Tauri + Vue 3 + TypeScript**.

## Core Principles

1. **Domain-agnostic core:** The host shell and Rust backend provide only generic OS and UI primitives (`process`, `pty`, `fs`, `net`, `events`, `config`, `storage`, `secrets`, `plugins`, `ui`). Do **not** bake domain concepts (e.g., `dotnet`, `bun`, `proxy`, `mitmproxy`, `browser`, Chrome flags) into the core host API or `src-tauri/`.
2. **Plugin-first architecture:** Every feature (Services, Terminals, Script Proxy, etc.) is implemented as a plugin conforming to the `@all-the-things/plugin-sdk` contract. Built-in plugins follow the same rules as future external plugins.
3. **Strict boundaries:** Plugins may only import `@all-the-things/plugin-sdk` (and standard UI/utility dependencies). They must not import host internals or other plugins directly; use the event bus or `host.plugins.invoke(...)` for cross-plugin communication.
4. **Fault isolation:** Plugin activation and runtime errors must be contained to that plugin (error state + reload action on its card) without crashing the host shell or terminating unrelated processes.
5. **Windows-first, cross-platform always:** Daily target is Windows 10/11, while macOS and Linux must remain supported via isolated platform modules.
6. **Code comments:** Write concise comments describing the API contract and code behavior—not conversation history or speculative design notes.

## Planned Repository Structure

```text
all-the-things/
├── package.json
├── apps/
│   └── desktop/                  # Tauri v2 + Vue 3 host shell
│       ├── src/
│       │   ├── core/             # host-api, plugin-registry, event-bus, command-registry
│       │   ├── shell/            # TitleBar, Sidebar, StatusBar, CommandPalette, HomeHub
│       │   ├── components/       # shared UI primitives
│       │   └── stores/
│       └── src-tauri/            # Rust backend (generic OS primitives only)
│           └── src/
│               ├── commands/     # thin Tauri IPC handlers
│               ├── core/         # process_manager, pty_manager, config_store, watcher
│               └── platform/     # windows.rs, unix.rs
├── packages/
│   └── plugin-sdk/               # @all-the-things/plugin-sdk (types + definePlugin helper)
└── plugins/                      # first-party plugins using the public SDK contract
    ├── services/
    ├── terminals/
    └── script-proxy/
```

Only introduce additional packages (e.g. `packages/ui`) when multiple plugins genuinely share them.

## Plugin Contract

Each plugin provides a `PluginManifest` and `DevHubPlugin` entry point:
- **Capabilities** (explicit allowlist): `process`, `pty`, `fs`, `net`, `events`, `storage`, `secrets`, `ui`, `plugins`.
- **UI contributions**: optional lazy-loaded `homeCard`, `view`, `settings`, and `statusBar` Vue components, plus `sidebar` and `commands` metadata.
- **Lifecycle**: `activate(host)` receives a scoped `HostAPI` bound to `pluginId`; all subscriptions, commands, processes, and PTYs registered through it are automatically cleaned up on deactivation or reload.
- **Future external plugins**: External plugins may ship an optional sidecar backend communicating over JSON-RPC stdio without changing the frontend contract.

## Process & PTY Guidelines (Rust)

- **Process-tree cleanup:**
  - Windows: assign spawned processes and PTY children to a Job Object with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`.
  - Unix: spawn into a new process group and terminate the PGID (`SIGTERM` → timeout → `SIGKILL`).
- **Interactive terminals:** Use `portable-pty` (ConPTY on Windows, native PTY on Unix) with `xterm.js` on the frontend.
- **IPC performance:** Batch PTY/stdout output (~16–30 ms windows) before emitting over Tauri IPC. Maintain a bounded ring buffer per session so switching tabs preserves recent output.
- **Graceful shutdown:** Tear down all active PTYs and process trees on app exit (`RunEvent::ExitRequested`).
- **Environment:** Respect user/login shell `PATH` on macOS/Linux when launched outside a terminal, and support per-process `env` overrides.

## Configuration

- Workspace config lives in `all-the-things.yaml` with gitignored personal overrides in `all-the-things.local.yaml`.
- Core config only owns workspace metadata (`workspace`) and `enabledPlugins`.
- Everything under `plugins.<pluginId>` is opaque to the core and validated by the owning plugin's `configSchema`.
- Keep secrets out of YAML; use `.env.local` or `host.secrets` (OS keychain).

## UI Stack & Theming

- **Frontend:** Vue 3 (`<script setup lang="ts">`), Vite, Pinia, Vue Router.
- **Styling:** Tailwind CSS v4 with semantic CSS custom properties (`--surface-base`, `--surface-elevated`, `--surface-hover`, `--border-subtle`, `--text-primary`, `--text-muted`, `--accent`, `--status-ok`, `--status-warn`, `--status-error`, `--term-bg`, `--term-fg`) mapped via `@theme inline`.
- **Components & Icons:** `reka-ui` / `shadcn-vue` primitives and `@lucide/vue`.
- **Terminals:** `@xterm/xterm` with `fit`, `search`, and `web-links` addons.
- **Theming:** Theme switching updates a single `data-theme` attribute on `<html>` so both shell and plugin UIs adapt automatically. Avoid hardcoding colors; use semantic tokens, and sync active `xterm.js` palettes when the theme changes.
