import type { PluginManifest } from "./manifest.js";

export type Unsubscribe = () => void;

export type Platform = "windows" | "macos" | "linux";

export interface WorkspaceInfo {
  path: string;
  name: string;
  platform: Platform;
}

export interface SpawnOptions {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  /** Optional display label shown in process listings. */
  label?: string;
}

export interface ProcessInfo {
  id: string;
  pluginId: string;
  command: string;
  args: string[];
  cwd?: string;
  label?: string;
  pid?: number;
  running: boolean;
}

export interface ProcessHandle {
  readonly id: string;
  onStdout(cb: (chunk: string) => void): Unsubscribe;
  onStderr(cb: (chunk: string) => void): Unsubscribe;
  onExit(cb: (code: number | null) => void): Unsubscribe;
  write(data: string): Promise<void>;
  kill(): Promise<void>;
}

export interface PtyOptions extends Omit<SpawnOptions, "command"> {
  /** Command to spawn; defaults to the user's configured system shell when omitted. */
  command?: string;
  cols?: number;
  rows?: number;
}

export interface PtySessionInfo {
  id: string;
  pluginId: string;
  command: string;
  label?: string;
  cols: number;
  rows: number;
  running: boolean;
}

export interface PtySession {
  readonly id: string;
  readonly command: string;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  /** Returns recent buffered output retained across tab switches. */
  getBuffer(): Promise<string>;
  onData(cb: (data: string) => void): Unsubscribe;
  onExit(cb: (code: number | null) => void): Unsubscribe;
  kill(): void;
}

export interface FsDirEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isFile: boolean;
}

export interface FsWatchEvent {
  path: string;
  kind: "create" | "modify" | "remove";
}

export interface NotifyOptions {
  level: "info" | "warn" | "error";
  title: string;
  body?: string;
}

export type StatusTone = "ok" | "warn" | "error" | "neutral";

export interface HomeCardBadge {
  label: string;
  tone?: StatusTone;
  mono?: boolean;
}

export interface HomeCardItem {
  label: string;
  value?: string;
  tone?: StatusTone;
}

export interface HomeCardAction {
  id: string;
  label: string;
  onClick: () => void | Promise<void>;
}

/** Declarative data rendered inside the shell-owned Home Hub card frame. */
export interface HomeCardState {
  badge?: HomeCardBadge;
  summary?: string;
  items?: HomeCardItem[];
  actions?: HomeCardAction[];
}

export interface DeclarativeViewAction {
  id: string;
  label: string;
  tone?: StatusTone;
  onClick: () => void | Promise<void>;
}

export interface DeclarativeKeyValueSection {
  type: "kv";
  title?: string;
  items: Array<{ label: string; value: string; tone?: StatusTone; mono?: boolean }>;
}

export interface DeclarativeListSection {
  type: "list";
  title?: string;
  emptyText?: string;
  items: Array<{
    id: string;
    title: string;
    subtitle?: string;
    badge?: HomeCardBadge;
    actions?: DeclarativeViewAction[];
    onClick?: () => void | Promise<void>;
  }>;
}

export interface DeclarativeTableSection {
  type: "table";
  title?: string;
  columns: Array<{ key: string; label: string; mono?: boolean }>;
  rows: Array<Record<string, string | number | boolean | undefined>>;
  emptyText?: string;
}

export interface DeclarativeCodeSection {
  type: "code";
  title?: string;
  content: string;
  maxHeight?: number;
}

export interface DeclarativeTextSection {
  type: "text";
  title?: string;
  content: string;
}

export type DeclarativeViewSection =
  | DeclarativeKeyValueSection
  | DeclarativeListSection
  | DeclarativeTableSection
  | DeclarativeCodeSection
  | DeclarativeTextSection;

/** Declarative full-page view rendered by the host shell with zero Vue or build step required. */
export interface DeclarativeViewState {
  title?: string;
  subtitle?: string;
  badge?: HomeCardBadge;
  searchable?: boolean;
  searchPlaceholder?: string;
  actions?: DeclarativeViewAction[];
  sections: DeclarativeViewSection[];
}

