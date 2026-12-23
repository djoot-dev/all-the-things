export interface ListeningPort {
  port: number;
  address: string;
  pid: number | null;
  processName: string;
  protocol: "tcp";
}

function splitHostPort(endpoint: string): { address: string; port: number } | null {
  const cleaned = endpoint.trim();
  const lastColon = cleaned.lastIndexOf(":");
  if (lastColon === -1) return null;
  const portStr = cleaned.slice(lastColon + 1);
  const port = Number.parseInt(portStr, 10);
  if (!Number.isFinite(port) || port <= 0 || port > 65535) return null;
  const address = cleaned.slice(0, lastColon).replace(/^\[|\]$/g, "") || "*";
  return { address, port };
}

function dedupeAndSort(entries: ListeningPort[]): ListeningPort[] {
  const map = new Map<string, ListeningPort>();
  for (const entry of entries) {
    const key = `${entry.port}:${entry.pid ?? "unknown"}:${entry.address}`;
    if (!map.has(key)) map.set(key, entry);
  }
  return Array.from(map.values()).sort(
    (a, b) => a.port - b.port || (a.pid ?? 0) - (b.pid ?? 0),
  );
}

/** Parses output from `lsof -nP -iTCP -sTCP:LISTEN`. */
export function parseLsofOutput(output: string): ListeningPort[] {
  const results: ListeningPort[] = [];
  const lines = output.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;
    const cols = line.split(/\s+/);
    if (cols.length < 9) continue;
    const processName = cols[0]!.replace(/\\x20/g, " ");
    const pid = Number.parseInt(cols[1]!, 10);
    // Name column is usually cols[8], followed by "(LISTEN)".
    const listenIdx = cols.findIndex((c) => c === "(LISTEN)");
    const nameCol = listenIdx > 0 ? cols[listenIdx - 1]! : cols[8]!;
    const hp = splitHostPort(nameCol);
    if (!hp) continue;
    results.push({
      port: hp.port,
      address: hp.address,
      pid: Number.isFinite(pid) ? pid : null,
      processName,
      protocol: "tcp",
    });
  }
  return dedupeAndSort(results);
}

/** Parses output from `ss -ltnp`. */
export function parseSsOutput(output: string): ListeningPort[] {
  const results: ListeningPort[] = [];
  const lines = output.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]?.trim();
    if (!line) continue;
    const cols = line.split(/\s+/);
    if (cols.length < 4) continue;
    const hp = splitHostPort(cols[3]!);
    if (!hp) continue;
    const procMatch = /users:\(\("([^"]+)",pid=(\d+)/.exec(line);
    results.push({
      port: hp.port,
      address: hp.address,
      pid: procMatch ? Number.parseInt(procMatch[2]!, 10) : null,
      processName: procMatch ? procMatch[1]! : "unknown",
      protocol: "tcp",
    });
  }
  return dedupeAndSort(results);
}

/** Parses output from Windows `tasklist /FO CSV /NH` into a pid -> name map. */
export function parseTasklistCsv(output: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('"')) continue;
    const parts = line.split('","').map((p) => p.replace(/^"|"$/g, ""));
    if (parts.length < 2) continue;
    const pid = Number.parseInt(parts[1]!, 10);
    if (Number.isFinite(pid)) map.set(pid, parts[0]!);
  }
  return map;
}

/** Parses output from Windows `netstat -ano -p TCP`. */
export function parseWindowsNetstat(
  output: string,
  pidNames: Map<number, string>,
): ListeningPort[] {
  const results: ListeningPort[] = [];
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith("TCP")) continue;
    const cols = line.split(/\s+/);
    if (cols.length < 5) continue;
    const state = cols[3]!.toUpperCase();
    if (state !== "LISTENING") continue;
    const hp = splitHostPort(cols[1]!);
    if (!hp) continue;
    const pid = Number.parseInt(cols[4]!, 10);
    const validPid = Number.isFinite(pid) ? pid : null;
    results.push({
      port: hp.port,
      address: hp.address,
      pid: validPid,
      processName: (validPid !== null ? pidNames.get(validPid) : undefined) ?? "unknown",
      protocol: "tcp",
    });
  }
  return dedupeAndSort(results);
}
