import { computed, ref } from "vue";
import {
  resolvePath,
  stripAnsi,
  type HostAPI,
  type ProcessHandle,
} from "@djoot-dev/all-the-things-sdk";

export interface DockerPluginConfig {
  composeFile?: string;
  pollIntervalMs?: number;
}

export interface DockerPort {
  label: string;
  hostPort?: number;
  url?: string;
}

export interface DockerContainer {
  id: string;
  names: string;
  image: string;
  state: string;
  status: string;
  ports: DockerPort[];
  composeProject?: string;
  composeService?: string;
  composeWorkingDir?: string;
}

export type DockerErrorKind = "not-installed" | "daemon-stopped" | "error";

export type OutputMode = "logs" | "compose" | null;

export type ComposeAction = "up" | "down" | "restart";

const COMPOSE_CANDIDATES = [
  "compose.yaml",
  "compose.yml",
  "docker-compose.yaml",
  "docker-compose.yml",
];

const MAX_OUTPUT_LINES = 1500;
const DEFAULT_POLL_INTERVAL_MS = 10_000;

export const containers = ref<DockerContainer[]>([]);
export const loading = ref(false);
export const errorMessage = ref<string | null>(null);
export const errorKind = ref<DockerErrorKind | null>(null);
export const busyContainerIds = ref<Record<string, boolean>>({});
export const composeFile = ref<string | null>(null);
export const composeBusy = ref<ComposeAction | null>(null);

export const outputMode = ref<OutputMode>(null);
export const outputTitle = ref<string>("");
export const outputLines = ref<string[]>([]);
export const activeLogContainerId = ref<string | null>(null);
export const streamActive = ref(false);
export const terminalsAvailable = ref(false);

let dockerHost: HostAPI | undefined;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let activeStream: ProcessHandle | null = null;
let streamToken = 0;

export const runningCount = computed(
  () => containers.value.filter((c) => c.state === "running").length,
);

export const totalCount = computed(() => containers.value.length);

/** Normalized directory path for matching containers to the active workspace. */
function normalizePath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

export function isWorkspaceContainer(container: DockerContainer): boolean {
  const ws = dockerHost?.workspace.path;
  if (!ws || !container.composeWorkingDir) return false;
  const wsNorm = normalizePath(ws);
  const dirNorm = normalizePath(container.composeWorkingDir);
  return dirNorm === wsNorm || dirNorm.startsWith(`${wsNorm}/`);
}

export const workspaceProjectName = computed(() => {
  const match = containers.value.find(
    (c) => c.composeProject && isWorkspaceContainer(c),
  );
  if (match?.composeProject) return match.composeProject;
  return dockerHost?.workspace.name ?? null;
});

export function setDockerHost(host: HostAPI | undefined): void {
  dockerHost = host;
  terminalsAvailable.value = Boolean(host?.plugins.isInstalled("terminals"));
  if (host) {
    updateHomeCard();
  }
}

export function refreshTerminalsAvailability(): void {
  terminalsAvailable.value = Boolean(dockerHost?.plugins.isInstalled("terminals"));
}

function updateHomeCard(): void {
  if (!dockerHost) return;

  if (errorKind.value === "not-installed") {
    dockerHost.ui.setHomeCard({
      badge: { label: "No CLI", tone: "warn" },
      summary: "Docker CLI was not found on PATH.",
    });
    return;
  }

  if (errorKind.value === "daemon-stopped") {
    dockerHost.ui.setHomeCard({
      badge: { label: "Offline", tone: "warn" },
      summary: "Docker daemon is not running.",
      actions: [
        {
          id: "refresh",
          label: "Retry",
          onClick: () => refreshDocker(),
        },
      ],
    });
    return;
  }

  if (errorKind.value === "error") {
    dockerHost.ui.setHomeCard({
      badge: { label: "Error", tone: "error" },
      summary: errorMessage.value ?? "Failed to query Docker.",
    });
    return;
  }

  const total = totalCount.value;
  const running = runningCount.value;
  const composeNote = composeFile.value ? ` · ${composeFile.value}` : "";

  if (total === 0) {
    dockerHost.ui.setHomeCard({
      badge: { label: "0 running", tone: "neutral" },
      summary: `No containers found${composeNote}.`,
      actions: [
        {
          id: "refresh",
          label: "Refresh",
          onClick: () => refreshDocker(),
        },
      ],
    });
    return;
  }

  dockerHost.ui.setHomeCard({
    badge: {
      label: `${running}/${total} running`,
      tone: running > 0 ? "ok" : "neutral",
    },
    summary: `${total} container${total === 1 ? "" : "s"}${composeNote}`,
    actions: [
      {
        id: "refresh",
        label: "Refresh",
        onClick: () => refreshDocker(),
      },
    ],
  });
}

