import type { PluginManifest } from "@djoot-dev/all-the-things-sdk";

/**
 * Builds a merged JSON Schema for `all-the-things.yaml` combining the core workspace
 * structure with every registered plugin's `manifest.configSchema`.
 */
export function buildWorkspaceJsonSchema(manifests: PluginManifest[]): Record<string, unknown> {
  const pluginIds = manifests.map((m) => m.id).sort();
  const pluginProperties: Record<string, unknown> = {};

  for (const manifest of manifests) {
    const baseSchema: Record<string, unknown> = manifest.configSchema
      ? { ...manifest.configSchema }
      : { type: "object", additionalProperties: true };

    pluginProperties[manifest.id] = {
      title: manifest.name,
      description: manifest.description ?? `${manifest.name} plugin configuration`,
      ...baseSchema,
    };
  }

  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "All the Things Workspace Configuration",
    description:
      "Declarative workspace-as-code configuration for All the Things. Supports ${workspaceRoot}, ${home}, ${platform}, ${env:VAR:-default}, and $platform overrides.",
    type: "object",
    additionalProperties: true,
    properties: {
      workspace: {
        type: "object",
        description: "Workspace metadata and shared environment files.",
        additionalProperties: false,
        properties: {
          name: {
            type: "string",
            description: "Display name for the workspace.",
          },
          envFiles: {
            type: "array",
            description: "Optional .env files loaded in order for ${env:...} interpolation.",
            items: { type: "string" },
          },
        },
      },
      enabledPlugins: {
        type: "array",
        description: "Explicitly enabled plugin IDs.",
        items: {
          type: "string",
          examples: pluginIds,
        },
      },
      disabledPlugins: {
        type: "array",
        description: "Disabled plugin IDs.",
        items: {
          type: "string",
          examples: pluginIds,
        },
      },
      pluginSources: {
        type: "array",
        description:
          "Declarative external plugin sources (local paths relative to workspace root, github:owner/repo[@ref], or HTTPS URLs).",
        items: {
          type: "object",
          required: ["id", "source"],
          additionalProperties: false,
          properties: {
            id: { type: "string", description: "Unique plugin ID." },
            source: {
              type: "string",
              description: "Local directory path, github:owner/repo[@ref], or HTTPS URL.",
            },
          },
        },
      },
      pluginRegistries: {
        type: "array",
        description:
          "Optional custom or private plugin directory JSON feeds (HTTPS URLs or local JSON paths).",
        items: {
          type: "object",
          required: ["url"],
          additionalProperties: false,
          properties: {
            name: { type: "string", description: "Optional display name for the registry." },
            url: {
              type: "string",
              description: "HTTPS URL or local path to a plugins.json catalog.",
            },
          },
        },
      },
      plugins: {
        type: "object",
        description: "Per-plugin configuration sections keyed by plugin ID.",
        properties: pluginProperties,
        additionalProperties: { type: "object" },
      },
    },
  };
}
