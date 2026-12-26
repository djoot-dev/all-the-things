import { reactive } from "vue";
import {
  resolvePath,
  stripAnsi,
  type HostAPI,
  type ProcessHandle,
  type Unsubscribe,
} from "@djoot-dev/all-the-things-sdk";
import {
  parseJustfileRecipes,
  parseMakefileTargets,
  parsePackageJsonScripts,
  type DiscoveredScript,
  type PackageManager,
} from "./parsers";

export type ScriptRunStatus = "idle" | "running" | "ok" | "error";

export interface ScriptLogLine {
  stream: "stdout" | "stderr";
  text: string;
}

export interface CustomScriptConfig {
  id?: string;
  name: string;
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  description?: string;
}

export interface ScriptsPluginConfig {
  custom?: CustomScriptConfig[];
}

export interface ManagedScript {
  script: DiscoveredScript;
  status: ScriptRunStatus;
  exitCode?: number | null;
  startedAt?: number;
  durationMs?: number;
  logs: ScriptLogLine[];
  expanded: boolean;
  favorite: boolean;
}

const MAX_LOG_LINES = 500;
const FAVORITES_KEY = "favorites";
const RECENT_KEY = "recent";

export const scriptsState = reactive({
  items: [] as ManagedScript[],
  packageManager: "npm" as PackageManager,
  loading: false,
  error: "" as string,
  recentIds: [] as string[],
});

let hostRef: HostAPI | undefined;
const activeHandles = new Map<string, ProcessHandle>();
const activeUnsubs = new Map<string, Unsubscribe[]>();
const watchUnsubs: Unsubscribe[] = [];
let scanTimer: ReturnType<typeof setTimeout> | undefined;

export function setScriptsHost(host: HostAPI | undefined): void {
  hostRef = host;
  if (!host) {
    clearWatchers();
    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = undefined;
    }
    for (const id of Array.from(activeUnsubs.keys())) {
      disposeHandleListeners(id);
    }
    activeHandles.clear();
  }
}

function clearWatchers(): void {
  while (watchUnsubs.length > 0) {
    watchUnsubs.pop()?.();
  }
}

function disposeHandleListeners(scriptId: string): void {
  const unsubs = activeUnsubs.get(scriptId);
  if (!unsubs) return;
  for (const unsub of unsubs) unsub();
  activeUnsubs.delete(scriptId);
}

function appendLog(item: ManagedScript, stream: "stdout" | "stderr", chunk: string): void {
  const clean = stripAnsi(chunk);
  if (!clean) return;
  const lines = clean.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line && i === lines.length - 1) continue;
    item.logs.push({ stream, text: line });
  }
  if (item.logs.length > MAX_LOG_LINES) {
    item.logs.splice(0, item.logs.length - MAX_LOG_LINES);
  }
}

function updateHomeCard(): void {
  if (!hostRef) return;
  const total = scriptsState.items.length;
  const running = scriptsState.items.filter((i) => i.status === "running").length;
  const failed = scriptsState.items.filter((i) => i.status === "error").length;

  const badge =
    running > 0
      ? { label: `${running} running`, tone: "ok" as const }
      : failed > 0
        ? { label: `${failed} failed`, tone: "error" as const }
        : total > 0
          ? { label: `${total} scripts`, tone: "neutral" as const }
          : { label: "Empty", tone: "neutral" as const };

  const favorites = scriptsState.items.filter((i) => i.favorite);
  const recent = scriptsState.recentIds
    .map((id) => scriptsState.items.find((i) => i.script.id === id))
    .filter((i): i is ManagedScript => Boolean(i));
  const highlighted: ManagedScript[] = [];
  for (const candidate of [...favorites, ...recent, ...scriptsState.items]) {
    if (!highlighted.includes(candidate)) highlighted.push(candidate);
    if (highlighted.length >= 3) break;
  }

  hostRef.ui.setHomeCard({
    badge,
    summary:
      total === 0
        ? "No package.json, Makefile, or justfile scripts found."
        : `${total} discovered via ${scriptsState.packageManager}/make/just.`,
    items: highlighted.map((item) => ({
      label: item.script.name,
      value:
        item.status === "running"
          ? "running"
          : item.status === "error"
            ? "failed"
            : item.script.source,
      tone:
        item.status === "running"
          ? "ok"
          : item.status === "error"
            ? "error"
            : item.favorite
              ? "warn"
              : "neutral",
    })),
    actions: highlighted.slice(0, 2).map((item) => ({
      id: `run-${item.script.id}`,
      label: item.status === "running" ? `Stop ${item.script.name}` : `Run ${item.script.name}`,
      onClick: () =>
        item.status === "running" ? stopScript(item.script.id) : runScript(item.script.id),
    })),
  });
}

