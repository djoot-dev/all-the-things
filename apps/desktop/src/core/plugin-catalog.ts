import { invoke } from "@tauri-apps/api/core";
import type { Capability } from "@djoot-dev/all-the-things-sdk";

export const OFFICIAL_PLUGIN_REGISTRY_URL =
  "https://raw.githubusercontent.com/djoot-dev/all-the-things-plugins/main/plugins.json";

const USER_REGISTRIES_STORAGE_KEY = "att:plugin-registries";

export interface PluginRegistrySource {
  name?: string;
  url: string;
  origin?: "official" | "workspace" | "user";
}

export interface RawRegistryPluginEntry {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  source: string;
  homepage?: string;
  icon?: string;
  tags?: string[];
  capabilities?: Capability[];
  official?: boolean;
}

export interface PluginRegistryDocument {
  schemaVersion: number;
  name?: string;
  plugins: RawRegistryPluginEntry[];
}

export interface CatalogPluginEntry extends RawRegistryPluginEntry {
  description: string;
  author: string;
  tags: string[];
  capabilities: Capability[];
  official: boolean;
  registryName: string;
  registryUrl: string;
}

export interface RegistryFetchError {
  registryName: string;
  url: string;
  message: string;
}

export interface CatalogFetchResult {
  plugins: CatalogPluginEntry[];
  errors: RegistryFetchError[];
  fetchedAt: number;
}

const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function loadUserPluginRegistries(): PluginRegistrySource[] {
  try {
    const raw = localStorage.getItem(USER_REGISTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { name?: string; url: string } =>
          Boolean(item && typeof item === "object" && typeof (item as { url?: unknown }).url === "string"),
      )
      .map((item) => ({
        name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : undefined,
        url: item.url.trim(),
        origin: "user" as const,
      }))
      .filter((item) => item.url.length > 0);
  } catch {
    return [];
  }
}

export function saveUserPluginRegistries(registries: PluginRegistrySource[]): void {
  const sanitized = registries
    .filter((r) => r.url.trim().length > 0)
    .map((r) => ({
      ...(r.name?.trim() ? { name: r.name.trim() } : {}),
      url: r.url.trim(),
    }));
  localStorage.setItem(USER_REGISTRIES_STORAGE_KEY, JSON.stringify(sanitized));
}

/** Builds the ordered, deduplicated list of registries (official + workspace + user custom). */
export function buildEffectiveRegistries(
  workspaceRegistries: PluginRegistrySource[],
  userRegistries: PluginRegistrySource[],
): PluginRegistrySource[] {
  const seen = new Set<string>();
  const result: PluginRegistrySource[] = [];

  const pushUnique = (entry: PluginRegistrySource) => {
    const url = entry.url.trim();
    if (!url || seen.has(url)) return;
    seen.add(url);
    result.push({ ...entry, url });
  };

  pushUnique({
    name: "Official",
    url: OFFICIAL_PLUGIN_REGISTRY_URL,
    origin: "official",
  });

  for (const reg of workspaceRegistries) {
    pushUnique({ ...reg, origin: "workspace" });
  }
  for (const reg of userRegistries) {
    pushUnique({ ...reg, origin: "user" });
  }

  return result;
}

function defaultRegistryLabel(reg: PluginRegistrySource): string {
  if (reg.name?.trim()) return reg.name.trim();
  if (reg.url === OFFICIAL_PLUGIN_REGISTRY_URL) return "Official";
  try {
    return new URL(reg.url).hostname;
  } catch {
    return reg.url;
  }
}

async function fetchSingleRegistry(
  url: string,
  workspacePath?: string,
): Promise<PluginRegistryDocument> {
  if (isTauri()) {
    return invoke<PluginRegistryDocument>("plugins_fetch_registry", {
      url,
      workspacePath: workspacePath ?? null,
    });
  }
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return (await resp.json()) as PluginRegistryDocument;
}

/**
 * Fetches all configured registries in parallel and merges them into a single catalog.
 * Later (workspace/user) registries override earlier entries sharing the same plugin ID.
 */
export async function fetchPluginCatalog(
  registries: PluginRegistrySource[],
  workspacePath?: string,
): Promise<CatalogFetchResult> {
  const settled = await Promise.all(
    registries.map(async (reg) => {
      const label = defaultRegistryLabel(reg);
      try {
        const doc = await fetchSingleRegistry(reg.url, workspacePath);
        return { ok: true as const, reg, label: doc.name?.trim() || label, doc };
      } catch (err) {
        return {
          ok: false as const,
          reg,
          label,
          message: err instanceof Error ? err.message : String(err),
        };
      }
    }),
  );

  const byId = new Map<string, CatalogPluginEntry>();
  const errors: RegistryFetchError[] = [];

  for (const item of settled) {
    if (!item.ok) {
      errors.push({
        registryName: item.label,
        url: item.reg.url,
        message: item.message,
      });
      continue;
    }

    for (const raw of item.doc.plugins ?? []) {
      byId.set(raw.id, {
        ...raw,
        description: raw.description ?? "",
        author: raw.author ?? "",
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        capabilities: Array.isArray(raw.capabilities) ? raw.capabilities : [],
        official: Boolean(raw.official && item.reg.origin === "official"),
        registryName: item.label,
        registryUrl: item.reg.url,
      });
    }
  }

  const plugins = Array.from(byId.values()).sort((a, b) => {
    if (a.official !== b.official) return a.official ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return {
    plugins,
    errors,
    fetchedAt: Date.now(),
  };
}

/** Returns true if `remote` is a strictly newer semver than `local` (ignores leading `v`). */
export function isNewerVersion(remote: string, local: string): boolean {
  const parse = (v: string) => {
    const clean = v.trim().replace(/^v/i, "").split("-", 1)[0];
    const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
    if (parts.length === 0 || parts.some((n) => Number.isNaN(n))) return null;
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0] as const;
  };

  const r = parse(remote);
  const l = parse(local);
  if (!r || !l) return false;
  for (let i = 0; i < 3; i++) {
    if (r[i] > l[i]) return true;
    if (r[i] < l[i]) return false;
  }
  return false;
}
