import * as VueRuntime from "vue";
import * as PluginSdkRuntime from "@djoot-dev/all-the-things-sdk";
import { invoke } from "@tauri-apps/api/core";
import type { DevHubPlugin, PluginManifest } from "@djoot-dev/all-the-things-sdk";

export interface DiscoveredPlugin {
  id: string;
  manifest: PluginManifest & { entry?: string };
  entryPath: string;
  dirPath: string;
  scope: "user" | "workspace";
  managed: boolean;
  source?: string;
}

interface SharedRuntimeBridge {
  vue: typeof VueRuntime;
  sdk: typeof PluginSdkRuntime;
}

type SharedSpec = "vue" | "@djoot-dev/all-the-things-sdk" | "@all-the-things/plugin-sdk";

const SHARED_SHIM_URLS: Partial<Record<"vue" | "sdk", string>> = {};

function ensureSharedRuntimeShims(): Record<"vue" | "sdk", string> {
  const g = globalThis as unknown as { __ATT_RUNTIME__?: SharedRuntimeBridge };
  if (!g.__ATT_RUNTIME__) {
    g.__ATT_RUNTIME__ = { vue: VueRuntime, sdk: PluginSdkRuntime };
  }

  if (!SHARED_SHIM_URLS.vue) {
    const exports = Object.keys(VueRuntime)
      .filter((k) => k !== "default" && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k))
      .map((k) => `export const ${k} = rt.${k};`)
      .join("\n");
    const shim = `const rt = globalThis.__ATT_RUNTIME__.vue;\n${exports}\nexport default rt;\n`;
    SHARED_SHIM_URLS.vue = URL.createObjectURL(new Blob([shim], { type: "text/javascript" }));
  }

  if (!SHARED_SHIM_URLS.sdk) {
    const exports = Object.keys(PluginSdkRuntime)
      .filter((k) => k !== "default" && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k))
      .map((k) => `export const ${k} = rt.${k};`)
      .join("\n");
    const shim = `const rt = globalThis.__ATT_RUNTIME__.sdk;\n${exports}\nexport default rt;\n`;
    SHARED_SHIM_URLS.sdk = URL.createObjectURL(
      new Blob([shim], { type: "text/javascript" }),
    );
  }

  return SHARED_SHIM_URLS as Record<"vue" | "sdk", string>;
}

/**
 * Rewrites bare `vue` and `@djoot-dev/all-the-things-sdk` ES module specifiers in an external
 * plugin so it shares the host's live Vue reactivity and SDK instances without bundling them.
 */
function rewriteSharedImports(source: string): string {
  const shims = ensureSharedRuntimeShims();
  return source.replace(
    /(\b(?:import|export)\b[\s\S]*?\bfrom\s*)(["'])(vue|@djoot-dev\/all-the-things-sdk|@all-the-things\/plugin-sdk)\2/g,
    (_match, prefix: string, quote: string, spec: SharedSpec) =>
      `${prefix}${quote}${spec === "vue" ? shims.vue : shims.sdk}${quote}`,
  );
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

/** Loads a single discovered external plugin, returning an error-isolating wrapper on failure. */
export async function loadExternalPlugin(entry: DiscoveredPlugin): Promise<DevHubPlugin> {
  try {
    const rawCode = await invoke<string>("plugins_read_entry", { entryPath: entry.entryPath });
    const code = rewriteSharedImports(rawCode);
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
      return {
        manifest: {
          ...entry.manifest,
          ...(candidate.manifest ?? {}),
          id: entry.manifest.id,
        },
        activate: candidate.activate.bind(candidate),
        deactivate: candidate.deactivate?.bind(candidate),
        ui: candidate.ui,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    return makeErrorPlugin(entry, err);
  }
}

/**
 * Discovers external plugins from disk and returns their metadata without executing them yet.
 */
export async function discoverExternalPlugins(workspacePath: string): Promise<DiscoveredPlugin[]> {
  try {
    return await invoke<DiscoveredPlugin[]>("plugins_discover", { workspacePath });
  } catch (err) {
    console.warn("[external-plugins] discovery failed", err);
    return [];
  }
}

/**
 * Discovers external plugins from disk and converts them into `DevHubPlugin` entries.
 */
export async function loadExternalPlugins(workspacePath: string): Promise<DevHubPlugin[]> {
  const discovered = await discoverExternalPlugins(workspacePath);
  return Promise.all(discovered.map((entry) => loadExternalPlugin(entry)));
}
