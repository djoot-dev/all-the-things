import { describe, expect, test } from "bun:test";
import type { DevHubPlugin, PluginManifest } from "@djoot-dev/all-the-things-sdk";
import { CommandRegistry } from "../src/core/command-registry";
import { EventBus } from "../src/core/event-bus";
import { createScopedHost, type HostContext } from "../src/core/host-api";
import { PluginRegistry } from "../src/core/plugin-registry";
import {
  buildEffectiveRegistries,
  isNewerVersion,
  OFFICIAL_PLUGIN_REGISTRY_URL,
} from "../src/core/plugin-catalog";
import { buildWorkspaceJsonSchema } from "../src/core/workspace-schema";

function makeContext(overrides: Partial<HostContext> = {}): HostContext {
  return {
    workspace: { path: "/tmp/workspace", name: "workspace", platform: "macos" },
    eventBus: new EventBus(),
    commands: new CommandRegistry(),
    actions: new Map(),
    isPluginInstalled: () => false,
    navigate: () => {},
    notify: () => {},
    getTheme: () => "sage",
    onThemeChange: () => () => {},
    setHomeCard: () => {},
    setDeclarativeView: () => {},
    ...overrides,
  };
}

describe("EventBus", () => {
  test("delivers events to subscribers and isolates listener errors", () => {
    const bus = new EventBus();
    const received: string[] = [];

    bus.on<string>("ping", () => {
      throw new Error("boom");
    });
    const unsub = bus.on<string>("ping", (msg) => received.push(msg));

    bus.emit("ping", "first");
    unsub();
    bus.emit("ping", "second");

    expect(received).toEqual(["first"]);
  });
});

describe("CommandRegistry", () => {
  test("registers, executes, and unregisters commands safely", async () => {
    const registry = new CommandRegistry();
    let count = 0;

    const unsub = registry.register({
      id: "demo:run",
      pluginId: "demo",
      title: "Demo: Run",
      handler: () => {
        count += 1;
      },
    });

    expect(registry.list()).toHaveLength(1);
    await registry.execute("demo:run");
    expect(count).toBe(1);

    unsub();
    expect(registry.list()).toHaveLength(0);
    await registry.execute("demo:run");
    expect(count).toBe(1);
  });
});

describe("createScopedHost", () => {
  test("enforces declared capabilities for secrets, fs, events, and plugins", async () => {
    const manifest: PluginManifest = {
      id: "restricted",
      name: "Restricted",
      version: "0.1.0",
      capabilities: [],
    };
    const { api } = createScopedHost(manifest, makeContext());

    await expect(api.secrets.get("api_key")).rejects.toThrow(/secrets/);
    await expect(api.secrets.set("api_key", "val")).rejects.toThrow(/secrets/);
    await expect(api.secrets.delete("api_key")).rejects.toThrow(/secrets/);
    expect(() => api.fs.watch("/tmp", () => {})).toThrow(/fs/);
    expect(() => api.events.emit("topic", 1)).toThrow(/events/);
    expect(() => api.plugins.registerAction("act", async () => 1)).toThrow(/plugins/);
  });

  test("disposes event subscriptions, commands, and actions on unload", async () => {
    const ctx = makeContext();
    const manifest: PluginManifest = {
      id: "clean",
      name: "Clean",
      version: "0.1.0",
      capabilities: ["events", "plugins", "ui", "fs"],
    };
    const scoped = createScopedHost(manifest, ctx);

    let hits = 0;
    scoped.api.events.on("evt", () => {
      hits += 1;
    });
    scoped.api.plugins.registerAction("ping", async () => "pong");
    scoped.api.ui.registerCommand("hello", () => {});
    scoped.api.fs.watch("/tmp", () => {});

    expect(ctx.commands.list()).toHaveLength(1);
    expect(await scoped.api.plugins.invoke<string>("clean", "ping")).toBe("pong");
    ctx.eventBus.emit("evt", null);
    expect(hits).toBe(1);

    await scoped.dispose();

    expect(ctx.commands.list()).toHaveLength(0);
    await expect(scoped.api.plugins.invoke("clean", "ping")).rejects.toThrow(/not registered/);
    ctx.eventBus.emit("evt", null);
    expect(hits).toBe(1);
  });
});

