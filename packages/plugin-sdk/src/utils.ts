import type { HostAPI } from "./host-api.js";

// Matches CSI and OSC ANSI escape sequences.
const ANSI_REGEX = /\x1b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))/g;

/** Removes ANSI escape codes from terminal/process output. */
export function stripAnsi(input: string): string {
  return input.replace(ANSI_REGEX, "");
}

/** Joins `filePath` onto `host.workspace.path` unless `filePath` is already absolute. */
export function resolvePath(host: Pick<HostAPI, "workspace">, filePath: string): string {
  if (/^([a-zA-Z]:[\\/]|\/)/.test(filePath)) return filePath;
  const basePath = host.workspace.path;
  const sep = basePath.includes("\\") ? "\\" : "/";
  const base = basePath.replace(/[\\/]+$/, "");
  const rel = filePath.replace(/^\.[\\/]/, "");
  return `${base}${sep}${rel}`;
}
