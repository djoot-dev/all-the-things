# Vue 3 Plugins & Theming

When declarative UI isn't enough—for example, interactive terminals, diff viewers, or custom layouts—provide lazy-loaded Vue 3 components via `ui` in your plugin definition.

## UI Contribution Slots

[`PluginUIContributions`](/api/interfaces/PluginUIContributions) supports four optional lazy-loaded slots:

```ts
export default definePlugin({
  manifest: { /* ... */ },
  activate(host) { /* ... */ },
  ui: {
    homeCard: () => import("./ui/HomeCard.vue"),   // Custom inner body for Home Hub card
    view: () => import("./ui/MainView.vue"),       // Full-page sidebar view
    settings: () => import("./ui/Settings.vue"),   // Plugin settings panel
    statusBar: () => import("./ui/StatusBar.vue"), // Compact status bar widget
  },
});
```

::: tip Prefer declarative Home Cards when possible
Only provide `ui.homeCard` when `host.ui.setHomeCard(...)` isn't sufficient. The shell always owns the outer card frame so the Home Hub stays visually consistent.
:::

## Composables

The host shell automatically provides your plugin's scoped `HostAPI` via Vue's dependency injection (`HOST_KEY`) around every mounted plugin component.

### `useHost()`

Access `HostAPI` directly inside `<script setup>` without storing module-level globals:

```vue
<script setup lang="ts">
import { useHost } from "@djoot-dev/all-the-things-sdk";

const host = useHost();

function openDocs() {
  void host.ui.openExternal("https://example.com");
}
</script>
```

### `usePluginConfig(host, defaults)`

Reactive wrapper around `host.config` that loads initial configuration, stays synced with external edits to `all-the-things.yaml`, and cleans up its subscription automatically on scope dispose:

```vue
<script setup lang="ts">
import { useHost, usePluginConfig } from "@djoot-dev/all-the-things-sdk";

const host = useHost();
const { config, ready, save, reload } = usePluginConfig(host, {
  greeting: "Hello",
  autoRefresh: true,
});
</script>
```

## Theming Rules

Never hardcode hex or RGB colors in plugin UIs. Always use the semantic Tailwind v4 tokens so your plugin automatically adapts across `sage`, `obsidian`, `phosphor`, `paper`, and `cobalt`:

- **Surfaces:** `bg-surface-base`, `bg-surface-elevated`, `hover:bg-surface-hover`
- **Borders:** `border-border-subtle`
- **Text:** `text-text-primary`, `text-text-muted`
- **Accent:** `bg-accent`, `text-accent`, `text-accent-fg`
- **Status:** `text-status-ok`, `text-status-warn`, `text-status-error`
- **Terminal / Logs:** `bg-term-bg`, `text-term-fg`

If you render canvas/WebGL content (such as `xterm.js`), listen for theme changes via `host.ui.getTheme()` and `host.ui.onThemeChange(cb)`.

## External Vue Plugins (Shared Runtime Shims)

External plugins loaded from `.all-the-things/plugins/` or user app data do **not** need to bundle Vue or the SDK. When loading an external ES module, the host automatically rewrites bare imports of `"vue"` and `"@djoot-dev/all-the-things-sdk"` to point to the host's live runtime instances—ensuring Vue reactivity and `useHost()` injection work seamlessly across the boundary.
