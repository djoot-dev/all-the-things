export type Capability =
  | "process"
  | "pty"
  | "sidecar"
  | "fs"
  | "net"
  | "events"
  | "storage"
  | "secrets"
  | "ui"
  | "plugins";

export interface PluginCommandContribution {
  id: string;
  title: string;
  shortcut?: string;
}

export interface PluginSidebarContribution {
  label: string;
  order?: number;
}

export interface SidecarManifestConfig {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export interface PluginManifest {
  /** Unique identifier used for routing, scoping storage, and IPC namespaces. */
  id: string;
  name: string;
  version: string;
  description?: string;
  /** Icon registry key or path relative to the plugin root. */
  icon?: string;
  /** Host API namespaces this plugin is permitted to access. */
  capabilities: Capability[];

  contributes?: {
    homeCard?: boolean;
    sidebar?: PluginSidebarContribution;
    statusBar?: boolean;
    commands?: PluginCommandContribution[];
  };

  /** Optional JSON-RPC stdio sidecar backend descriptor. */
  sidecar?: SidecarManifestConfig;

  /** JSON Schema validating the plugin's configuration object. */
  configSchema?: Record<string, unknown>;
}
