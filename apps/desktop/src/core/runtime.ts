import type { InjectionKey } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { DevHubPlugin, Platform, WorkspaceInfo } from "@all-the-things/plugin-sdk";
import { router } from "../router";
import { useShellStore, type LoadedWorkspacePayload } from "../stores/shell";
import { CommandRegistry } from "./command-registry";
import { EventBus } from "./event-bus";
import { loadExternalPlugins } from "./external-plugins";
import { PluginRegistry } from "./plugin-registry";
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
      setDeclarativeView: (pluginId, state) => registry.setDeclarativeView(pluginId, state),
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

  return { eventBus, commands, registry };
}
