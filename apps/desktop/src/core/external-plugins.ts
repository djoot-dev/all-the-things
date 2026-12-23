import { invoke } from "@tauri-apps/api/core";
import type { DevHubPlugin, PluginManifest } from "@all-the-things/plugin-sdk";

export interface DiscoveredPlugin {
  id: string;
  manifest: PluginManifest & { entry?: string };
  entryPath: string;
  dirPath: string;
  scope: "user" | "workspace";
}

function makeErrorPlugin(discovered: DiscoveredPlugin, err: unknown): DevHubPlugin {
  const message = err instanceof Error ? err.message : String(err);
  return {
    manifest: discovered.manifest,
    activate() {
      throw new Error(`Failed to load external plugin from "${discovered.dirPath}": ${message}`);
    },
  };
}

/**
 * Discovers external plugins from disk and converts them into `DevHubPlugin` entries.
 * Load failures are wrapped in a plugin whose `activate()` throws so the registry
 * isolates the error to that plugin's card.
 */
export async function loadExternalPlugins(workspacePath: string): Promise<DevHubPlugin[]> {
  let discovered: DiscoveredPlugin[] = [];
  try {
    discovered = await invoke<DiscoveredPlugin[]>("plugins_discover", { workspacePath });
  } catch (err) {
    console.warn("[external-plugins] discovery failed", err);
    return [];
  }

  const results: DevHubPlugin[] = [];
  for (const entry of discovered) {
    try {
      const code = await invoke<string>("plugins_read_entry", { entryPath: entry.entryPath });
      const blob = new Blob([code], { type: "text/javascript" });
      const url = URL.createObjectURL(blob);
      try {
        const mod = (await import(/* @vite-ignore */ url)) as {
          default?: Partial<DevHubPlugin>;
          manifest?: DevHubPlugin["manifest"];
          activate?: DevHubPlugin["activate"];
          deactivate?: DevHubPlugin["deactivate"];
          ui?: DevHubPlugin["ui"];
        };
        const candidate = mod.default ?? mod;
        if (typeof candidate.activate !== "function") {
          throw new Error("Entry module must export an activate(host) function.");
        }
        results.push({
          manifest: {
            ...entry.manifest,
            ...(candidate.manifest ?? {}),
            id: entry.manifest.id,
          },
          activate: candidate.activate.bind(candidate),
          deactivate: candidate.deactivate?.bind(candidate),
          ui: candidate.ui,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      results.push(makeErrorPlugin(entry, err));
    }
  }

  return results;
}
