import type { Capability } from "@djoot-dev/all-the-things-sdk";
import type { DiscoveredPlugin } from "./external-plugins";

const TRUST_STORAGE_KEY = "att:trusted-external-plugins";

/** Capabilities that grant OS, filesystem, process, network, or secret access. */
export const PRIVILEGED_CAPABILITIES: ReadonlySet<Capability> = new Set([
  "process",
  "pty",
  "sidecar",
  "fs",
  "net",
  "secrets",
]);

function trustKey(plugin: Pick<DiscoveredPlugin, "scope" | "dirPath">): string {
  return `${plugin.scope}:${plugin.dirPath}`;
}

function capabilityFingerprint(capabilities: Capability[] = []): string {
  return [...new Set(capabilities)].sort().join(",");
}

function readTrustMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(TRUST_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeTrustMap(map: Record<string, string>): void {
  localStorage.setItem(TRUST_STORAGE_KEY, JSON.stringify(map));
}

export function getPrivilegedCapabilities(capabilities: Capability[] = []): Capability[] {
  return capabilities.filter((c) => PRIVILEGED_CAPABILITIES.has(c));
}

/**
 * Returns true if the external plugin requires no privileged capabilities or has already
 * been explicitly approved for its current capability set.
 */
export function isExternalPluginTrusted(plugin: DiscoveredPlugin): boolean {
  const privileged = getPrivilegedCapabilities(plugin.manifest.capabilities);
  if (privileged.length === 0) return true;
  const map = readTrustMap();
  return map[trustKey(plugin)] === capabilityFingerprint(plugin.manifest.capabilities);
}

/** Persists user trust for an external plugin's current capability set. */
export function trustExternalPlugin(plugin: DiscoveredPlugin): void {
  const map = readTrustMap();
  map[trustKey(plugin)] = capabilityFingerprint(plugin.manifest.capabilities);
  writeTrustMap(map);
}

/** Removes persisted trust for an uninstalled external plugin. */
export function revokeExternalPluginTrust(
  plugin: Pick<DiscoveredPlugin, "scope" | "dirPath">,
): void {
  const map = readTrustMap();
  const key = trustKey(plugin);
  if (key in map) {
    delete map[key];
    writeTrustMap(map);
  }
}