function parseLabels(raw: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!raw) return result;
  for (const pair of raw.split(",")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) result[key] = val;
  }
  return result;
}

function parsePorts(raw: string | undefined): DockerPort[] {
  if (!raw) return [];
  const ports: DockerPort[] = [];
  const seen = new Set<string>();

  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;

    const arrow = trimmed.match(/^(?:\[?[\da-fA-F.:]+\]?:)?(\d+)->(\d+)\/(\w+)$/);
    if (arrow) {
      const hostPort = Number(arrow[1]);
      const containerPort = arrow[2];
      const proto = arrow[3];
      const key = `${hostPort}:${containerPort}/${proto}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ports.push({
        label: `${hostPort}:${containerPort}`,
        hostPort,
        url: proto === "tcp" ? `http://localhost:${hostPort}` : undefined,
      });
    } else if (!seen.has(trimmed)) {
      seen.add(trimmed);
      ports.push({ label: trimmed });
    }
  }

  return ports;
}

interface RawDockerPsEntry {
  ID?: string;
  Names?: string;
  Image?: string;
  State?: string;
  Status?: string;
  Ports?: string;
  Labels?: string;
}

function parseDockerPsLine(line: string): DockerContainer | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as RawDockerPsEntry;
    const labels = parseLabels(parsed.Labels);
    return {
      id: parsed.ID ?? "",
      names: (parsed.Names ?? "").replace(/^\//, ""),
      image: parsed.Image ?? "",
      state: (parsed.State ?? "unknown").toLowerCase(),
      status: parsed.Status ?? "",
      ports: parsePorts(parsed.Ports),
      composeProject: labels["com.docker.compose.project"] || undefined,
      composeService: labels["com.docker.compose.service"] || undefined,
      composeWorkingDir: labels["com.docker.compose.project.working_dir"] || undefined,
    };
  } catch {
    return null;
  }
}

function classifyError(message: string): DockerErrorKind {
  const lower = message.toLowerCase();
  if (
    lower.includes("enoent") ||
    lower.includes("no such file or directory") ||
    lower.includes("os error 2") ||
    lower.includes("not found") ||
    lower.includes("cannot find the file") ||
    lower.includes("is not recognized")
  ) {
    return "not-installed";
  }
  if (
    lower.includes("cannot connect to the docker daemon") ||
    lower.includes("is the docker daemon running") ||
    lower.includes("dockerdesktop") ||
    lower.includes("pipe/docker_engine") ||
    lower.includes("docker.sock")
  ) {
    return "daemon-stopped";
  }
  return "error";
}

async function runDockerCommand(
  args: string[],
  cwd?: string,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  if (!dockerHost) {
    throw new Error("Docker plugin is not active.");
  }
  const handle = await dockerHost.process.spawn({
    command: "docker",
    args,
    cwd: cwd ?? dockerHost.workspace.path,
    label: `docker ${args[0] ?? ""}`.trim(),
  });

  let stdout = "";
  let stderr = "";
  const unsubOut = handle.onStdout((chunk) => {
    stdout += chunk;
  });
  const unsubErr = handle.onStderr((chunk) => {
    stderr += chunk;
  });

  const code = await new Promise<number | null>((resolve) => {
    const unsubExit = handle.onExit((exitCode) => {
      unsubExit();
      resolve(exitCode);
    });
  });

  unsubOut();
  unsubErr();
  return { code, stdout, stderr };
}

