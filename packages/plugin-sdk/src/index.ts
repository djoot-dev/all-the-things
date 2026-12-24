export type {
  Capability,
  PluginCommandContribution,
  PluginManifest,
  PluginSidebarContribution,
  SidecarManifestConfig,
} from "./manifest";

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
} from "./host-api";

export { definePlugin } from "./helpers";
export { HOST_KEY, useHost, usePluginConfig, type PluginConfigState } from "./vue";
export { resolvePath, stripAnsi } from "./utils";
export { createMockHost } from "./testing";
