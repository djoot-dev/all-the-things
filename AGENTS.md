# AGENTS.md

Guidelines and architectural decisions for **All the Things** — a modular, cross-platform desktop dev hub built with **Tauri + Vue 3 + TypeScript**.

## Core Principles

1. **Domain-agnostic core:** The host shell and Rust backend provide only generic OS and UI primitives (`process`, `pty`, `sidecar`, `fs`, `net`, `events`, `config`, `storage`, `secrets`, `plugins`, `ui`). Do **not** bake domain concepts (e.g., `dotnet`, `bun`, `docker`, `git`, `launchSettings`, `proxy`, `browser`) into the core host API or `src-tauri/`.
2. **Plugin-first architecture:** Every feature (Services, Terminals, Scripts, Ports, Git, Docker, etc.) is implemented as a plugin conforming to the `@djoot-dev/all-the-things-sdk` contract. Built-in plugins follow the same rules as external plugins.
3. **Strict boundaries:** Plugins may only import `@djoot-dev/all-the-things-sdk` (plus `@all-the-things/ui` for first-party plugins, and standard UI/utility dependencies). They must not import host internals or other plugins directly; use the event bus (`host.events`) or `host.plugins.invoke(...)` for cross-plugin communication.
4. **Fault isolation:** Plugin activation and runtime errors must be contained to that plugin (error state + reload action on its card) without crashing the host shell or terminating unrelated processes.
5. **Cross-platform always:** Windows, macOS, and Linux are first-class targets supported via isolated platform modules.
6. **Code comments:** Write concise comments describing the API contract and code behavior—not conversation history or speculative design notes.

## Repository Structure

```text
all-the-things/
├── package.json
├── apps/
│   └── desktop/                  # Tauri v2 + Vue 3 host shell
│       ├── src/
│       │   ├── core/             # host-api, plugin-registry, external-plugins, plugin-trust,
│       │   │                     # event-bus, command-registry, icons, runtime, updater, workspace-schema
│       │   ├── shell/            # TitleBar, Sidebar, StatusBar, CommandPalette, HomeHub,
│       │   │                     # PluginView, DeclarativePluginView, SettingsModal, AddPluginModal,
│       │   │                     # PluginTrustModal, ToastContainer
│       │   ├── components/       # host-only components (e.g. AppLogo)
│       │   ├── stores/           # shell, updates
│       │   └── styles/           # themes.css (semantic tokens + Tailwind v4)
│       ├── tests/                # desktop core unit tests
│       └── src-tauri/            # Rust backend (generic OS primitives only)
│           └── src/
│               ├── commands/     # thin Tauri IPC handlers (config, fs, net, plugins, process, pty, secrets, sidecar)
│               ├── core/         # process_manager, pty_manager, sidecar_manager, config_store, watcher
│               └── platform/     # windows.rs, unix.rs
├── packages/
│   ├── plugin-sdk/               # @djoot-dev/all-the-things-sdk (published to npm; types, definePlugin, Vue helpers, ./testing)
│   └── ui/                       # @all-the-things/ui (shared Vue primitives: ConfirmButton, CopyButton, EmptyState, PageHeader, ThemedSelect, Tooltip)
├── plugins/                      # first-party plugins using the public SDK contract
│   ├── services/
│   ├── terminals/
│   ├── scripts/
│   ├── ports/
│   ├── git/
│   └── docker/
├── docs/                         # VitePress documentation site + TypeDoc-generated SDK API reference
└── scripts/
    └── new-plugin.ts             # plugin scaffolding CLI (built-in, --workspace, --external)
```

Only introduce additional workspace packages beyond `packages/plugin-sdk` and `packages/ui` when multiple plugins genuinely share them.

## Plugin Contract

Each plugin provides a `PluginManifest` and `DevHubPlugin` entry point:
- **Capabilities** (explicit allowlist): `process`, `pty`, `sidecar`, `fs`, `net`, `events`, `storage`, `secrets`, `ui`, `plugins`.
- **UI contributions**: optional lazy-loaded Vue components (`homeCard`, `view`, `settings`, `statusBar`) or declarative UI via `host.ui.setHomeCard(...)` and `host.ui.setView(...)`, plus `sidebar` and `commands` metadata and dynamic Lucide icon names (`manifest.icon`). Plugin display ordering is host-owned in settings, not in manifests.
- **Lifecycle**: `activate(host)` receives a scoped `HostAPI` bound to `pluginId`; all subscriptions, commands, processes, PTYs, sidecars, and file watchers (`host.fs.watch`) registered through it are automatically cleaned up on deactivation or reload.
- **External plugins**: Discovered from user app data, `<workspace>/.all-the-things/plugins/`, `pluginSources` in workspace YAML, or installed via the in-app GitHub/URL installer. External plugins use runtime import shims for `vue` and `@djoot-dev/all-the-things-sdk` (with a backwards-compatible alias for `@all-the-things/plugin-sdk`), support live hot-reload, gate privileged capabilities (`process`, `pty`, `sidecar`, `fs`, `net`, `secrets`) behind a path + capability-fingerprint trust prompt, and may declare an optional JSON-RPC stdio sidecar backend (`manifest.sidecar`).

