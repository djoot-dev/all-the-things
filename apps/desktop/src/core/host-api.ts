import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  Capability,
  DeclarativeViewState,
  FsDirEntry,
  FsWatchEvent,
  HomeCardState,
  HostAPI,
  NotifyOptions,
  PluginManifest,
  ProcessHandle,
  ProcessInfo,
  PtyOptions,
  PtySession,
  PtySessionInfo,
  SidecarHandle,
  SidecarOptions,
  SpawnOptions,
  Unsubscribe,
  WorkspaceInfo,
} from "@djoot-dev/all-the-things-sdk";
import type { EventBus } from "./event-bus";
import type { CommandRegistry } from "./command-registry";

export interface HostContext {
  workspace: WorkspaceInfo;
  eventBus: EventBus;
  commands: CommandRegistry;
  actions: Map<string, (args?: unknown) => Promise<unknown>>;
  isPluginInstalled: (pluginId: string) => boolean;
  navigate: (pluginId: string, subPath?: string) => void;
  notify: (pluginId: string, opts: NotifyOptions) => void;
  getTheme: () => string;
  onThemeChange: (cb: (theme: string) => void) => Unsubscribe;
  setHomeCard: (pluginId: string, state: HomeCardState | null) => void;
  setDeclarativeView: (pluginId: string, state: DeclarativeViewState | null) => void;
}

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface ScopedHost {
  api: HostAPI;
  dispose(): Promise<void>;
}

function assertCapability(manifest: PluginManifest, capability: Capability): void {
  if (!manifest.capabilities.includes(capability)) {
    throw new Error(
      `Plugin "${manifest.id}" requested "${capability}" without declaring it in manifest.capabilities.`,
    );
  }
}

