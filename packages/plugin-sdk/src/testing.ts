import type { HostAPI } from "./host-api.js";

const noop = () => {};

/** Creates an in-memory mock HostAPI suitable for unit-testing plugin logic outside Tauri. */
export function createMockHost(overrides: Partial<HostAPI> = {}): HostAPI {
  let theme = "sage";
  let storedConfig: unknown = undefined;
  const store = new Map<string, unknown>();
  const secrets = new Map<string, string>();
  const events = new Map<string, Set<(payload: unknown) => void>>();
  const actions = new Map<string, (args?: unknown) => Promise<unknown>>();
  const themeListeners = new Set<(next: string) => void>();

  const base: HostAPI = {
    pluginId: "mock-plugin",
    workspace: {
      name: "mock-workspace",
      path: "/workspace",
      platform: "linux",
    },
    process: {
      spawn: async () => ({
        id: "mock-proc",
        onStdout: () => noop,
        onStderr: () => noop,
        onExit: () => noop,
        write: async () => {},
        kill: async () => {},
      }),
      list: async () => [],
      kill: async () => {},
    },
    pty: {
      create: async (opts) => ({
        id: "mock-pty",
        command: opts.command ?? "/bin/sh",
        write: noop,
        resize: noop,
        getBuffer: async () => "",
        onData: () => noop,
        onExit: () => noop,
        kill: noop,
      }),
      get: () => undefined,
      list: () => [],
    },
    sidecar: {
      start: async () => ({
        id: "mock-sidecar",
        request: async <T = unknown>() => null as T,
        notify: async () => {},
        onNotification: () => noop,
        onExit: () => noop,
        stop: async () => {},
      }),
    },
    fs: {
      readText: async () => "",
      writeText: async () => {},
      exists: async () => false,
      readDir: async () => [],
      watch: () => noop,
    },
    net: {
      isPortOpen: async () => false,
      findFreePort: async (start = 3000) => start,
    },
    events: {
      emit(topic, payload) {
        events.get(topic)?.forEach((cb) => cb(payload));
      },
      on(topic, cb) {
        let bucket = events.get(topic);
        if (!bucket) {
          bucket = new Set();
          events.set(topic, bucket);
        }
        const listener = cb as (payload: unknown) => void;
        bucket.add(listener);
        return () => bucket?.delete(listener);
      },
    },
    plugins: {
      registerAction(name, handler) {
        actions.set(name, handler);
        return () => actions.delete(name);
      },
      async invoke<T = unknown>(pluginId: string, action: string, args?: unknown) {
        const fn = actions.get(`${pluginId}:${action}`) ?? actions.get(action);
        if (!fn) throw new Error(`Mock action "${pluginId}:${action}" not registered.`);
        return (await fn(args)) as T;
      },
      isInstalled: () => false,
    },
    config: {
      get: async <T = unknown>() => storedConfig as T | undefined,
      set: async (next) => {
        storedConfig = next;
      },
      onChange: () => noop,
    },
    storage: {
      get: async <T = unknown>(key: string) => (store.has(key) ? (store.get(key) as T) : null),
      set: async (key, value) => {
        store.set(key, value);
      },
    },
    secrets: {
      get: async (key) => secrets.get(key) ?? null,
      set: async (key, value) => {
        secrets.set(key, value);
      },
      delete: async (key) => {
        secrets.delete(key);
      },
    },
    ui: {
      navigate: noop,
      notify: noop,
      openExternal: async () => {},
      registerCommand: () => noop,
      getTheme: () => theme,
      onThemeChange(cb) {
        themeListeners.add(cb);
        return () => themeListeners.delete(cb);
      },
      setHomeCard: noop,
      setView: noop,
    },
  };

  return { ...base, ...overrides };
}