export interface SidecarOptions {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

/** Handle for a newline-delimited JSON-RPC 2.0 sidecar process over stdio. */
export interface SidecarHandle {
  readonly id: string;
  request<T = unknown>(method: string, params?: unknown, timeoutMs?: number): Promise<T>;
  notify(method: string, params?: unknown): Promise<void>;
  onNotification(cb: (method: string, params: unknown) => void): Unsubscribe;
  onExit(cb: (code: number | null) => void): Unsubscribe;
  stop(): Promise<void>;
}

export interface HostAPI {
  readonly pluginId: string;
  readonly workspace: WorkspaceInfo;

  /** Managed child processes; terminated recursively on stop or app exit. */
  process: {
    spawn(opts: SpawnOptions): Promise<ProcessHandle>;
    list(): Promise<ProcessInfo[]>;
    kill(id: string): Promise<void>;
  };

  /** Interactive pseudo-terminal sessions (ConPTY on Windows, PTY on Unix). */
  pty: {
    create(opts: PtyOptions): Promise<PtySession>;
    get(sessionId: string): PtySession | undefined;
    list(): PtySessionInfo[];
  };

  /** Optional JSON-RPC 2.0 stdio sidecar processes; terminated on plugin unload or exit. */
  sidecar: {
    start(opts: SidecarOptions): Promise<SidecarHandle>;
  };

  /** Workspace-scoped file I/O and change notifications. */
  fs: {
    readText(path: string): Promise<string>;
    writeText(path: string, content: string): Promise<void>;
    exists(path: string): Promise<boolean>;
    readDir(path: string): Promise<FsDirEntry[]>;
    watch(path: string, cb: (event: FsWatchEvent) => void): Unsubscribe;
  };

  /** Local port probing and allocation utilities. */
  net: {
    isPortOpen(port: number, host?: string): Promise<boolean>;
    findFreePort(start?: number): Promise<number>;
  };

  /** In-process publish/subscribe event bus. */
  events: {
    emit<T = unknown>(topic: string, payload: T): void;
    on<T = unknown>(topic: string, cb: (payload: T) => void): Unsubscribe;
  };

  /** Cross-plugin action registration and invocation. */
  plugins: {
    registerAction(name: string, handler: (args?: unknown) => Promise<unknown>): Unsubscribe;
    invoke<T = unknown>(pluginId: string, action: string, args?: unknown): Promise<T>;
    isInstalled(pluginId: string): boolean;
  };

  /** Plugin-scoped configuration read/write and change subscriptions. */
  config: {
    get<T = unknown>(): Promise<T | undefined>;
    set<T = unknown>(next: T): Promise<void>;
    onChange<T = unknown>(cb: (next: T) => void): Unsubscribe;
  };

  /** Plugin-scoped persistent key-value storage. */
  storage: {
    get<T = unknown>(key: string): Promise<T | null>;
    set<T = unknown>(key: string, value: T): Promise<void>;
  };

  /** OS keychain-backed credential storage scoped to the plugin. */
  secrets: {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    delete(key: string): Promise<void>;
  };

  /** Shell navigation, notifications, external launch, and command bindings. */
  ui: {
    navigate(pluginId: string, subPath?: string): void;
    notify(opts: NotifyOptions): void;
    openExternal(urlOrPath: string): Promise<void>;
    registerCommand(id: string, handler: () => void | Promise<void>): Unsubscribe;
    /** Returns the active semantic theme identifier (e.g. "sage", "obsidian", "phosphor", "paper", "cobalt"). */
    getTheme(): string;
    onThemeChange(cb: (theme: string) => void): Unsubscribe;
    /** Updates the declarative state shown on this plugin's Home Hub card. */
    setHomeCard(state: HomeCardState | null): void;
    /** Updates the declarative full-page view for plugins without a custom Vue component. */
    setView(state: DeclarativeViewState | null): void;
  };
}

export interface LazyComponent {
  default: unknown;
}

export interface PluginUIContributions {
  /** Optional custom inner body rendered inside the shell-owned card frame. */
  homeCard?: () => Promise<LazyComponent>;
  view?: () => Promise<LazyComponent>;
  settings?: () => Promise<LazyComponent>;
  statusBar?: () => Promise<LazyComponent>;
}

export interface DevHubPlugin {
  manifest: PluginManifest;

  /** Called once when the plugin is loaded and its scoped HostAPI is ready. */
  activate(host: HostAPI): Promise<void> | void;
  /** Called before unload; registered disposables are cleaned up automatically. */
  deactivate?(): Promise<void> | void;

  ui?: PluginUIContributions;
}