async function detectPackageManager(host: HostAPI): Promise<PackageManager> {
  const candidates: Array<[string, PackageManager]> = [
    ["bun.lock", "bun"],
    ["bun.lockb", "bun"],
    ["pnpm-lock.yaml", "pnpm"],
    ["yarn.lock", "yarn"],
  ];
  for (const [lockfile, pm] of candidates) {
    try {
      if (await host.fs.exists(resolvePath(host, lockfile))) return pm;
    } catch {
      // Ignore probe failures and fall back to npm.
    }
  }
  return "npm";
}

function scheduleScan(): void {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    void scanScripts();
  }, 200);
}

export async function setupScriptWatchers(): Promise<void> {
  const host = hostRef;
  if (!host) return;
  clearWatchers();
  const files = ["package.json", "Makefile", "justfile", "Justfile"];
  for (const file of files) {
    try {
      const target = resolvePath(host, file);
      if (await host.fs.exists(target)) {
        watchUnsubs.push(
          host.fs.watch(target, () => {
            scheduleScan();
          }),
        );
      }
    } catch {
      // File watchers are best-effort outside Tauri.
    }
  }
}

export async function scanScripts(): Promise<void> {
  const host = hostRef;
  if (!host) return;

  scriptsState.loading = true;
  scriptsState.error = "";
  try {
    const [storedFavs, storedRecent, config, pm] = await Promise.all([
      host.storage.get<string[]>(FAVORITES_KEY),
      host.storage.get<string[]>(RECENT_KEY),
      host.config.get<ScriptsPluginConfig>(),
      detectPackageManager(host),
    ]);

    const favSet = new Set(Array.isArray(storedFavs) ? storedFavs : []);
    scriptsState.recentIds = Array.isArray(storedRecent) ? storedRecent : [];
    scriptsState.packageManager = pm;

    const discovered: DiscoveredScript[] = [];

    const pkgPath = resolvePath(host, "package.json");
    if (await host.fs.exists(pkgPath)) {
      const text = await host.fs.readText(pkgPath);
      discovered.push(...parsePackageJsonScripts(text, pm));
    }

    const makePath = resolvePath(host, "Makefile");
    if (await host.fs.exists(makePath)) {
      const text = await host.fs.readText(makePath);
      discovered.push(...parseMakefileTargets(text));
    }

    const justLower = resolvePath(host, "justfile");
    const justUpper = resolvePath(host, "Justfile");
    if (await host.fs.exists(justLower)) {
      const text = await host.fs.readText(justLower);
      discovered.push(...parseJustfileRecipes(text));
    } else if (await host.fs.exists(justUpper)) {
      const text = await host.fs.readText(justUpper);
      discovered.push(...parseJustfileRecipes(text));
    }

    if (Array.isArray(config?.custom)) {
      for (const entry of config.custom) {
        if (!entry?.name || !entry?.command) continue;
        const args = entry.args ?? [];
        const id = `custom:${entry.id ?? entry.name}`;
        discovered.push({
          id,
          name: entry.name,
          source: "custom",
          command: entry.command,
          args,
          preview: [entry.command, ...args].join(" "),
          description: entry.description,
          cwd: entry.cwd,
          env: entry.env,
        });
      }
    }

    const previousById = new Map(scriptsState.items.map((item) => [item.script.id, item]));
    scriptsState.items = discovered.map((script) => {
      const prev = previousById.get(script.id);
      if (prev) {
        prev.script = script;
        prev.favorite = favSet.has(script.id);
        return prev;
      }
      return {
        script,
        status: "idle",
        logs: [],
        expanded: false,
        favorite: favSet.has(script.id),
      };
    });
  } catch (err) {
    scriptsState.error = err instanceof Error ? err.message : String(err);
  } finally {
    scriptsState.loading = false;
    updateHomeCard();
  }
}

