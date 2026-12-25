import { reactive } from "vue";
import {
  resolvePath,
  stripAnsi,
  type HostAPI,
  type Unsubscribe,
} from "@djoot-dev/all-the-things-sdk";
import {
  buildDotnetRunArgs,
  parseLaunchSettings,
  resolveLaunchProfile,
  type LaunchSettingsFile,
  type ResolvedLaunchSettings,
} from "./launch-settings";

export type ServiceStatus = "stopped" | "starting" | "running" | "error";

export interface ServiceActionConfig {
  id?: string;
  label: string;
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
}

export interface ServiceItemConfig {
  id: string;
  command?: string;
  args?: string[];
  cwd?: string;
  port?: number | string;
  env?: Record<string, string>;
  launchSettings?: string;
  profile?: string;
  /** Optional regex matched against stdout/stderr to mark the service as running. */
  readyPattern?: string;
  actions?: ServiceActionConfig[];
}

export interface ServiceGroupConfig {
  name: string;
  items: ServiceItemConfig[];
}

export interface ServiceConfig {
  groups?: ServiceGroupConfig[];
}

export interface LogLine {
  stream: "stdout" | "stderr";
  text: string;
}

const MAX_LOG_LINES = 500;

export type ActionStatus = "idle" | "running" | "error";

export interface ManagedServiceAction {
  id: string;
  config: ServiceActionConfig;
  status: ActionStatus;
  processId?: string;
  error?: string;
}

export interface ManagedServiceItem {
  config: ServiceItemConfig;
  commandDisplay: string;
  launchFile?: LaunchSettingsFile;
  resolved?: ResolvedLaunchSettings;
  ports: number[];
  openUrl?: string;
  status: ServiceStatus;
  processId?: string;
  error?: string;
  configError?: string;
  logs: LogLine[];
  expanded: boolean;
  actions: ManagedServiceAction[];
}

export interface ManagedServiceGroup {
  name: string;
  items: ManagedServiceItem[];
}

export const serviceState = reactive({
  groups: [] as ManagedServiceGroup[],
  openPorts: {} as Record<number, boolean>,
});

let hostRef: HostAPI | undefined;
const processUnsubs = new Map<string, Unsubscribe[]>();
const manualStops = new Set<string>();
let loaded = false;

export function setServicesHost(host: HostAPI | undefined): void {
  hostRef = host;
  if (!host) {
    clearExitListeners();
    loaded = false;
  }
}

export function getServicesHost(): HostAPI | undefined {
  return hostRef;
}

function disposeProcessListeners(serviceId: string): void {
  const unsubs = processUnsubs.get(serviceId);
  if (!unsubs) return;
  for (const unsub of unsubs) unsub();
  processUnsubs.delete(serviceId);
}

function clearExitListeners(): void {
  for (const id of Array.from(processUnsubs.keys())) {
    disposeProcessListeners(id);
  }
  manualStops.clear();
}

function appendLog(item: ManagedServiceItem, stream: "stdout" | "stderr", chunk: string): void {
  const cleaned = stripAnsi(chunk).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!cleaned) return;
  const parts = cleaned.split("\n");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i === parts.length - 1 && part === "") continue;
    item.logs.push({ stream, text: part });
  }
  if (item.logs.length > MAX_LOG_LINES) {
    item.logs.splice(0, item.logs.length - MAX_LOG_LINES);
  }
}

export function toggleLogs(serviceId: string): void {
  const item = findItem(serviceId);
  if (item) item.expanded = !item.expanded;
}

export function clearLogs(serviceId: string): void {
  const item = findItem(serviceId);
  if (item) item.logs = [];
}

function resolveWorkspacePath(workspacePath: string, filePath: string): string {
  return resolvePath({ workspace: { path: workspacePath, name: "", platform: "linux" } }, filePath);
}

function deriveProjectDir(fullLaunchSettingsPath: string): string {
  const normalized = fullLaunchSettingsPath.replace(/[\\/]+/g, "/");
  const suffix = "/Properties/launchSettings.json";
  const lower = normalized.toLowerCase();
  if (lower.endsWith(suffix.toLowerCase())) {
    return fullLaunchSettingsPath.slice(0, fullLaunchSettingsPath.length - suffix.length);
  }
  const lastSlash = Math.max(
    fullLaunchSettingsPath.lastIndexOf("/"),
    fullLaunchSettingsPath.lastIndexOf("\\"),
  );
  return lastSlash > 0 ? fullLaunchSettingsPath.slice(0, lastSlash) : fullLaunchSettingsPath;
}

