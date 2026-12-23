export type {
  Capability,
  PluginCommandContribution,
  PluginManifest,
  PluginSidebarContribution,
} from "./manifest";

export type {
  DevHubPlugin,
  FsWatchEvent,
  HomeCardAction,
  HomeCardBadge,
  HomeCardItem,
  HomeCardState,
  HostAPI,
  LazyComponent,
  NotifyOptions,
  Platform,
  PluginUIContributions,
  ProcessHandle,
  ProcessInfo,
  PtyOptions,
  PtySession,
  PtySessionInfo,
  SpawnOptions,
  StatusTone,
  Unsubscribe,
  WorkspaceInfo,
} from "./host-api";

export { definePlugin } from "./helpers";