/** Creates a plugin-scoped HostAPI whose subscriptions and spawned resources are disposed on unload. */
export function createScopedHost(manifest: PluginManifest, ctx: HostContext): ScopedHost {
  const disposables: Array<() => void | Promise<void>> = [];
  const activeProcesses = new Set<string>();
  const activePtys = new Map<string, PtySession>();
  const activePtyInfos = new Map<string, PtySessionInfo>();
  const activeSidecars = new Set<string>();
  const activeWatches = new Set<string>();
  const track = <T extends Unsubscribe>(unsub: T): T => {
    disposables.push(unsub);
    return unsub;
  };

  const pluginId = manifest.id;
  const storageKey = (key: string) => `att:${pluginId}:${key}`;

  const api: HostAPI = {
    pluginId,
    workspace: ctx.workspace,

    process: {
      async spawn(opts: SpawnOptions): Promise<ProcessHandle> {
        assertCapability(manifest, "process");
        if (!isTauri()) {
          throw new Error("Process spawning requires the Tauri desktop runtime.");
        }
        const id = await invoke<string>("process_spawn", {
          req: {
            plugin_id: pluginId,
            command: opts.command,
            args: opts.args ?? [],
            cwd: opts.cwd ?? ctx.workspace.path,
            env: opts.env ?? {},
            label: opts.label,
          },
        });
        activeProcesses.add(id);

        return {
          id,
          onStdout(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; stream: string; chunk: string }>("process:output", (e) => {
              if (e.payload.id === id && e.payload.stream === "stdout") cb(e.payload.chunk);
            }).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          onStderr(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; stream: string; chunk: string }>("process:output", (e) => {
              if (e.payload.id === id && e.payload.stream === "stderr") cb(e.payload.chunk);
            }).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          onExit(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; code: number | null }>("process:exit", (e) => {
              if (e.payload.id === id) {
                activeProcesses.delete(id);
                cb(e.payload.code);
              }
            }).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          async write(data: string) {
            await invoke("process_write", { id, data });
          },
          async kill() {
            activeProcesses.delete(id);
            await invoke("process_kill", { id });
          },
        };
      },

      async list(): Promise<ProcessInfo[]> {
        assertCapability(manifest, "process");
        if (!isTauri()) return [];
        return invoke<ProcessInfo[]>("process_list", { pluginId });
      },

      async kill(id: string): Promise<void> {
        assertCapability(manifest, "process");
        if (!isTauri()) return;
        activeProcesses.delete(id);
        await invoke("process_kill", { id });
      },
    },

    pty: {
      async create(opts: PtyOptions): Promise<PtySession> {
        assertCapability(manifest, "pty");
        if (!isTauri()) {
          throw new Error("PTY sessions require the Tauri desktop runtime.");
        }
        const info = await invoke<PtySessionInfo>("pty_create", {
          req: {
            plugin_id: pluginId,
            command: opts.command ?? null,
            args: opts.args ?? [],
            cwd: opts.cwd ?? ctx.workspace.path,
            env: opts.env ?? {},
            label: opts.label,
            cols: opts.cols ?? 100,
            rows: opts.rows ?? 30,
          },
        });

        const session: PtySession = {
          id: info.id,
          command: info.command,
          write(data: string) {
            void invoke("pty_write", { id: info.id, data });
          },
          resize(cols: number, rows: number) {
            void invoke("pty_resize", { id: info.id, cols, rows });
          },
          async getBuffer() {
            return invoke<string>("pty_get_buffer", { id: info.id });
          },
          onData(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; data: string }>("pty:data", (e) => {
              if (e.payload.id === info.id) cb(e.payload.data);
            }).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          onExit(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; code: number | null }>("pty:exit", (e) => {
              if (e.payload.id === info.id) {
                const existing = activePtyInfos.get(info.id);
                if (existing) existing.running = false;
                cb(e.payload.code);
              }
            }).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          kill() {
            activePtys.delete(info.id);
            activePtyInfos.delete(info.id);
            void invoke("pty_kill", { id: info.id });
          },
        };

        activePtys.set(info.id, session);
        activePtyInfos.set(info.id, { ...info });
        return session;
      },

      get(sessionId: string): PtySession | undefined {
        return activePtys.get(sessionId);
      },

      list(): PtySessionInfo[] {
        return Array.from(activePtyInfos.values()).map((info) => ({ ...info }));
      },
    },

    sidecar: {
      async start(opts: SidecarOptions): Promise<SidecarHandle> {
        assertCapability(manifest, "sidecar");
        if (!isTauri()) {
          throw new Error("Sidecar processes require the Tauri desktop runtime.");
        }
        const id = await invoke<string>("sidecar_start", {
          req: {
            plugin_id: pluginId,
            command: opts.command,
            args: opts.args ?? [],
            cwd: opts.cwd ?? ctx.workspace.path,
            env: opts.env ?? {},
          },
        });
        activeSidecars.add(id);

        return {
          id,
          async request<T = unknown>(method: string, params?: unknown, timeoutMs?: number) {
            return invoke<T>("sidecar_request", {
              id,
              method,
              params: params ?? null,
              timeoutMs: timeoutMs ?? null,
            });
          },
          async notify(method: string, params?: unknown) {
            await invoke("sidecar_notify", {
              id,
              method,
              params: params ?? null,
            });
          },
          onNotification(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; method: string; params: unknown }>(
              "sidecar:notification",
              (e) => {
                if (e.payload.id === id) cb(e.payload.method, e.payload.params);
              },
            ).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          onExit(cb) {
            let unlisten: Unsubscribe | undefined;
            let disposed = false;
            listen<{ id: string; code: number | null }>("sidecar:exit", (e) => {
              if (e.payload.id === id) {
                activeSidecars.delete(id);
                cb(e.payload.code);
              }
            }).then((fn) => {
              if (disposed) fn();
              else unlisten = fn;
            });
            return track(() => {
              disposed = true;
              unlisten?.();
            });
          },
          async stop() {
            activeSidecars.delete(id);
            await invoke("sidecar_stop", { id });
          },
        };
      },
    },

    fs: {
      async readText(path: string) {
        assertCapability(manifest, "fs");
        if (!isTauri()) throw new Error("Filesystem access requires the Tauri desktop runtime.");
        return invoke<string>("fs_read_text", { path });
      },
      async writeText(path: string, content: string) {
        assertCapability(manifest, "fs");
        if (!isTauri()) throw new Error("Filesystem access requires the Tauri desktop runtime.");
        await invoke("fs_write_text", { path, content });
      },
      async exists(path: string) {
        assertCapability(manifest, "fs");
        if (!isTauri()) return false;
        return invoke<boolean>("fs_exists", { path });
      },
      async readDir(path: string) {
        assertCapability(manifest, "fs");
        if (!isTauri()) throw new Error("Filesystem access requires the Tauri desktop runtime.");
        return invoke<FsDirEntry[]>("fs_read_dir", { path });
      },
      watch(path: string, cb: (event: FsWatchEvent) => void) {
        assertCapability(manifest, "fs");
        if (!isTauri()) {
          return track(() => {});
        }

        let watchId: string | undefined;
        let unlisten: Unsubscribe | undefined;
        let disposed = false;

        const cleanup = () => {
          if (disposed) return;
          disposed = true;
          unlisten?.();
          unlisten = undefined;
          if (watchId) {
            const idToStop = watchId;
            watchId = undefined;
            activeWatches.delete(idToStop);
            void invoke("fs_unwatch", { id: idToStop }).catch(() => {});
          }
        };

        void (async () => {
          try {
            const fn = await listen<{ id: string; path: string; kind: FsWatchEvent["kind"] }>(
              "fs:watch",
              (e) => {
                if (watchId && e.payload.id === watchId) {
                  cb({ path: e.payload.path, kind: e.payload.kind });
                }
              },
            );
            if (disposed) {
              fn();
              return;
            }
            unlisten = fn;

            const id = await invoke<string>("fs_watch", { pluginId, path });
            if (disposed) {
              await invoke("fs_unwatch", { id }).catch(() => {});
              return;
            }
            watchId = id;
            activeWatches.add(id);
          } catch (err) {
            console.error(`[HostAPI] fs.watch failed for "${path}"`, err);
          }
        })();

        return track(cleanup);
      },
    },

    net: {
      async isPortOpen(port: number, host?: string) {
        assertCapability(manifest, "net");
        if (!isTauri()) return false;
        return invoke<boolean>("net_is_port_open", { port, host });
      },
      async findFreePort(start?: number) {
        assertCapability(manifest, "net");
        if (!isTauri()) return start ?? 0;
        return invoke<number>("net_find_free_port", { start });
      },
    },

    events: {
      emit<T = unknown>(topic: string, payload: T) {
        assertCapability(manifest, "events");
        ctx.eventBus.emit(topic, payload);
      },
      on<T = unknown>(topic: string, cb: (payload: T) => void) {
        assertCapability(manifest, "events");
        return track(ctx.eventBus.on(topic, cb));
      },
    },

    plugins: {
      registerAction(name: string, handler: (args?: unknown) => Promise<unknown>) {
        assertCapability(manifest, "plugins");
        const key = `${pluginId}:${name}`;
        ctx.actions.set(key, handler);
        return track(() => {
          if (ctx.actions.get(key) === handler) {
            ctx.actions.delete(key);
          }
        });
      },
      async invoke<T = unknown>(targetPluginId: string, action: string, args?: unknown) {
        assertCapability(manifest, "plugins");
        const handler = ctx.actions.get(`${targetPluginId}:${action}`);
        if (!handler) {
          throw new Error(`Action "${targetPluginId}:${action}" is not registered.`);
        }
        return (await handler(args)) as T;
      },
      isInstalled(targetPluginId: string) {
        return ctx.isPluginInstalled(targetPluginId);
      },
    },

    config: {
      async get<T = unknown>() {
        if (!isTauri()) return undefined;
        const val = await invoke<T | null>("config_get_plugin", { pluginId });
        return val ?? undefined;
      },
      async set<T = unknown>(next: T) {
        if (!isTauri()) return;
        await invoke("config_set_plugin", { pluginId, value: next });
        ctx.eventBus.emit(`config:${pluginId}:changed`, next);
      },
      onChange<T = unknown>(cb: (next: T) => void) {
        return track(ctx.eventBus.on(`config:${pluginId}:changed`, cb));
      },
    },

    storage: {
      async get<T = unknown>(key: string) {
        assertCapability(manifest, "storage");
        const raw = localStorage.getItem(storageKey(key));
        return raw ? (JSON.parse(raw) as T) : null;
      },
      async set<T = unknown>(key: string, value: T) {
        assertCapability(manifest, "storage");
        localStorage.setItem(storageKey(key), JSON.stringify(value));
      },
    },

    secrets: {
      async get(key: string) {
        assertCapability(manifest, "secrets");
        if (!isTauri()) return null;
        const val = await invoke<string | null>("secrets_get", { pluginId, key });
        return val ?? null;
      },
      async set(key: string, value: string) {
        assertCapability(manifest, "secrets");
        if (!isTauri()) {
          throw new Error("Secrets storage requires the Tauri desktop runtime.");
        }
        await invoke("secrets_set", { pluginId, key, value });
      },
      async delete(key: string) {
        assertCapability(manifest, "secrets");
        if (!isTauri()) return;
        await invoke("secrets_delete", { pluginId, key });
      },
    },

    ui: {
      navigate(targetPluginId: string, subPath?: string) {
        assertCapability(manifest, "ui");
        ctx.navigate(targetPluginId, subPath);
      },
      notify(opts: NotifyOptions) {
        assertCapability(manifest, "ui");
        ctx.notify(pluginId, opts);
      },
      async openExternal(urlOrPath: string) {
        assertCapability(manifest, "ui");
        if (isTauri()) {
          await openUrl(urlOrPath);
        } else {
          window.open(urlOrPath, "_blank", "noopener,noreferrer");
        }
      },
      registerCommand(id: string, handler: () => void | Promise<void>) {
        assertCapability(manifest, "ui");
        const meta = manifest.contributes?.commands?.find((c) => c.id === id);
        return track(
          ctx.commands.register({
            id: `${pluginId}:${id}`,
            pluginId,
            title: meta?.title ?? `${manifest.name}: ${id}`,
            shortcut: meta?.shortcut,
            handler,
          }),
        );
      },
      getTheme() {
        return ctx.getTheme();
      },
      onThemeChange(cb: (theme: string) => void) {
        return track(ctx.onThemeChange(cb));
      },
      setHomeCard(state: HomeCardState | null) {
        ctx.setHomeCard(pluginId, state);
      },
      setView(state: DeclarativeViewState | null) {
        ctx.setDeclarativeView(pluginId, state);
      },
    },
  };

  return {
    api,
    async dispose() {
      for (const id of activeProcesses) {
        if (isTauri()) {
          await invoke("process_kill", { id }).catch(() => {});
        }
      }
      activeProcesses.clear();
      for (const session of activePtys.values()) {
        session.kill();
      }
      activePtys.clear();
      activePtyInfos.clear();
      for (const id of activeSidecars) {
        if (isTauri()) {
          await invoke("sidecar_stop", { id }).catch(() => {});
        }
      }
      activeSidecars.clear();
      for (const id of activeWatches) {
        if (isTauri()) {
          await invoke("fs_unwatch", { id }).catch(() => {});
        }
      }
      activeWatches.clear();
      while (disposables.length > 0) {
        const fn = disposables.pop();
        try {
          await fn?.();
        } catch (err) {
          console.error(`[HostAPI] cleanup error for "${pluginId}"`, err);
        }
      }
    },
  };
}
