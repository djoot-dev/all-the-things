# All the Things

A modular, cross-platform desktop dev hub built with **Tauri v2 + Vue 3 + TypeScript**.

Instead of juggling multiple terminal tabs for services, scripts, interactive shells, and local dev tools, **All the Things** brings them into a single themeable hub where every feature is a plugin built on top of a small, domain-agnostic host API.

## Highlights

- **Plugin-first architecture** — Built-in plugins (`services`, `terminals`, `scripts`, `ports`, `git`, `docker`) and external plugins all conform to the published `@djoot-dev/all-the-things-sdk` contract.
- **External plugins & trust gate** — Load plugins from user app data, `<workspace>/.all-the-things/plugins/`, `pluginSources`, or the in-app GitHub/URL installer with live hot-reload, declarative views (`host.ui.setView`), optional JSON-RPC stdio sidecars, and capability trust prompts for privileged APIs.
- **Domain-agnostic core** — The shell and Rust backend provide only generic OS primitives (`process`, `pty`, `sidecar`, `fs` including `fs.watch`, `net`, `events`, `config`, `storage`, `secrets` via OS keychain, `ui`, `plugins`).
- **Real interactive terminals** — `portable-pty` (ConPTY on Windows, native PTY on Unix) with `@xterm/xterm`, batched output, and bounded scrollback buffers.
- **Reliable process cleanup** — Windows Job Objects (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`) and Unix process groups ensure child process trees and sidecars exit cleanly.
- **Built-in theming** — Semantic CSS tokens mapped with Tailwind CSS v4 (`sage` default, `obsidian`, `phosphor`, `paper`, `cobalt` via `data-theme`) inherited automatically by plugins, terminals, and the app mark.
- **Workspace-as-code config** — Declarative `all-the-things.yaml` (or `.yml`) with deep-merged, gitignored `all-the-things.local.yaml` overrides, `.env` loading (`workspace.envFiles`), `${...}` interpolation, `$platform` overrides, and auto-generated `.all-the-things/schema.json` validation.

## Repository Structure

```text
all-the-things/
├── apps/
│   └── desktop/          # Tauri v2 + Vue 3 host shell & domain-agnostic Rust backend
├── packages/
│   ├── plugin-sdk/       # @djoot-dev/all-the-things-sdk (manifest, HostAPI, Vue helpers, testing mocks)
│   └── ui/               # @all-the-things/ui shared UI primitives for shell & first-party plugins
├── plugins/              # First-party plugins using the public SDK
│   ├── services/         # Grouped service runner, launchSettings.json, inline logs & actions
│   ├── terminals/        # Interactive PTY terminal sessions
│   ├── scripts/          # Script/task runner (package.json, Makefile, justfile, custom)
│   ├── ports/            # Listening local TCP ports & process manager
│   ├── git/              # Git status, branch switching, staging, diffs, and quick actions
│   └── docker/           # Docker containers, Compose stacks, logs & container shells
├── docs/                 # VitePress documentation site + auto-generated SDK API reference
└── scripts/
    └── new-plugin.ts     # Plugin scaffolding CLI (built-in, --workspace, or --external)
```

See [AGENTS.md](./AGENTS.md) for architectural rules and conventions, and [docs/](./docs/) (run `bun run docs:dev`) for the full User Guide, Plugin SDK guides, and auto-generated API reference (`bun run new-plugin <name>` to scaffold a plugin).

## Getting Started

Prerequisites: **Bun**, **Node.js**, and **Rust** (plus platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/)).

```bash
bun install
bun run tauri:dev    # Run the desktop app
bun run dev          # Frontend-only shell preview
bun run test         # Build SDK and run the Bun test suite
bun run typecheck    # Typecheck all workspaces (TypeScript 7 + @vue/content-mapper)
bun run build        # Build SDK and desktop frontend
bun run tauri:build  # Build the Tauri desktop bundle
bun run docs:dev     # Run the VitePress documentation site locally
bun run docs:build   # Regenerate SDK API reference and build docs
```

External plugin authors can install the published SDK directly from npm:

```bash
bun add @djoot-dev/all-the-things-sdk
```

## Configuration

- `all-the-things.yaml` (or `.yml`) — Shared workspace configuration (`workspace`, `enabledPlugins`, `disabledPlugins`, `pluginSources`, and per-plugin config under `plugins.<id>`).
- `all-the-things.local.yaml` — Gitignored personal overrides deep-merged over the base config (also persists UI plugin toggle overrides without modifying the shared file).
- `.all-the-things/schema.json` — Auto-generated Draft 2020-12 JSON Schema merging the core schema with every registered plugin's `configSchema` for editor autocomplete.
- Secrets belong in `.env.local` (loaded via `workspace.envFiles`) or the OS keychain (`host.secrets`), not YAML.

## Status

Early active development / prototype. Contributions and plugin experiments are welcome.