export async function detectComposeFile(): Promise<string | null> {
  if (!dockerHost) return null;

  try {
    const cfg = await dockerHost.config.get<DockerPluginConfig>();
    const configured = cfg?.composeFile?.trim();
    if (configured) {
      const fullPath = resolvePath(dockerHost, configured);
      if (await dockerHost.fs.exists(fullPath)) {
        composeFile.value = configured;
        return configured;
      }
      composeFile.value = null;
      return null;
    }
  } catch {
    // Fall back to default candidate discovery.
  }

  for (const candidate of COMPOSE_CANDIDATES) {
    const fullPath = resolvePath(dockerHost, candidate);
    try {
      if (await dockerHost.fs.exists(fullPath)) {
        composeFile.value = candidate;
        return candidate;
      }
    } catch {
      // Ignore missing or unreadable candidates.
    }
  }

  composeFile.value = null;
  return null;
}

export async function refreshDocker(): Promise<void> {
  if (!dockerHost || loading.value) return;
  loading.value = true;
  refreshTerminalsAvailability();

  try {
    await detectComposeFile();
    const { code, stdout, stderr } = await runDockerCommand([
      "ps",
      "-a",
      "--no-trunc",
      "--format",
      "{{json .}}",
    ]);

    if (code !== 0) {
      const detail = (stderr || stdout || "Docker exited with an error.").trim();
      errorKind.value = classifyError(detail);
      errorMessage.value = detail;
      containers.value = [];
      return;
    }

    const parsed = stdout
      .split(/\r?\n/)
      .map(parseDockerPsLine)
      .filter((c): c is DockerContainer => c !== null && Boolean(c.id));

    parsed.sort((a, b) => a.names.localeCompare(b.names));
    containers.value = parsed;
    errorKind.value = null;
    errorMessage.value = null;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    errorKind.value = classifyError(detail);
    errorMessage.value = detail;
    containers.value = [];
  } finally {
    loading.value = false;
    updateHomeCard();
  }
}

export async function runContainerAction(
  container: DockerContainer,
  action: "start" | "stop" | "restart" | "rm",
): Promise<boolean> {
  if (!dockerHost) return false;
  busyContainerIds.value = { ...busyContainerIds.value, [container.id]: true };

  try {
    const args = action === "rm" ? ["rm", "-f", container.id] : [action, container.id];
    const { code, stderr, stdout } = await runDockerCommand(args);
    if (code !== 0) {
      const msg = (stderr || stdout || `docker ${action} failed`).trim();
      dockerHost.ui.notify({
        level: "error",
        title: `Failed to ${action} ${container.names}`,
        body: msg,
      });
      return false;
    }

    if (action === "rm" && activeLogContainerId.value === container.id) {
      stopOutputStream();
    }
    await refreshDocker();
    return true;
  } catch (err) {
    dockerHost.ui.notify({
      level: "error",
      title: `Failed to ${action} ${container.names}`,
      body: err instanceof Error ? err.message : String(err),
    });
    return false;
  } finally {
    const next = { ...busyContainerIds.value };
    delete next[container.id];
    busyContainerIds.value = next;
  }
}

function appendOutput(chunk: string): void {
  const cleaned = stripAnsi(chunk);
  const incoming = cleaned.split(/\r?\n/);
  if (incoming.length === 0) return;

  const lines = outputLines.value;
  if (lines.length === 0) {
    outputLines.value = incoming.slice(-MAX_OUTPUT_LINES);
    return;
  }

  const next = lines.slice();
  next[next.length - 1] += incoming[0];
  for (let i = 1; i < incoming.length; i++) {
    next.push(incoming[i]);
  }
  outputLines.value = next.length > MAX_OUTPUT_LINES ? next.slice(-MAX_OUTPUT_LINES) : next;
}

export function stopOutputStream(): void {
  streamToken++;
  const current = activeStream;
  activeStream = null;
  streamActive.value = false;
  if (current) {
    void current.kill().catch(() => {});
  }
}

export function closeOutputPane(): void {
  stopOutputStream();
  outputMode.value = null;
  outputTitle.value = "";
  outputLines.value = [];
  activeLogContainerId.value = null;
}

