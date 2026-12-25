import type { InjectionKey } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { DevHubPlugin, Platform, WorkspaceInfo } from "@djoot-dev/all-the-things-sdk";
import { router } from "../router";
import { useShellStore, type LoadedWorkspacePayload } from "../stores/shell";
import { CommandRegistry } from "./command-registry";
import { EventBus } from "./event-bus";
import {
  discoverExternalPlugins,
  loadExternalPlugin,
  type DiscoveredPlugin,
} from "./external-plugins";
import { PluginRegistry } from "./plugin-registry";
import { isExternalPluginTrusted, trustExternalPlugin } from "./plugin-trust";
import { buildWorkspaceJsonSchema } from "./workspace-schema";

export interface AppRuntime {
  eventBus: EventBus;
  commands: CommandRegistry;
  registry: PluginRegistry;
}

export const RUNTIME_KEY: InjectionKey<AppRuntime> = Symbol("all-the-things-runtime");

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function createAppRuntime(plugins: DevHubPlugin[]): Promise<AppRuntime> {
  const shell = useShellStore();
  const eventBus = new EventBus();
  const commands = new CommandRegistry();
  const actions = new Map<string, (args?: unknown) => Promise<unknown>>();

  if (isTauri()) {
    try {
      const info = await invoke<{
        platform: Platform;
        cwd: string;
        configDir: string;
        pluginsDir: string;
      }>("get_platform_info");
      shell.configDir = info.configDir;
      shell.pluginsDir = info.pluginsDir;
      const name = info.cwd.split(/[\\/]/).filter(Boolean).pop() ?? "workspace";
      const ws: WorkspaceInfo = { name, path: info.cwd, platform: info.platform };
      shell.workspace = ws;
      const cfg = await invoke<LoadedWorkspacePayload>("config_load", {
        workspacePath: info.cwd,
      });
      shell.applyLoadedWorkspace(cfg);
      if (cfg.isFirstRun && !shell.hasCompletedOnboarding()) {
        shell.startFirstRunOnboarding();
      } else if (cfg.isFirstRun === false) {
        shell.markOnboardingCompleted();
      }
    } catch (err) {
      console.warn("[runtime] failed to load initial workspace config", err);
    }
  } else if (!shell.hasCompletedOnboarding()) {
    shell.startFirstRunOnboarding();
  }

  const registry: PluginRegistry = new PluginRegistry(
    {
      workspace: shell.workspace,
      eventBus,
      commands,
      actions,
      isPluginInstalled: (id: string): boolean => registry.has(id),
      navigate: (pluginId, subPath) => {
        void router.push(subPath ? `/p/${pluginId}/${subPath}` : `/p/${pluginId}`);
      },
      notify: (pluginId, opts) => {
        shell.pushToast(pluginId, opts);
      },
      getTheme: () => shell.theme,
      onThemeChange: (cb) => shell.onThemeChange(cb),
      setHomeCard: (pluginId, state) => registry.setHomeCard(pluginId, state),
      setDeclarativeView: (pluginId, state) => registry.setDeclarativeView(pluginId, state),
    },
    {
      getPluginOrder: () => shell.pluginOrder,
    },
  );

  const builtInIds = new Set(plugins.map((p) => p.manifest.id));
  shell.builtInPluginIds = Array.from(builtInIds);
  const discoveredExternal = isTauri()
    ? (await discoverExternalPlugins(shell.workspace.path)).filter((d) => !builtInIds.has(d.id))
    : [];

  const deferActivation = shell.onboardingIsFirstRun;
  const disabledSet = new Set(shell.disabledPlugins);
  const loadedExternalPlugins: DevHubPlugin[] = [];

  for (const discovered of discoveredExternal) {
    const isDisabled = deferActivation || disabledSet.has(discovered.id);
    if (!isDisabled && !isExternalPluginTrusted(discovered)) {
      const placeholder: DevHubPlugin = {
        manifest: discovered.manifest,
        activate() {},
      };
      loadedExternalPlugins.push(placeholder);
      await registry.register(placeholder, { disabled: true, external: discovered });
      shell.pendingTrustPlugins.push({
        discovered,
        onApprove: async () => {
          trustExternalPlugin(discovered);
          const loaded = await loadExternalPlugin(discovered);
          await registry.replace(loaded, { external: discovered, disabled: false });
        },
        onDecline: () => {
          shell.pushToast("plugins", {
            level: "info",
            title: `Kept "${discovered.manifest.name}" disabled`,
            body: "You can inspect its files before enabling it.",
          });
        },
      });
    } else {
      const loaded = await loadExternalPlugin(discovered);
      loadedExternalPlugins.push(loaded);
      await registry.register(loaded, { disabled: isDisabled, external: discovered });
    }
  }

  await Promise.all(
    plugins.map((plugin) =>
      registry.register(plugin, {
        disabled: deferActivation || disabledSet.has(plugin.manifest.id),
      }),
    ),
  );

  const mergedPlugins = [...plugins, ...loadedExternalPlugins];

  // Track declared remote/missing pluginSources so the UI can prompt to install them.
  const loadedIds = new Set(mergedPlugins.map((p) => p.manifest.id));
  shell.missingPluginSources = shell.pluginSources.filter((spec) => !loadedIds.has(spec.id));
  if (shell.missingPluginSources.length > 0) {
    shell.pushToast("workspace", {
      level: "info",
      title: `${shell.missingPluginSources.length} workspace plugin(s) not installed`,
      body: `Declared in all-the-things.yaml: ${shell.missingPluginSources.map((s) => s.id).join(", ")}`,
    });
  }

  const syncWorkspaceSchema = async (notify = false) => {
    if (!isTauri()) return;
    try {
      const schema = buildWorkspaceJsonSchema(mergedPlugins.map((p) => p.manifest));
      const writtenPath = await invoke<string>("config_write_schema", { schema });
      if (notify) {
        shell.pushToast("workspace", {
          level: "info",
          title: "Generated workspace YAML schema",
          body: `${writtenPath} (add '# yaml-language-server: $schema=./.all-the-things/schema.json' to your YAML)`,
        });
      }
    } catch (err) {
      console.warn("[runtime] failed to write workspace schema", err);
    }
  };

  void syncWorkspaceSchema(false);

  commands.register({
    id: "workspace:generate-schema",
    pluginId: "workspace",
    title: "Workspace: Generate YAML Schema",
    handler: () => syncWorkspaceSchema(true),
  });

  commands.register({
    id: "setup:onboarding",
    pluginId: "setup",
    title: "Setup: Run Onboarding Wizard",
    handler: () => shell.openOnboarding(),
  });

  // Watch external plugin directories for edits and hot-reload in place.
  if (isTauri()) {
    void listen<DiscoveredPlugin>("plugins:external-changed", async (event) => {
      const discovered = event.payload;
      if (builtInIds.has(discovered.id)) return;
      if (!isExternalPluginTrusted(discovered)) {
        const placeholder: DevHubPlugin = { manifest: discovered.manifest, activate() {} };
        await registry.replace(placeholder, { external: discovered, disabled: true });
        if (!shell.pendingTrustPlugins.some((p) => p.discovered.id === discovered.id)) {
          shell.pendingTrustPlugins.push({
            discovered,
            onApprove: async () => {
              trustExternalPlugin(discovered);
              const loaded = await loadExternalPlugin(discovered);
              await registry.replace(loaded, { external: discovered, disabled: false });
            },
            onDecline: () => {
              shell.pushToast("plugins", {
                level: "info",
                title: `Kept "${discovered.manifest.name}" disabled`,
                body: "Updated plugin requested new permissions.",
              });
            },
          });
        }
        return;
      }
      const reloaded = await loadExternalPlugin(discovered);
      await registry.replace(reloaded, { external: discovered });
      shell.pushToast("plugins", {
        level: "info",
        title: `Hot-reloaded ${reloaded.manifest.name}`,
        body: `Updated from ${discovered.dirPath}`,
      });
    });
    void invoke("plugins_start_watch", { workspacePath: shell.workspace.path }).catch((err) => {
      console.warn("[runtime] failed to start external plugin watcher", err);
    });
  }

  return { eventBus, commands, registry };
}
