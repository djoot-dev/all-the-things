import { markRaw, reactive, type Component } from "vue";
import type {
  DeclarativeViewState,
  DevHubPlugin,
  HomeCardState,
  HostAPI,
  PluginManifest,
} from "@djoot-dev/all-the-things-sdk";
import { createScopedHost, type HostContext, type ScopedHost } from "./host-api";
import type { DiscoveredPlugin } from "./external-plugins";

export type PluginStatus = "pending" | "active" | "error" | "disabled";

export interface LoadedPluginRecord {
  manifest: PluginManifest;
  status: PluginStatus;
  error?: string;
  host?: HostAPI;
  external?: DiscoveredPlugin;
  homeCardState?: HomeCardState;
  declarativeView?: DeclarativeViewState;
  homeCard?: Component;
  view?: Component;
  settings?: Component;
  statusBar?: Component;
}

export interface PluginRegistryOptions {
  /** Returns the host-owned plugin ID order used by list() and sidebarItems(). */
  getPluginOrder?: () => string[];
}

export class PluginRegistry {
  readonly records = reactive<Map<string, LoadedPluginRecord>>(new Map());
  private instances = new Map<string, DevHubPlugin>();
  private hosts = new Map<string, ScopedHost>();
  private ctx: HostContext;
  private getPluginOrder?: () => string[];

  constructor(ctx: HostContext, options?: PluginRegistryOptions) {
    this.ctx = ctx;
    this.getPluginOrder = options?.getPluginOrder;
  }

  has(pluginId: string): boolean {
    return this.records.has(pluginId);
  }

  list(): LoadedPluginRecord[] {
    const items = Array.from(this.records.values());
    const order = this.getPluginOrder?.();
    if (!order || order.length === 0) return items;
    const rank = new Map(order.map((id, idx) => [id, idx]));
    return items.sort((a, b) => {
      const ai = rank.get(a.manifest.id) ?? Number.MAX_SAFE_INTEGER;
      const bi = rank.get(b.manifest.id) ?? Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
  }

  sidebarItems(): LoadedPluginRecord[] {
    return this.list().filter((r) => r.status !== "disabled" && r.manifest.contributes?.sidebar);
  }

  async register(
    plugin: DevHubPlugin,
    options?: { disabled?: boolean; external?: DiscoveredPlugin },
  ): Promise<void> {
    const { manifest } = plugin;
    if (this.records.has(manifest.id)) {
      throw new Error(`Plugin "${manifest.id}" is already registered.`);
    }
    this.instances.set(manifest.id, plugin);
    if (options?.disabled) {
      this.records.set(manifest.id, {
        manifest,
        status: "disabled",
        external: options.external,
      });
      return;
    }
    this.records.set(manifest.id, {
      manifest,
      status: "pending",
      external: options?.external,
    });
    await this.activate(manifest.id);
  }

  async activate(pluginId: string): Promise<void> {
    const plugin = this.instances.get(pluginId);
    const record = this.records.get(pluginId);
    if (!plugin || !record) return;

    const scoped = createScopedHost(plugin.manifest, this.ctx);
    this.hosts.set(pluginId, scoped);
    record.host = markRaw(scoped.api);

    try {
      await plugin.activate(scoped.api);

      if (plugin.ui?.homeCard) {
        const mod = await plugin.ui.homeCard();
        record.homeCard = markRaw(mod.default as Component);
      }
      if (plugin.ui?.view) {
        const mod = await plugin.ui.view();
        record.view = markRaw(mod.default as Component);
      }
      if (plugin.ui?.settings) {
        const mod = await plugin.ui.settings();
        record.settings = markRaw(mod.default as Component);
      }
      if (plugin.ui?.statusBar) {
        const mod = await plugin.ui.statusBar();
        record.statusBar = markRaw(mod.default as Component);
      }

      record.status = "active";
      record.error = undefined;
    } catch (err) {
      await scoped.dispose();
      this.hosts.delete(pluginId);
      record.status = "error";
      record.error = err instanceof Error ? err.message : String(err);
      console.error(`[PluginRegistry] failed to activate "${pluginId}"`, err);
    }
  }

  setHomeCard(pluginId: string, state: HomeCardState | null): void {
    const record = this.records.get(pluginId);
    if (!record) return;
    record.homeCardState = state ?? undefined;
  }

  setDeclarativeView(pluginId: string, state: DeclarativeViewState | null): void {
    const record = this.records.get(pluginId);
    if (!record) return;
    record.declarativeView = state ?? undefined;
  }

  async deactivate(pluginId: string): Promise<void> {
    const plugin = this.instances.get(pluginId);
    const record = this.records.get(pluginId);
    const host = this.hosts.get(pluginId);

    try {
      await plugin?.deactivate?.();
    } catch (err) {
      console.error(`[PluginRegistry] deactivate error in "${pluginId}"`, err);
    }

    if (host) {
      await host.dispose();
      this.hosts.delete(pluginId);
    }

    if (record) {
      record.status = "disabled";
      record.homeCardState = undefined;
      record.declarativeView = undefined;
      record.host = undefined;
    }
  }

  async reload(pluginId: string): Promise<void> {
    await this.deactivate(pluginId);
    await this.activate(pluginId);
  }

  /** Deactivates and removes a plugin from the registry (used when uninstalling). */
  async unregister(pluginId: string): Promise<void> {
    if (!this.records.has(pluginId)) return;
    await this.deactivate(pluginId);
    this.instances.delete(pluginId);
    this.records.delete(pluginId);
  }

  /** Replaces an existing plugin definition in-place (used for external plugin hot-reload/updates). */
  async replace(
    plugin: DevHubPlugin,
    options?: { external?: DiscoveredPlugin; disabled?: boolean },
  ): Promise<void> {
    const pluginId = plugin.manifest.id;
    const existing = this.records.get(pluginId);
    if (!existing) {
      await this.register(plugin, options);
      return;
    }
    const stayDisabled = options?.disabled ?? existing.status === "disabled";
    await this.deactivate(pluginId);
    this.instances.set(pluginId, plugin);
    existing.manifest = plugin.manifest;
    if (options?.external !== undefined) {
      existing.external = options.external;
    }
    existing.homeCard = undefined;
    existing.view = undefined;
    existing.settings = undefined;
    existing.statusBar = undefined;
    existing.error = undefined;
    if (stayDisabled) {
      existing.status = "disabled";
      return;
    }
    await this.activate(pluginId);
  }
}
