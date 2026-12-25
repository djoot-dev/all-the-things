# @djoot-dev/all-the-things-sdk

Official TypeScript SDK for building plugins for **All the Things** — a modular, cross-platform desktop dev hub built with Tauri v2, Vue 3, and TypeScript.

## Installation

```bash
bun add @djoot-dev/all-the-things-sdk
# or
npm install @djoot-dev/all-the-things-sdk
```

`vue` (`^3.5.0`) is an optional peer dependency — only needed if your plugin uses custom Vue components or the Vue composables (`useHost`, `usePluginConfig`). Declarative plugins using `host.ui.setHomeCard` and `host.ui.setView` do not need Vue at all.

## Quick Example

```ts
import { definePlugin } from "@djoot-dev/all-the-things-sdk";

export default definePlugin({
  manifest: {
    id: "hello-world",
    name: "Hello World",
    version: "0.1.0",
    icon: "sparkles",
    capabilities: ["ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Hello World" },
    },
  },

  activate(host) {
    host.ui.setHomeCard({
      badge: { label: "Ready", tone: "ok" },
      summary: `Workspace: ${host.workspace.name}`,
      actions: [
        {
          id: "open",
          label: "Open",
          onClick: () => host.ui.navigate("hello-world"),
        },
      ],
    });
  },
});
```

## Bundling External Plugins

When bundling an external plugin (for example with Vite or esbuild), mark `@djoot-dev/all-the-things-sdk` and `vue` as external dependencies. The All the Things host runtime provides both modules at load time so your plugin shares the host's live Vue reactivity and SDK instance.

## Testing

Import `createMockHost` from `@djoot-dev/all-the-things-sdk/testing` (or the root entrypoint) to unit-test plugin logic outside Tauri:

```ts
import { createMockHost } from "@djoot-dev/all-the-things-sdk/testing";

const host = createMockHost({
  workspace: { name: "demo", path: "/tmp/demo", platform: "macos" },
});
```

## Documentation

See the [All the Things repository](https://github.com/djoot-dev/all-the-things) for full guides on capabilities, declarative UI, Vue views, sidecars, and workspace configuration.
