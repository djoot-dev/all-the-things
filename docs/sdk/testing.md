# Testing Plugins

`@djoot-dev/all-the-things-sdk` ships an in-memory [`createMockHost`](/api/functions/createMockHost) helper (exported from both `@djoot-dev/all-the-things-sdk` and `@djoot-dev/all-the-things-sdk/testing`) so you can unit-test plugin activation, commands, config reactions, and cross-plugin actions with `bun test`—no Tauri runtime required.

## Basic Example

```ts
import { describe, expect, it, mock } from "bun:test";
import { createMockHost } from "@djoot-dev/all-the-things-sdk/testing";
import myPlugin from "./index";

describe("myPlugin", () => {
  it("sets initial home card state on activate", async () => {
    const setHomeCard = mock(() => {});
    const base = createMockHost();
    const host = createMockHost({
      pluginId: myPlugin.manifest.id,
      ui: {
        ...base.ui,
        setHomeCard,
      },
    });

    await myPlugin.activate(host);

    expect(setHomeCard).toHaveBeenCalledTimes(1);
  });
});
```

## Testing Config, Storage, Secrets & Events

`createMockHost()` includes working in-memory implementations for:

- `host.config.get` / `host.config.set`
- `host.storage.get` / `host.storage.set`
- `host.secrets.get` / `host.secrets.set` / `host.secrets.delete`
- `host.events.emit` / `host.events.on`
- `host.plugins.registerAction` / `host.plugins.invoke`

You can override any namespace (such as `fs` or `process`) to simulate files, stdout streams, or exit codes:

```ts
const base = createMockHost();
const host = createMockHost({
  fs: {
    ...base.fs,
    exists: async () => true,
    readText: async () => JSON.stringify({ scripts: { dev: "vite" } }),
  },
});
```
