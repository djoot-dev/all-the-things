import type { DevHubPlugin } from "./host-api.js";

/** Identity helper that preserves strict type checking on plugin definitions. */
export function definePlugin(plugin: DevHubPlugin): DevHubPlugin {
  return plugin;
}
