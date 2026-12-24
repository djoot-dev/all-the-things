# Sidecar Backends

When a plugin needs heavy background processing, native libraries, or a non-JavaScript runtime (Rust, Go, Python, .NET, etc.), it can launch a **JSON-RPC 2.0 stdio sidecar** using the `sidecar` capability without modifying the Tauri Rust core.

## Declaring the Capability

Add `"sidecar"` to `manifest.capabilities` (and optionally document the binary under `manifest.sidecar`):

```ts
export default definePlugin({
  manifest: {
    id: "db-inspector",
    name: "DB Inspector",
    version: "0.1.0",
    capabilities: ["sidecar", "ui"],
    sidecar: {
      command: "python3",
      args: ["sidecar.py"],
    },
  },
  // ...
});
```

## Starting and Communicating with a Sidecar

Call `host.sidecar.start(opts)` to spawn the process and get a [`SidecarHandle`](/api/interfaces/SidecarHandle):

```ts
const sidecar = await host.sidecar.start({
  command: "python3",
  args: ["sidecar.py"],
  cwd: host.workspace.path,
});

// Listen for server-initiated notifications
sidecar.onNotification((method, params) => {
  if (method === "status/update") {
    host.ui.setHomeCard({ summary: String(params) });
  }
});

// Send a JSON-RPC 2.0 request (with optional timeoutMs)
const tables = await sidecar.request<string[]>("db/listTables", { schema: "public" }, 5000);

// Send a one-way notification (no response expected)
await sidecar.notify("db/refresh");

// Handle unexpected exit
sidecar.onExit((code) => {
  host.ui.notify({ level: "warn", title: `Sidecar exited (${code})` });
});
```

## Wire Protocol

Sidecars communicate using **newline-delimited JSON-RPC 2.0** over `stdin` / `stdout`:

- **Host → Sidecar request:**
  ```json
  {"jsonrpc":"2.0","id":1,"method":"db/listTables","params":{"schema":"public"}}
  ```
- **Sidecar → Host response:**
  ```json
  {"jsonrpc":"2.0","id":1,"result":["users","sessions"]}
  ```
- **Sidecar → Host error:**
  ```json
  {"jsonrpc":"2.0","id":1,"error":{"code":-32000,"message":"Connection refused"}}
  ```
- **Bidirectional notification (no `id`):**
  ```json
  {"jsonrpc":"2.0","method":"status/update","params":{"connected":true}}
  ```

Write diagnostic logs to `stderr` so `stdout` stays strictly valid newline-delimited JSON.

## Lifecycle

Sidecars are tracked by the host runtime and automatically stopped (along with their child process tree) when the plugin is deactivated, reloaded, or when the application exits.
