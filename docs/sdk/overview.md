# Plugin SDK Overview

Every feature in **All the Things** is implemented as a plugin conforming to the `@djoot-dev/all-the-things-sdk` contract. Built-in plugins (`services`, `terminals`, `scripts`, `ports`, `git`, `docker`) use the exact same API as external workspace and user plugins.

## Strict Boundaries

- Plugins may only import `@djoot-dev/all-the-things-sdk` (plus standard UI/utility dependencies like `vue` or `@lucide/vue`).
- Plugins **never** import host shell internals or other plugins directly.
- Cross-plugin communication goes through `host.events` (pub/sub) or `host.plugins.invoke(...)` (request/response actions).

## Four Levels of Complexity

Choose the lightest level that fits your tool:

1. **Headless / Declarative Home Card** — Zero Vue, zero build step. Register commands and update a Home Hub card with `host.ui.setHomeCard(...)`.
2. **Declarative Full View** — Still zero Vue and zero build step. Render a full searchable page with key-value grids, lists, tables, code/log blocks, and text sections via `host.ui.setView(...)`.
3. **Vue 3 Custom View & Settings** — Full Vue 3 `<script setup>` components via `ui.view`, `ui.homeCard`, `ui.settings`, and `ui.statusBar`, using `useHost()`, `usePluginConfig()`, and semantic Tailwind tokens.
4. **Sidecar Backend (JSON-RPC 2.0)** — Attach a process written in any language (Rust, Go, Python, .NET, Node/Bun) communicating over newline-delimited JSON-RPC 2.0 stdio via `host.sidecar.start(...)`.

## Plugin Lifecycle

A plugin exports a [`DevHubPlugin`](/api/interfaces/DevHubPlugin) object (optionally wrapped with [`definePlugin`](/api/functions/definePlugin) for strict TypeScript checking):

```ts
import { definePlugin } from "@djoot-dev/all-the-things-sdk";

export default definePlugin({
  manifest: {
    id: "hello",
    name: "Hello",
    version: "0.1.0",
    icon: "puzzle",
    capabilities: ["ui"],
    contributes: {
      homeCard: true,
      commands: [{ id: "greet", title: "Hello: Greet" }],
    },
  },

  activate(host) {
    host.ui.setHomeCard({
      badge: { label: "Ready", tone: "ok" },
      summary: "Hello from a minimal plugin.",
    });
    host.ui.registerCommand("greet", () => {
      host.ui.notify({ level: "info", title: "Hi there!" });
    });
  },

  deactivate() {
    // Optional custom teardown.
  },
});
```

### Automatic Cleanup & Fault Isolation

- `activate(host)` receives a scoped [`HostAPI`](/api/interfaces/HostAPI) bound to your `manifest.id`.
- All event subscriptions, file watchers, commands, cross-plugin actions, spawned processes, PTYs, and sidecars created through `host` are **automatically cleaned up** when the plugin is deactivated or reloaded.
- Errors thrown during load, activation, or runtime are caught and isolated to an error card on the Home Hub with a **Reload** action—they never crash the host shell or other plugins.
