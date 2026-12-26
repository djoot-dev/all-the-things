import { reactive } from "vue";
import type { HostAPI } from "@djoot-dev/all-the-things-sdk";
import {
  parseLsofOutput,
  parseSsOutput,
  parseTasklistCsv,
  parseWindowsNetstat,
  type ListeningPort,
} from "./parsers";

export const portsState = reactive({
  ports: [] as ListeningPort[],
  loading: false,
  error: "" as string,
  lastUpdated: 0,
  autoRefresh: true,
});

let hostRef: HostAPI | undefined;
let pollTimer: ReturnType<typeof setInterval> | undefined;

export function setPortsHost(host: HostAPI | undefined): void {
  hostRef = host;
  if (!host) {
    stopAutoRefresh();
  }
}

export function startAutoRefresh(): void {
  stopAutoRefresh();
  portsState.autoRefresh = true;
  pollTimer = setInterval(() => {
    void scanPorts();
  }, 5000);
}

export function stopAutoRefresh(): void {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
  portsState.autoRefresh = false;
}

export function toggleAutoRefresh(): void {
  if (portsState.autoRefresh) stopAutoRefresh();
  else startAutoRefresh();
}

interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

async function runCommand(
  host: HostAPI,
  command: string,
  args: string[],
  timeoutMs = 8000,
): Promise<CommandResult> {
  const handle = await host.process.spawn({
    command,
    args,
    label: `ports:${command}`,
  });

  let stdout = "";
  let stderr = "";
  return new Promise<CommandResult>((resolve) => {
    let settled = false;
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubOut();
      unsubErr();
      unsubExit();
      resolve({ code, stdout, stderr });
    };

    const unsubOut = handle.onStdout((chunk) => {
      stdout += chunk;
    });
    const unsubErr = handle.onStderr((chunk) => {
      stderr += chunk;
    });
    const unsubExit = handle.onExit((code) => {
      finish(code);
    });

    const timer = setTimeout(() => {
      void handle.kill();
      finish(null);
    }, timeoutMs);
  });
}

function updateHomeCard(): void {
  if (!hostRef) return;
  const count = portsState.ports.length;
  hostRef.ui.setHomeCard({
    badge: {
      label: count === 0 ? "Idle" : `${count} listening`,
      tone: count > 0 ? "ok" : "neutral",
      mono: true,
    },
    summary:
      count === 0
        ? "No listening TCP ports detected."
        : `${count} active TCP port${count === 1 ? "" : "s"} on localhost.`,
    items: portsState.ports.slice(0, 4).map((p) => ({
      label: p.processName,
      value: `:${p.port}`,
      tone: "ok",
    })),
    actions: [
      {
        id: "refresh",
        label: "Refresh",
        onClick: async () => {
          await scanPorts();
        },
      },
    ],
  });
}

export async function scanPorts(): Promise<ListeningPort[]> {
  const host = hostRef;
  if (!host || portsState.loading) return portsState.ports;

  portsState.loading = true;
  portsState.error = "";
  try {
    let next: ListeningPort[] = [];
    if (host.workspace.platform === "windows") {
      const [netstatRes, tasklistRes] = await Promise.all([
        runCommand(host, "netstat", ["-ano", "-p", "TCP"]),
        runCommand(host, "tasklist", ["/FO", "CSV", "/NH"]),
      ]);
      const pidNames = tasklistRes.code === 0 ? parseTasklistCsv(tasklistRes.stdout) : new Map();
      if (netstatRes.code !== 0 && netstatRes.stderr.trim()) {
        portsState.error = netstatRes.stderr.trim();
      }
      next = parseWindowsNetstat(netstatRes.stdout, pidNames);
    } else {
      const lsofRes = await runCommand(host, "lsof", ["-nP", "-iTCP", "-sTCP:LISTEN"]);
      if (lsofRes.stdout.trim()) {
        next = parseLsofOutput(lsofRes.stdout);
      } else if (host.workspace.platform === "linux") {
        const ssRes = await runCommand(host, "ss", ["-ltnp"]);
        if (ssRes.code !== 0 && ssRes.stderr.trim()) {
          portsState.error = ssRes.stderr.trim();
        }
        next = parseSsOutput(ssRes.stdout);
      } else if (lsofRes.code !== 0 && lsofRes.stderr.trim()) {
        portsState.error = lsofRes.stderr.trim();
      }
    }
    portsState.ports = next;
    portsState.lastUpdated = Date.now();
    host.events.emit("ports:updated", next);
  } catch (err) {
    portsState.error = err instanceof Error ? err.message : String(err);
  } finally {
    portsState.loading = false;
    updateHomeCard();
  }
  return portsState.ports;
}

export async function killPortProcess(pid: number): Promise<boolean> {
  const host = hostRef;
  if (!host) return false;

  try {
    const res =
      host.workspace.platform === "windows"
        ? await runCommand(host, "taskkill", ["/PID", String(pid), "/T", "/F"])
        : await runCommand(host, "kill", ["-TERM", String(pid)]);

    if (res.code === 0) {
      host.ui.notify({ level: "info", title: `Terminated PID ${pid}` });
      setTimeout(() => {
        void scanPorts();
      }, 300);
      return true;
    }

    host.ui.notify({
      level: "error",
      title: `Failed to terminate PID ${pid}`,
      body: res.stderr.trim() || `Exited with code ${res.code}`,
    });
    return false;
  } catch (err) {
    host.ui.notify({
      level: "error",
      title: `Failed to terminate PID ${pid}`,
      body: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export async function probePort(port: number): Promise<boolean> {
  if (!hostRef) return false;
  return hostRef.net.isPortOpen(port, "127.0.0.1");
}