function findItem(serviceId: string): ManagedServiceItem | undefined {
  for (const group of serviceState.groups) {
    const found = group.items.find((item) => item.config.id === serviceId);
    if (found) return found;
  }
  return undefined;
}

function allItems(): ManagedServiceItem[] {
  return serviceState.groups.flatMap((g) => g.items);
}

export function updateHomeCard(): void {
  if (!hostRef) return;
  const items = allItems();
  const total = items.length;
  const running = items.filter((i) => i.status === "running" || i.status === "starting").length;
  const errored = items.filter((i) => i.status === "error").length;

  let label = "Ready";
  let tone: "ok" | "warn" | "error" | "neutral" = "neutral";

  if (total === 0) {
    label = "Ready";
    tone = "neutral";
  } else if (running > 0) {
    label = `${running} / ${total} running`;
    tone = "ok";
  } else if (errored > 0) {
    label = `${errored} error`;
    tone = "error";
  } else {
    label = `0 / ${total} running`;
    tone = "neutral";
  }

  hostRef.ui.setHomeCard({
    badge: { label, tone },
    summary:
      total > 0
        ? `${serviceState.groups.length} group${serviceState.groups.length === 1 ? "" : "s"} configured in all-the-things.yaml.`
        : "Configure grouped services and startup profiles in all-the-things.yaml.",
  });
}

export function applyProfile(item: ManagedServiceItem, profileName?: string): void {
  if (!item.launchFile) return;
  try {
    const resolved = resolveLaunchProfile(item.launchFile, profileName, item.config.env);
    item.resolved = resolved;
    item.ports = resolved.ports;
    item.openUrl = resolved.openUrl;
    item.commandDisplay = `dotnet ${buildDotnetRunArgs(resolved).join(" ")}`;
    item.configError = undefined;
  } catch (err) {
    item.configError = err instanceof Error ? err.message : String(err);
  }
}

export async function refreshPorts(ports?: number[]): Promise<void> {
  if (!hostRef) return;
  const targets = new Set<number>();
  if (ports) {
    for (const p of ports) targets.add(p);
  } else {
    for (const item of allItems()) {
      for (const p of item.ports) targets.add(p);
    }
  }
  await Promise.all(
    Array.from(targets).map(async (port) => {
      serviceState.openPorts[port] = await hostRef!.net.isPortOpen(port);
    }),
  );
}

/** Reconciles in-memory service status against live processes reported by the host. */
export async function reconcileProcesses(): Promise<void> {
  if (!hostRef) return;
  const active = await hostRef.process.list();
  const byLabel = new Map(active.filter((p) => p.running && p.label).map((p) => [p.label!, p]));

  for (const item of allItems()) {
    const match = byLabel.get(item.config.id);
    if (match) {
      item.processId = match.id;
      item.status = "running";
      item.error = undefined;
    } else if (item.status === "running" || item.status === "starting") {
      item.processId = undefined;
      item.status = "stopped";
    }
  }
  updateHomeCard();
}

function parseConfiguredPort(raw: number | string | undefined): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  return Number.isInteger(num) && num > 0 && num <= 65535 ? num : undefined;
}

export async function loadServices(force = false): Promise<void> {
  if (!hostRef) return;
  if (loaded && !force) {
    await reconcileProcesses();
    await refreshPorts();
    return;
  }

  const cfg = (await hostRef.config.get<ServiceConfig>()) ?? {};
  const previous = new Map(allItems().map((item) => [item.config.id, item]));
  const nextGroups: ManagedServiceGroup[] = [];

  for (const group of cfg.groups ?? []) {
    const items: ManagedServiceItem[] = [];
    for (const itemCfg of group.items) {
      const prev = previous.get(itemCfg.id);
      const parsedPort = parseConfiguredPort(itemCfg.port);
      const entry: ManagedServiceItem = {
        config: itemCfg,
        commandDisplay: [itemCfg.command ?? "", ...(itemCfg.args ?? [])].filter(Boolean).join(" "),
        ports: parsedPort !== undefined ? [parsedPort] : [],
        status: prev?.status ?? "stopped",
        processId: prev?.processId,
        error: prev?.error,
        logs: prev?.logs ?? [],
        expanded: prev?.expanded ?? false,
        actions: (itemCfg.actions ?? []).map((act, idx) => {
          const actionId =
            act.id ??
            `${act.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || idx}`;
          const prevAction = prev?.actions.find((a) => a.id === actionId);
          return {
            id: actionId,
            config: act,
            status: prevAction?.status ?? "idle",
            processId: prevAction?.processId,
            error: prevAction?.error,
          };
        }),
      };

      if (itemCfg.launchSettings) {
        try {
          const fullPath = resolveWorkspacePath(hostRef.workspace.path, itemCfg.launchSettings);
          const raw = await hostRef.fs.readText(fullPath);
          entry.launchFile = parseLaunchSettings(raw);
          applyProfile(entry, prev?.resolved?.profileName ?? itemCfg.profile);
        } catch (err) {
          entry.configError = err instanceof Error ? err.message : String(err);
        }
      }

      items.push(entry);
    }
    nextGroups.push({ name: group.name, items });
  }

  serviceState.groups = nextGroups;
  loaded = true;
  await reconcileProcesses();
  await refreshPorts();
}

