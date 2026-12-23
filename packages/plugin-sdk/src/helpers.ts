import type { DevHubPlugin } from "./host-api";

/** Identity helper that preserves strict type checking on plugin definitions. */
export function definePlugin(plugin: DevHubPlugin): DevHubPlugin {
  return plugin;
}