describe("PluginRegistry", () => {
  test("isolates activation failures and cleans up resources", async () => {
    const ctx = makeContext();
    const registry = new PluginRegistry(ctx);

    const broken: DevHubPlugin = {
      manifest: {
        id: "broken",
        name: "Broken",
        version: "0.1.0",
        capabilities: ["ui"],
      },
      activate(host) {
        host.ui.registerCommand("leaky", () => {});
        throw new Error("activation failed");
      },
    };

    const healthy: DevHubPlugin = {
      manifest: {
        id: "healthy",
        name: "Healthy",
        version: "0.1.0",
        capabilities: ["ui"],
        contributes: { sidebar: { label: "Healthy", icon: "box" } },
      },
      activate() {},
    };

    await registry.register(broken);
    await registry.register(healthy);

    expect(registry.records.get("broken")?.status).toBe("error");
    expect(registry.records.get("broken")?.error).toBe("activation failed");
    expect(ctx.commands.list()).toHaveLength(0);

    expect(registry.records.get("healthy")?.status).toBe("active");
    expect(registry.sidebarItems().map((r) => r.manifest.id)).toEqual(["healthy"]);
  });

  test("respects custom plugin ordering and supports replace hot-reload", async () => {
    const ctx = makeContext();
    const registry = new PluginRegistry(ctx, { getPluginOrder: () => ["b", "a"] });

    let versionSeen = "";
    await registry.register({
      manifest: { id: "a", name: "A", version: "1.0.0", capabilities: [] },
      activate() {
        versionSeen = "1.0.0";
      },
    });
    await registry.register({
      manifest: { id: "b", name: "B", version: "1.0.0", capabilities: [] },
      activate() {},
    });

    expect(registry.list().map((r) => r.manifest.id)).toEqual(["b", "a"]);

    await registry.replace({
      manifest: { id: "a", name: "A", version: "2.0.0", capabilities: [] },
      activate() {
        versionSeen = "2.0.0";
      },
    });

    expect(versionSeen).toBe("2.0.0");
    expect(registry.records.get("a")?.manifest.version).toBe("2.0.0");
  });

  test("unregisters a plugin, calls deactivate, and disposes its resources", async () => {
    const ctx = makeContext();
    const registry = new PluginRegistry(ctx);
    let deactivated = false;

    await registry.register(
      {
        manifest: { id: "ext", name: "Ext", version: "1.0.0", capabilities: ["ui"] },
        activate(host) {
          host.ui.registerCommand("ping", () => {});
        },
        deactivate() {
          deactivated = true;
        },
      },
      {
        external: {
          id: "ext",
          manifest: { id: "ext", name: "Ext", version: "1.0.0", capabilities: ["ui"] },
          entryPath: "/tmp/ext/index.js",
          dirPath: "/tmp/ext",
          scope: "user",
          managed: true,
          source: "github:acme/ext",
        },
      },
    );

    expect(registry.has("ext")).toBe(true);
    expect(registry.records.get("ext")?.external?.managed).toBe(true);
    expect(ctx.commands.list()).toHaveLength(1);

    await registry.unregister("ext");

    expect(deactivated).toBe(true);
    expect(registry.has("ext")).toBe(false);
    expect(ctx.commands.list()).toHaveLength(0);
  });
});

describe("buildWorkspaceJsonSchema", () => {
  test("merges plugin configSchemas and lists plugin IDs as examples", () => {
    const manifests: PluginManifest[] = [
      {
        id: "services",
        name: "Services",
        version: "0.2.0",
        description: "Run local services",
        capabilities: ["process"],
        configSchema: {
          type: "object",
          properties: { groups: { type: "array" } },
        },
      },
      {
        id: "alpha",
        name: "Alpha",
        version: "0.1.0",
        capabilities: [],
      },
    ];

    const schema = buildWorkspaceJsonSchema(manifests) as Record<string, any>;
    expect(schema.properties.enabledPlugins.items.examples).toEqual(["alpha", "services"]);
    expect(schema.properties.plugins.properties.services.properties.groups).toEqual({
      type: "array",
    });
    expect(schema.properties.plugins.properties.alpha.additionalProperties).toBe(true);
  });
});

describe("plugin-catalog", () => {
  test("compares semver strings for update availability", () => {
    expect(isNewerVersion("0.2.0", "0.1.0")).toBe(true);
    expect(isNewerVersion("v1.0.0", "0.9.9")).toBe(true);
    expect(isNewerVersion("1.2.3", "1.2.3")).toBe(false);
    expect(isNewerVersion("1.2.2", "1.2.3")).toBe(false);
    expect(isNewerVersion("invalid", "1.0.0")).toBe(false);
  });

  test("deduplicates official, workspace, and user registries", () => {
    const list = buildEffectiveRegistries(
      [
        { name: "Team", url: "https://team.example/plugins.json" },
        { name: "Dup Official", url: OFFICIAL_PLUGIN_REGISTRY_URL },
      ],
      [
        { name: "Personal", url: "https://me.example/plugins.json" },
        { name: "Dup Team", url: "https://team.example/plugins.json" },
      ],
    );
    expect(list.map((r) => r.url)).toEqual([
      OFFICIAL_PLUGIN_REGISTRY_URL,
      "https://team.example/plugins.json",
      "https://me.example/plugins.json",
    ]);
    expect(list.map((r) => r.origin)).toEqual(["official", "workspace", "user"]);
  });
});