export async function streamContainerLogs(container: DockerContainer): Promise<void> {
  if (!dockerHost) return;
  stopOutputStream();
  const token = streamToken;

  outputMode.value = "logs";
  outputTitle.value = `Logs · ${container.names}`;
  outputLines.value = [];
  activeLogContainerId.value = container.id;
  streamActive.value = true;

  try {
    const handle = await dockerHost.process.spawn({
      command: "docker",
      args: ["logs", "-f", "--tail", "200", container.id],
      label: `docker logs ${container.names}`,
    });

    if (token !== streamToken) {
      void handle.kill().catch(() => {});
      return;
    }

    activeStream = handle;
    handle.onStdout((chunk) => {
      if (token === streamToken) appendOutput(chunk);
    });
    handle.onStderr((chunk) => {
      if (token === streamToken) appendOutput(chunk);
    });
    handle.onExit(() => {
      if (token === streamToken) {
        activeStream = null;
        streamActive.value = false;
      }
    });
  } catch (err) {
    if (token === streamToken) {
      streamActive.value = false;
      appendOutput(`[error] ${err instanceof Error ? err.message : String(err)}\n`);
    }
  }
}

export async function runComposeAction(action: ComposeAction): Promise<void> {
  if (!dockerHost || !composeFile.value || composeBusy.value) return;
  stopOutputStream();
  const token = streamToken;

  composeBusy.value = action;
  outputMode.value = "compose";
  outputTitle.value = `Compose ${action} · ${composeFile.value}`;
  outputLines.value = [`$ docker compose -f ${composeFile.value} ${action === "up" ? "up -d" : action}\n`];
  activeLogContainerId.value = null;
  streamActive.value = true;

  const args = ["compose", "-f", composeFile.value, action];
  if (action === "up") args.push("-d");

  try {
    const handle = await dockerHost.process.spawn({
      command: "docker",
      args,
      cwd: dockerHost.workspace.path,
      label: `docker compose ${action}`,
    });

    if (token !== streamToken) {
      void handle.kill().catch(() => {});
      return;
    }

    activeStream = handle;
    handle.onStdout((chunk) => {
      if (token === streamToken) appendOutput(chunk);
    });
    handle.onStderr((chunk) => {
      if (token === streamToken) appendOutput(chunk);
    });

    const code = await new Promise<number | null>((resolve) => {
      handle.onExit((exitCode) => resolve(exitCode));
    });

    if (token === streamToken) {
      activeStream = null;
      streamActive.value = false;
      appendOutput(`\n[exited with code ${code ?? "unknown"}]\n`);
    }

    if (code === 0) {
      dockerHost.ui.notify({
        level: "info",
        title: `Compose ${action} completed`,
        body: composeFile.value,
      });
    } else {
      dockerHost.ui.notify({
        level: "error",
        title: `Compose ${action} failed`,
        body: `Exited with code ${code ?? "unknown"}`,
      });
    }

    await refreshDocker();
  } catch (err) {
    if (token === streamToken) {
      streamActive.value = false;
      appendOutput(`[error] ${err instanceof Error ? err.message : String(err)}\n`);
    }
    dockerHost.ui.notify({
      level: "error",
      title: `Compose ${action} failed`,
      body: err instanceof Error ? err.message : String(err),
    });
  } finally {
    composeBusy.value = null;
  }
}

export async function openContainerShell(container: DockerContainer): Promise<void> {
  if (!dockerHost) return;
  if (!dockerHost.plugins.isInstalled("terminals")) {
    dockerHost.ui.notify({
      level: "warn",
      title: "Terminals plugin is not enabled",
      body: "Enable the Terminals plugin to open an interactive shell inside a container.",
    });
    return;
  }

  try {
    await dockerHost.plugins.invoke("terminals", "open", {
      command: "docker",
      args: ["exec", "-it", container.id, "sh"],
      label: container.names,
    });
  } catch (err) {
    dockerHost.ui.notify({
      level: "error",
      title: `Failed to open shell for ${container.names}`,
      body: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function openPortUrl(url: string): Promise<void> {
  if (!dockerHost) return;
  try {
    await dockerHost.ui.openExternal(url);
  } catch (err) {
    dockerHost.ui.notify({
      level: "error",
      title: "Failed to open URL",
      body: err instanceof Error ? err.message : String(err),
    });
  }
}

export function startPolling(): void {
  stopPolling();
  const interval = DEFAULT_POLL_INTERVAL_MS;
  pollTimer = setInterval(() => {
    void refreshDocker();
  }, interval);
}

export function stopPolling(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

export function disposeDocker(): void {
  stopPolling();
  stopOutputStream();
  dockerHost = undefined;
}