export async function toggleFavorite(scriptId: string): Promise<void> {
  const host = hostRef;
  const item = scriptsState.items.find((i) => i.script.id === scriptId);
  if (!host || !item) return;
  item.favorite = !item.favorite;
  const favs = scriptsState.items.filter((i) => i.favorite).map((i) => i.script.id);
  await host.storage.set(FAVORITES_KEY, favs);
  updateHomeCard();
}

export function clearScriptLogs(scriptId: string): void {
  const item = scriptsState.items.find((i) => i.script.id === scriptId);
  if (item) item.logs.splice(0, item.logs.length);
}

export async function runScript(scriptId: string): Promise<void> {
  const host = hostRef;
  const item = scriptsState.items.find((i) => i.script.id === scriptId);
  if (!host || !item) return;

  if (item.status === "running") {
    await stopScript(scriptId);
  }

  item.logs.splice(0, item.logs.length);
  item.status = "running";
  item.exitCode = undefined;
  item.durationMs = undefined;
  item.startedAt = Date.now();
  item.expanded = true;

  const nextRecent = [scriptId, ...scriptsState.recentIds.filter((id) => id !== scriptId)].slice(
    0,
    10,
  );
  scriptsState.recentIds = nextRecent;
  void host.storage.set(RECENT_KEY, nextRecent);
  updateHomeCard();

  try {
    const cwd = item.script.cwd ? resolvePath(host, item.script.cwd) : host.workspace.path;
    const handle = await host.process.spawn({
      command: item.script.command,
      args: item.script.args,
      cwd,
      env: item.script.env,
      label: `script:${item.script.name}`,
    });
    activeHandles.set(scriptId, handle);
    disposeHandleListeners(scriptId);

    const unsubs: Unsubscribe[] = [
      handle.onStdout((chunk) => appendLog(item, "stdout", chunk)),
      handle.onStderr((chunk) => appendLog(item, "stderr", chunk)),
      handle.onExit((code) => {
        const startedAt = item.startedAt ?? Date.now();
        item.durationMs = Date.now() - startedAt;
        item.exitCode = code;
        item.status = code === 0 ? "ok" : "error";
        activeHandles.delete(scriptId);
        disposeHandleListeners(scriptId);
        updateHomeCard();
        host.events.emit("scripts:exited", { id: scriptId, name: item.script.name, code });
        if (code !== 0 && code !== null) {
          host.ui.notify({
            level: "error",
            title: `Script failed: ${item.script.name}`,
            body: `Exited with code ${code}`,
          });
        }
      }),
    ];
    activeUnsubs.set(scriptId, unsubs);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    item.status = "error";
    item.durationMs = Date.now() - (item.startedAt ?? Date.now());
    appendLog(item, "stderr", message);
    updateHomeCard();
    host.ui.notify({
      level: "error",
      title: `Could not start script: ${item.script.name}`,
      body: message,
    });
  }
}

export async function stopScript(scriptId: string): Promise<void> {
  const handle = activeHandles.get(scriptId);
  const item = scriptsState.items.find((i) => i.script.id === scriptId);
  if (!handle) {
    if (item && item.status === "running") {
      item.status = "idle";
      updateHomeCard();
    }
    return;
  }
  activeHandles.delete(scriptId);
  disposeHandleListeners(scriptId);
  await handle.kill();
  if (item) {
    item.durationMs = Date.now() - (item.startedAt ?? Date.now());
    item.status = "idle";
    appendLog(item, "stderr", "[stopped]");
  }
  updateHomeCard();
}

export async function stopAllScripts(): Promise<void> {
  const ids = Array.from(activeHandles.keys());
  await Promise.all(ids.map((id) => stopScript(id)));
}
