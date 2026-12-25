# Architecture Overview

All the Things is built around a strict separation between a **domain-agnostic core** and **isolated, capability-scoped plugins**.

## Core Principles

1. **Domain-agnostic core:** Neither the Vue host shell (`apps/desktop/src/`) nor the Rust backend (`apps/desktop/src-tauri/`) contains domain concepts such as `dotnet`, `docker`, `git`, `bun`, or `launchSettings`. The core only provides generic OS and UI primitives (`process`, `pty`, `sidecar`, `fs`, `net`, `events`, `config`, `storage`, `secrets`, `plugins`, `ui`).
2. **Plugin-first architecture:** Every feature—built-in or external—conforms to `@djoot-dev/all-the-things-sdk`.
3. **Strict boundaries:** Plugins cannot import host internals or other plugins directly. Cross-plugin collaboration happens exclusively through `host.events` and `host.plugins.invoke(...)`.
4. **Fault isolation:** Every plugin activates inside an error boundary. Activation or runtime failures render an isolated error state with a **Reload** button on the plugin's Home Hub card without affecting other plugins or running processes.
5. **Cross-platform by design:** Windows, macOS, and Linux are first-class targets supported via isolated platform modules in Rust.

## Repository Layout

```text
all-the-things/
├── apps/
│   └── desktop/                  # Tauri v2 + Vue 3 host shell
│       ├── src/
│       │   ├── core/             # host-api, plugin-registry, external-plugins, plugin-trust, runtime
│       │   ├── shell/            # TitleBar, Sidebar, StatusBar, CommandPalette, HomeHub
│       │   └── styles/           # themes.css (semantic tokens + Tailwind v4)
│       └── src-tauri/            # Rust backend (generic OS primitives only)
│           └── src/
│               ├── commands/     # Thin Tauri IPC handlers
│               ├── core/         # process_manager, pty_manager, config_store, watcher
│               └── platform/     # windows.rs, unix.rs
├── packages/
│   └── plugin-sdk/               # @djoot-dev/all-the-things-sdk
├── plugins/                      # First-party plugins using the public SDK
│   ├── services/
│   ├── terminals/
│   ├── scripts/
│   ├── ports/
│   ├── git/
│   └── docker/
├── docs/                         # VitePress documentation + TypeDoc API reference
└── scripts/
    └── new-plugin.ts             # Plugin scaffolding CLI
```

## Runtime Flow

1. **Workspace load:** The host reads `all-the-things.yaml` + optional `all-the-things.local.yaml`, resolves `workspace.envFiles`, interpolates `${...}` placeholders, and builds the merged JSON Schema from registered plugin manifests.
2. **Plugin discovery:** Built-in plugins are registered alongside external plugins discovered from user app data, `<workspace>/.all-the-things/plugins/`, and `pluginSources`.
3. **Trust check:** External plugins requesting privileged capabilities (`process`, `pty`, `sidecar`, `fs`, `net`, `secrets`) wait for explicit user approval keyed by path + capability fingerprint.
4. **Scoped activation:** Each plugin receives its own `HostAPI` instance enforcing its declared capability allowlist and tracking all disposables (processes, PTYs, sidecars, watchers, listeners, commands) for automatic cleanup on reload or exit.
