export type {
  Capability,
  PluginCommandContribution,
  PluginManifest,
  PluginSidebarContribution,
  SidecarManifestConfig,
} from "./manifest.js";

export type {
  DeclarativeCodeSection,
  DeclarativeKeyValueSection,
  DeclarativeListSection,
  DeclarativeTableSection,
  DeclarativeTextSection,
  DeclarativeViewAction,
  DeclarativeViewSection,
  DeclarativeViewState,
  DevHubPlugin,
  FsDirEntry,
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
  SidecarHandle,
  SidecarOptions,
  SpawnOptions,
  StatusTone,
  Unsubscribe,
  WorkspaceInfo,
} from "./host-api.js";

export { definePlugin } from "./helpers.js";
export { HOST_KEY, useHost, usePluginConfig, type PluginConfigState } from "./vue.js";
export { resolvePath, stripAnsi } from "./utils.js";
export { createMockHost } from "./testing.js";