## Process & PTY Guidelines (Rust)

- **Process-tree cleanup:**
  - Windows: assign spawned processes, sidecars, and PTY children to a Job Object with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`.
  - Unix: spawn into a new process group and terminate the PGID (`SIGTERM` → timeout → `SIGKILL`).
- **Interactive terminals:** Use `portable-pty` (ConPTY on Windows, native PTY on Unix) with `xterm.js` on the frontend.
- **IPC performance:** Batch PTY/stdout output (~16–30 ms windows) before emitting over Tauri IPC. Maintain a bounded ring buffer per session so switching tabs preserves recent output.
- **Graceful shutdown:** Tear down all active PTYs, sidecars, watchers, and process trees on app exit (`RunEvent::ExitRequested`).
- **Environment:** Respect user/login shell `PATH` on macOS/Linux when launched outside a terminal, and support per-process `env` overrides.

## Configuration

- Workspace config lives in `all-the-things.yaml` (or `.yml`) with deep-merged, gitignored personal overrides in `all-the-things.local.yaml` (which also stores UI plugin toggle overrides without modifying the base file).
- Core config owns workspace metadata (`workspace`, including `envFiles`), `enabledPlugins`, `disabledPlugins`, and `pluginSources`.
- Supports `.env` loading (`workspace.envFiles`), `${workspaceRoot}` / `${home}` / `${platform}` / `${env:VAR[:-default]}` variable interpolation, `$platform` overrides, and auto-generated merged JSON Schema (`.all-the-things/schema.json`) built from registered plugin `configSchema`s.
- Everything under `plugins.<pluginId>` is opaque to the core and validated by the owning plugin's `configSchema`.
- Keep secrets out of YAML; use `.env.local` or `host.secrets` (OS keychain).

## UI Stack & Theming

- **Frontend:** Vue 3 (`<script setup lang="ts">`), Vite, Pinia, Vue Router.
- **Styling:** Tailwind CSS v4 with semantic CSS custom properties (`--surface-base`, `--surface-elevated`, `--surface-hover`, `--border-subtle`, `--text-primary`, `--text-muted`, `--accent`, `--accent-fg`, `--status-ok`, `--status-warn`, `--status-error`, `--term-bg`, `--term-fg`, `--term-cursor`) mapped via `@theme inline`.
- **Components & Icons:** `@all-the-things/ui`, `reka-ui` primitives, and `@lucide/vue`.
- **Terminals:** `@xterm/xterm` with `fit`, `search`, and `web-links` addons.
- **Theming:** Theme switching updates a single `data-theme` attribute on `<html>` (`sage` default, `obsidian`, `phosphor`, `paper`, `cobalt`) so both shell and plugin UIs adapt automatically. Avoid hardcoding colors; use semantic tokens, and sync active `xterm.js` palettes when the theme changes.

## Verification & Tooling

- `bun run build:sdk` — Build `@djoot-dev/all-the-things-sdk` (`dist/` declarations and ESM output; automatically invoked by root `dev`, `build`, `test`, and `typecheck` scripts).
- `bun run test` — Run the Bun test suite (`apps/desktop/tests`, `packages/plugin-sdk/tests`, and plugin parser tests).
- `bun run typecheck` — Typecheck all workspaces using TypeScript 7 (`@vue/content-mapper`).
- `bun run docs:build` — Regenerate TypeDoc SDK API docs and build the VitePress site (run after public SDK changes).

## Git & Release Workflow

- **Use pull requests into `main`:** Do all meaningful work on a branch and merge it into `main` via a pull request instead of pushing directly to `main`. `.github/workflows/release.yml` calls GitHub's `releases/generate-notes` API, so merged PRs (with clear titles/descriptions) are what produce useful release notes.
