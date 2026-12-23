export type ScriptSource = "package.json" | "Makefile" | "justfile" | "custom";

export interface DiscoveredScript {
  id: string;
  name: string;
  source: ScriptSource;
  command: string;
  args: string[];
  /** Human-readable command preview. */
  preview: string;
  description?: string;
  cwd?: string;
  env?: Record<string, string>;
}

export type PackageManager = "bun" | "pnpm" | "yarn" | "npm";

export function detectPackageManagerCommand(
  pm: PackageManager,
  scriptName: string,
): { command: string; args: string[]; preview: string } {
  if (pm === "yarn") {
    return { command: "yarn", args: [scriptName], preview: `yarn ${scriptName}` };
  }
  return { command: pm, args: ["run", scriptName], preview: `${pm} run ${scriptName}` };
}

export function parsePackageJsonScripts(
  content: string,
  pm: PackageManager,
): DiscoveredScript[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== "object" || !("scripts" in parsed)) {
    return [];
  }
  const scriptsObj = (parsed as { scripts?: unknown }).scripts;
  if (!scriptsObj || typeof scriptsObj !== "object") {
    return [];
  }
  const result: DiscoveredScript[] = [];
  for (const [name, rawCmd] of Object.entries(scriptsObj)) {
    if (typeof rawCmd !== "string" || !name.trim()) continue;
    const run = detectPackageManagerCommand(pm, name);
    result.push({
      id: `package.json:${name}`,
      name,
      source: "package.json",
      command: run.command,
      args: run.args,
      preview: run.preview,
      description: rawCmd,
    });
  }
  return result;
}

const MAKE_SKIP = new Set([
  ".PHONY",
  ".SUFFIXES",
  ".DEFAULT",
  ".PRECIOUS",
  ".INTERMEDIATE",
  ".SECONDARY",
  ".SECONDEXPANSION",
  ".DELETE_ON_ERROR",
  ".IGNORE",
  ".LOW_RESOLUTION_TIME",
  ".SILENT",
  ".EXPORT_ALL_VARIABLES",
  ".NOTPARALLEL",
  ".ONESHELL",
  ".POSIX",
]);

export function parseMakefileTargets(content: string): DiscoveredScript[] {
  const seen = new Set<string>();
  const result: DiscoveredScript[] = [];
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    // Skip indented recipe lines, comments, and assignments.
    if (!line || /^\s/.test(line) || line.startsWith("#")) continue;
    const match = /^([A-Za-z0-9_.-]+)\s*:(?!=)(?:\s*.*?)?(?:##\s*(.+))?$/.exec(line);
    if (!match) continue;
    const target = match[1]!;
    if (MAKE_SKIP.has(target) || target.startsWith(".") || seen.has(target)) continue;
    seen.add(target);
    result.push({
      id: `Makefile:${target}`,
      name: target,
      source: "Makefile",
      command: "make",
      args: [target],
      preview: `make ${target}`,
      description: match[2]?.trim(),
    });
  }
  return result;
}

export function parseJustfileRecipes(content: string): DiscoveredScript[] {
  const seen = new Set<string>();
  const result: DiscoveredScript[] = [];
  const lines = content.split(/\r?\n/);
  let pendingDoc: string | undefined;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      pendingDoc = undefined;
      continue;
    }
    if (trimmed.startsWith("#")) {
      pendingDoc = trimmed.replace(/^#+\s*/, "");
      continue;
    }
    if (/^\s/.test(line)) {
      continue;
    }
    if (/^[a-zA-Z0-9_-]+\s*:=/.test(line) || /^(set|alias|export|import|mod)\s/.test(line)) {
      pendingDoc = undefined;
      continue;
    }
    const match = /^@?([a-zA-Z][a-zA-Z0-9_-]*)(?:\s+[^:]*)?:(?!=)/.exec(line);
    if (!match) {
      pendingDoc = undefined;
      continue;
    }
    const recipe = match[1]!;
    if (recipe.startsWith("_") || seen.has(recipe)) {
      pendingDoc = undefined;
      continue;
    }
    seen.add(recipe);
    result.push({
      id: `justfile:${recipe}`,
      name: recipe,
      source: "justfile",
      command: "just",
      args: [recipe],
      preview: `just ${recipe}`,
      description: pendingDoc,
    });
    pendingDoc = undefined;
  }
  return result;
}
