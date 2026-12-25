# Host Capabilities

Every plugin declares an explicit allowlist of [`Capability`](/api/type-aliases/Capability) values in `manifest.capabilities`. Attempting to use an undeclared namespace fails cleanly with a capability error.

| Capability | HostAPI Namespace | Privileged? | Purpose |
| --- | --- | --- | --- |
| `process` | `host.process` | Yes | Spawn, stream, list, and kill managed child processes |
| `pty` | `host.pty` | Yes | Interactive pseudo-terminal sessions (`portable-pty`) |
| `sidecar` | `host.sidecar` | Yes | Newline-delimited JSON-RPC 2.0 stdio sidecar processes |
| `fs` | `host.fs` | Yes | Workspace-scoped file I/O and file watching |
| `net` | `host.net` | Yes | Local port probing and free port allocation |
| `secrets` | `host.secrets` | Yes | OS keychain-backed credential storage |
| `events` | `host.events` | No | In-process pub/sub event bus |
| `storage` | `host.storage` | No | Plugin-scoped persistent key-value storage |
| `ui` | `host.ui` | No | Navigation, toasts, commands, theme, declarative UI |
| `plugins` | `host.plugins` | No | Register & invoke cross-plugin actions |

`host.config` and `host.workspace` are always available to every plugin.

## Processes (`host.process`)

Spawn managed child processes with recursive process-tree cleanup on `kill()`, plugin reload, or app exit:

```ts
import { resolvePath, stripAnsi } from "@djoot-dev/all-the-things-sdk";

const proc = await host.process.spawn({
  command: "bun",
  args: ["run", "test"],
  cwd: resolvePath(host, "packages/core"),
  label: "Core Tests",
});

proc.onStdout((chunk) => console.log(stripAnsi(chunk)));
proc.onStderr((chunk) => console.error(stripAnsi(chunk)));
proc.onExit((code) => console.log("Exited with", code));
```

## Interactive Terminals (`host.pty`)

Create real PTY sessions (ConPTY on Windows, native PTY on Unix) with a bounded scrollback buffer preserved across tab switches:

```ts
const session = await host.pty.create({
  cols: 120,
  rows: 30,
  cwd: host.workspace.path,
  label: "Dev Shell",
});

session.onData((data) => term.write(data));
session.write("ls -la\r");
```

## Filesystem (`host.fs`)

Read, write, list, and watch files in the workspace. Use [`resolvePath`](/api/functions/resolvePath) to safely join relative paths onto `host.workspace.path` across Windows and Unix:

```ts
const pkgPath = resolvePath(host, "package.json");
if (await host.fs.exists(pkgPath)) {
  const raw = await host.fs.readText(pkgPath);
  // ...
}

const unwatch = host.fs.watch(pkgPath, (event) => {
  if (event.kind === "modify") {
    // reload
  }
});
```

## Networking (`host.net`)

```ts
const busy = await host.net.isPortOpen(5173);
const freePort = await host.net.findFreePort(5173);
```

## Events & Cross-Plugin Actions (`host.events`, `host.plugins`)

Plugins communicate without importing each other:

```ts
// Pub/sub events
host.events.emit("my-plugin:ready", { port: 8080 });
host.events.on("services:changed", (payload) => { /* ... */ });

// Request/response actions
host.plugins.registerAction("ping", async () => ({ ok: true }));

if (host.plugins.isInstalled("terminals")) {
  await host.plugins.invoke("terminals", "open", {
    title: "Container Shell",
    command: "docker",
    args: ["exec", "-it", containerId, "/bin/sh"],
  });
}
```

## Config, Storage & Secrets

- **`host.config`**: Reads/writes `plugins.<pluginId>` in the workspace YAML config. Declare `manifest.configSchema` (JSON Schema) for validation and editor autocomplete.
- **`host.storage`**: Plugin-scoped persistent JSON key-value store for UI state or caches.
- **`host.secrets`**: OS keychain-backed storage for tokens and credentials (never stored in YAML).
