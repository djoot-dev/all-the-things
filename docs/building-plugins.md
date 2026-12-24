# Building Plugins

Every feature in **All the Things** is a plugin conforming to `@all-the-things/plugin-sdk`. Plugins never import host internals or other plugins directly.

## Quick Start

Scaffold a new zero-build workspace plugin (hot-reloads automatically on save):

```bash
bun run new-plugin my-tool --workspace
```

Or scaffold an in-repo built-in plugin:

```bash
bun run new-plugin my-tool
```

Then register it in `apps/desktop/package.json` and `apps/desktop/src/main.ts`, and run `bun install`.

## Four Levels of Complexity

### 1. Headless / Declarative Card & Full View (no Vue or build step needed)

Use `host.ui.setHomeCard(...)` for a Home Hub card and `host.ui.setView(...)` for a full themed page with key-value grids, searchable lists, tables, code/log blocks, and text sections.

```ts
import { definePlugin } from "@all-the-things/plugin-sdk";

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
      summary: "Zero Vue required for simple status cards and commands.",
      actions: [
        {
          id: "greet",
          label: "Say Hi",
          onClick: () => host.ui.notify({ level: "info", title: "Hi there!" }),
        },
      ],
    });
  },
});
```

### 2. Full View (Vue 3 + semantic theme tokens)

Add `ui.view` to your plugin definition and call `useHost()` directly inside any mounted plugin component—no module-level host refs required:

```vue
<script setup lang="ts">
import { useHost, usePluginConfig } from "@all-the-things/plugin-sdk";

const host = useHost();
const { config } = usePluginConfig(host, { greeting: "Hello" });
</script>
```

Use semantic Tailwind tokens (`bg-surface-base`, `bg-surface-elevated`, `border-border-subtle`, `text-text-primary`, `text-text-muted`, `text-accent`, `text-status-ok`, `text-status-warn`, `text-status-error`, `bg-term-bg`, `text-term-fg`) so your UI automatically matches `dark`, `midnight`, and `light` themes.

### 3. Custom Card Body & Utilities

- `ui.homeCard`: optional custom inner body rendered inside the shell-owned Home Hub card frame (only use when declarative `setHomeCard` isn't enough).
- `resolvePath(host, relativePath)`: cross-platform path joining against `host.workspace.path`.
- `stripAnsi(text)`: removes ANSI escape codes from process output.
- `createMockHost(overrides?)` (also exported from `@all-the-things/plugin-sdk/testing`): in-memory `HostAPI` for unit-testing plugin logic outside Tauri.

## Capabilities

Declare only the namespaces your plugin needs in `manifest.capabilities`:

`process` · `pty` · `fs` · `net` · `events` · `storage` · `secrets` · `ui` · `plugins`

All subscriptions, commands, processes, and PTYs registered through `host` are automatically disposed when the plugin is deactivated or reloaded.

## External Plugins (No Rebuild Required)

You can drop standalone plugins into either:

- **OS app data `plugins/` directory** — personal plugins available in every workspace (`%APPDATA%\dev.allthethings.app\plugins` on Windows, `~/Library/Application Support/dev.allthethings.app/plugins` on macOS, `~/.local/share/dev.allthethings.app/plugins` on Linux)
- `<workspace>/.all-the-things/plugins/<id>/` — optional workspace-local plugins placed alongside `all-the-things.yaml` *(overrides personal plugins with the same `id`)*

Each folder only needs `manifest.json` and an ES module entry (`index.js` by default, or `manifest.entry`):

```json
{
  "id": "team-links",
  "name": "Team Links",
  "version": "0.1.0",
  "icon": "puzzle",
  "capabilities": ["ui"],
  "contributes": {
    "homeCard": true,
    "commands": [{ "id": "open-docs", "title": "Team Links: Open Docs" }]
  }
}
```

```js
export default {
  activate(host) {
    host.ui.setHomeCard({
      badge: { label: "Team", tone: "neutral" },
      summary: "Quick shortcuts for your repo.",
      actions: [
        {
          id: "open-docs",
          label: "Open Docs",
          onClick: () => host.ui.openExternal("https://example.com/docs"),
        },
      ],
    });
    host.ui.registerCommand("open-docs", () =>
      host.ui.openExternal("https://example.com/docs"),
    );
  },
};
```

No fork, Rust toolchain, or desktop app rebuild required—broken plugins are isolated to an error card on the Home Hub with a **Reload** button.
