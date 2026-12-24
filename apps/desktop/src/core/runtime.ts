import type { InjectionKey } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { DevHubPlugin, Platform, WorkspaceInfo } from "@all-the-things/plugin-sdk";
import { router } from "../router";
import { useShellStore, type LoadedWorkspacePayload } from "../stores/shell";
import { CommandRegistry } from "./command-registry";
import { EventBus } from "./event-bus";
import { loadExternalPlugins } from "./external-plugins";
import { PluginRegistry } from "./plugin-registry";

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
    } catch (err) {
      console.warn("[runtime] failed to load initial workspace config", err);
    }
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
    },
    {
      getPluginOrder: () => shell.pluginOrder,
    },
  );

  const externalPlugins = isTauri() ? await loadExternalPlugins(shell.workspace.path) : [];
  const builtInIds = new Set(plugins.map((p) => p.manifest.id));
  const mergedPlugins = [
    ...plugins,
    ...externalPlugins.filter((p) => !builtInIds.has(p.manifest.id)),
  ];

  const disabledSet = new Set(shell.disabledPlugins);
  await Promise.all(
    mergedPlugins.map((plugin) =>
      registry.register(plugin, { disabled: disabledSet.has(plugin.manifest.id) }),
    ),
  );

  return { eventBus, commands, registry };
}