function getSpawnSpec(item: ManagedServiceItem): {
  command: string;
  args: string[];
  cwd: string;
  env?: Record<string, string>;
} {
  if (!hostRef) {
    throw new Error("Services plugin host is not active.");
  }

  const wsPath = hostRef.workspace.path;

  if (item.config.launchSettings) {
    if (!item.resolved) {
      throw new Error(item.configError ?? "Launch profile could not be resolved.");
    }
    const fullLaunchPath = resolveWorkspacePath(wsPath, item.config.launchSettings);
    const cwd = item.config.cwd
      ? resolveWorkspacePath(wsPath, item.config.cwd)
      : item.resolved.workingDirectory
        ? resolveWorkspacePath(deriveProjectDir(fullLaunchPath), item.resolved.workingDirectory)
        : deriveProjectDir(fullLaunchPath);

    return {
      command: "dotnet",
      args: buildDotnetRunArgs(item.resolved),
      cwd,
      env: item.resolved.env,
    };
  }

  if (!item.config.command) {
    throw new Error(`Service "${item.config.id}" has no command or launchSettings configured.`);
  }

  return {
    command: item.config.command,
    args: item.config.args ?? [],
    cwd: item.config.cwd ? resolveWorkspacePath(wsPath, item.config.cwd) : wsPath,
    env: item.config.env,
  };
}

export async function startService(serviceId: string): Promise<void> {
  if (!hostRef) return;
  const item = findItem(serviceId);
  if (!item || item.status === "running" || item.status === "starting") return;

  item.status = "starting";
  item.error = undefined;
  updateHomeCard();

  let readyRegex: RegExp | undefined;
  if (item.config.readyPattern) {
    try {
      readyRegex = new RegExp(item.config.readyPattern);
    } catch (err) {
      item.status = "error";
      item.error = `Invalid readyPattern "${item.config.readyPattern}": ${
        err instanceof Error ? err.message : String(err)
      }`;
      updateHomeCard();
      return;
    }
  }

  try {
    const spec = getSpawnSpec(item);
    const handle = await hostRef.process.spawn({
      command: spec.command,
      args: spec.args,
      cwd: spec.cwd,
      env: spec.env,
      label: item.config.id,
    });

    const checkReady = (chunk: string) => {
      if (!readyRegex || item.status !== "starting") return;
      const cleaned = stripAnsi(chunk);
      if (readyRegex.test(cleaned)) {
        item.status = "running";
        updateHomeCard();
        void refreshPorts(item.ports);
      }
    };

    disposeProcessListeners(serviceId);
    const unsubOut = handle.onStdout((chunk) => {
      appendLog(item, "stdout", chunk);
      checkReady(chunk);
    });
    const unsubErr = handle.onStderr((chunk) => {
      appendLog(item, "stderr", chunk);
      checkReady(chunk);
    });
    const unsubExit = handle.onExit((code) => {
      disposeProcessListeners(serviceId);
      const wasManual = manualStops.delete(serviceId);
      item.processId = undefined;
      if (wasManual || code === 0 || code === null) {
        item.status = "stopped";
        item.error = undefined;
      } else {
        item.status = "error";
        item.error = `Exited with code ${code}.`;
      }
      updateHomeCard();
      void refreshPorts(item.ports);
    });
    processUnsubs.set(serviceId, [unsubOut, unsubErr, unsubExit]);

    item.processId = handle.id;
    item.status = readyRegex ? "starting" : "running";
    updateHomeCard();

    if (!readyRegex) {
      await refreshPorts(item.ports);
      if (item.ports.length > 0) {
        window.setTimeout(() => void refreshPorts(item.ports), 1500);
      }
    }
  } catch (err) {
    item.processId = undefined;
    item.status = "error";
    item.error = err instanceof Error ? err.message : String(err);
    updateHomeCard();
  }
}

export async function stopService(serviceId: string): Promise<void> {
  if (!hostRef) return;
  const item = findItem(serviceId);
  if (!item) return;

  manualStops.add(serviceId);
  const pid = item.processId;
  disposeProcessListeners(serviceId);

  try {
    if (pid) {
      await hostRef.process.kill(pid);
    } else {
      const active = await hostRef.process.list();
      const matching = active.filter((p) => p.label === serviceId);
      await Promise.all(matching.map((p) => hostRef!.process.kill(p.id)));
    }
  } catch (err) {
    manualStops.delete(serviceId);
    item.status = "error";
    item.error = err instanceof Error ? err.message : String(err);
    updateHomeCard();
    return;
  }

  manualStops.delete(serviceId);
  item.processId = undefined;
  item.status = "stopped";
  item.error = undefined;
  updateHomeCard();
  await refreshPorts(item.ports);
  if (item.ports.length > 0) {
    window.setTimeout(() => void refreshPorts(item.ports), 350);
    window.setTimeout(() => void refreshPorts(item.ports), 1700);
  }
}

export async function restartService(serviceId: string): Promise<void> {
  await stopService(serviceId);
  await startService(serviceId);
}

/** Runs a one-off custom action configured on a service, streaming output into its log drawer. */
export async function runServiceAction(serviceId: string, actionId: string): Promise<void> {
  if (!hostRef) return;
  const item = findItem(serviceId);
  const action = item?.actions.find((a) => a.id === actionId);
  if (!item || !action || action.status === "running") return;

  const listenerKey = `${serviceId}:${actionId}`;
  disposeProcessListeners(listenerKey);

  action.status = "running";
  action.error = undefined;
  item.expanded = true;

  const wsPath = hostRef.workspace.path;
  let defaultCwd = item.config.cwd ? resolveWorkspacePath(wsPath, item.config.cwd) : wsPath;
  if (!item.config.cwd && item.config.launchSettings) {
    const fullLaunchPath = resolveWorkspacePath(wsPath, item.config.launchSettings);
    defaultCwd = item.resolved?.workingDirectory
      ? resolveWorkspacePath(deriveProjectDir(fullLaunchPath), item.resolved.workingDirectory)
      : deriveProjectDir(fullLaunchPath);
  }

  const cwd = action.config.cwd ? resolveWorkspacePath(wsPath, action.config.cwd) : defaultCwd;
  const mergedEnv = {
    ...(item.resolved?.env ?? {}),
    ...(item.config.env ?? {}),
    ...(action.config.env ?? {}),
  };

  const prefix = `[${action.config.label}] `;
  appendLog(
    item,
    "stdout",
    `${prefix}$ ${[action.config.command, ...(action.config.args ?? [])].join(" ")}\n`,
  );

  try {
    const handle = await hostRef.process.spawn({
      command: action.config.command,
      args: action.config.args ?? [],
      cwd,
      env: Object.keys(mergedEnv).length > 0 ? mergedEnv : undefined,
      label: listenerKey,
    });

    const unsubOut = handle.onStdout((chunk) => appendLog(item, "stdout", chunk));
    const unsubErr = handle.onStderr((chunk) => appendLog(item, "stderr", chunk));
    const unsubExit = handle.onExit((code) => {
      disposeProcessListeners(listenerKey);
      action.processId = undefined;
      if (code === 0 || code === null) {
        action.status = "idle";
        action.error = undefined;
        appendLog(item, "stdout", `${prefix}done\n`);
      } else {
        action.status = "error";
        action.error = `Exited with code ${code}.`;
        appendLog(item, "stderr", `${prefix}exited with code ${code}\n`);
      }
      void refreshPorts(item.ports);
    });
    processUnsubs.set(listenerKey, [unsubOut, unsubErr, unsubExit]);
    action.processId = handle.id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    action.processId = undefined;
    action.status = "error";
    action.error = msg;
    appendLog(item, "stderr", `${prefix}${msg}\n`);
  }
}

export async function startGroup(groupName: string): Promise<void> {
  const group = serviceState.groups.find((g) => g.name === groupName);
  if (!group) return;
  await Promise.all(group.items.map((item) => startService(item.config.id)));
}

export async function stopGroup(groupName: string): Promise<void> {
  const group = serviceState.groups.find((g) => g.name === groupName);
  if (!group) return;
  await Promise.all(group.items.map((item) => stopService(item.config.id)));
}

export async function stopAllServices(): Promise<void> {
  if (!hostRef) return;
  const tracked = allItems().filter((i) => i.processId);
  await Promise.all(tracked.map((i) => stopService(i.config.id)));

  // Also stop any remaining processes owned by this plugin that weren't in state.
  const active = await hostRef.process.list();
  await Promise.all(active.map((p) => hostRef!.process.kill(p.id)));
  updateHomeCard();
}
