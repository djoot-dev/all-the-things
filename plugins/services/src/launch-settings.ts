export interface LaunchProfile {
  commandName?: string;
  applicationUrl?: string;
  launchBrowser?: boolean;
  launchUrl?: string;
  commandLineArgs?: string;
  workingDirectory?: string;
  environmentVariables?: Record<string, string>;
}

export interface LaunchSettingsFile {
  profiles?: Record<string, LaunchProfile>;
}

export interface ResolvedLaunchSettings {
  profileName: string;
  availableProfiles: string[];
  urls: string[];
  ports: number[];
  /** Primary URL combined with `launchUrl` when configured. */
  openUrl?: string;
  env: Record<string, string>;
  args: string[];
  workingDirectory?: string;
  hasEnvOverrides: boolean;
}

/** Strips single-line, block comments, and trailing commas while preserving string literals. */
export function stripJsonc(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < input.length && input[i] !== "\n") i++;
      if (i < input.length) out += "\n";
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i < input.length && !(input[i] === "*" && input[i + 1] === "/")) i++;
      i++;
      continue;
    }

    out += ch;
  }

  return out.replace(/,\s*([}\]])/g, "$1");
}

export function parseLaunchSettings(raw: string): LaunchSettingsFile {
  const cleaned = stripJsonc(raw).trim();
  const parsed = JSON.parse(cleaned) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("launchSettings.json root must be an object.");
  }
  const file = parsed as LaunchSettingsFile;
  if (file.profiles !== undefined && (typeof file.profiles !== "object" || file.profiles === null)) {
    throw new Error('launchSettings.json "profiles" must be an object.');
  }
  return file;
}

export function parseApplicationUrls(raw?: string): { urls: string[]; ports: number[] } {
  if (!raw) return { urls: [], ports: [] };
  const urls = raw
    .split(";")
    .map((u) => u.trim())
    .filter(Boolean);

  const ports: number[] = [];
  for (const rawUrl of urls) {
    try {
      const normalized = rawUrl.replace("://*", "://localhost").replace("://+", "://localhost");
      const parsed = new URL(normalized);
      const port = parsed.port ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80;
      if (Number.isInteger(port) && port > 0 && !ports.includes(port)) {
        ports.push(port);
      }
    } catch {
      // Skip malformed URL entries rather than failing the whole profile.
    }
  }

  return { urls, ports };
}

export function splitCommandLineArgs(raw?: string): string[] {
  if (!raw?.trim()) return [];
  const args: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        args.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }

  if (current) args.push(current);
  return args;
}

function buildOpenUrl(urls: string[], launchUrl?: string): string | undefined {
  const primary = urls[0];
  if (!primary) return undefined;
  const normalizedPrimary = primary
    .replace("://*", "://localhost")
    .replace("://+", "://localhost");
  if (!launchUrl) return normalizedPrimary;
  if (/^https?:\/\//i.test(launchUrl)) return launchUrl;
  return `${normalizedPrimary.replace(/\/+$/, "")}/${launchUrl.replace(/^\/+/, "")}`;
}

/** Selects and normalizes a profile from a parsed `launchSettings.json` file. */
export function resolveLaunchProfile(
  file: LaunchSettingsFile,
  preferredName?: string,
  envOverrides?: Record<string, string>,
): ResolvedLaunchSettings {
  const profiles = file.profiles ?? {};
  const availableProfiles = Object.keys(profiles);
  if (availableProfiles.length === 0) {
    throw new Error("launchSettings.json contains no profiles.");
  }

  let profileName = preferredName;
  if (profileName) {
    if (!profiles[profileName]) {
      throw new Error(
        `Profile "${profileName}" not found. Available: ${availableProfiles.join(", ")}.`,
      );
    }
  } else {
    profileName =
      availableProfiles.find((name) => profiles[name]?.commandName === "Project") ??
      availableProfiles[0];
  }

  const profile = profiles[profileName]!;
  const { urls, ports } = parseApplicationUrls(profile.applicationUrl);
  const env: Record<string, string> = { ...(profile.environmentVariables ?? {}) };
  const hasEnvOverrides = Boolean(envOverrides && Object.keys(envOverrides).length > 0);
  if (urls.length > 0 && !env.ASPNETCORE_URLS) {
    env.ASPNETCORE_URLS = urls.join(";");
  }
  if (envOverrides) {
    Object.assign(env, envOverrides);
  }

  return {
    profileName,
    availableProfiles,
    urls,
    ports,
    openUrl: buildOpenUrl(urls, profile.launchUrl),
    env,
    args: splitCommandLineArgs(profile.commandLineArgs),
    workingDirectory: profile.workingDirectory,
    hasEnvOverrides,
  };
}

/** Builds the `dotnet run` argument list for a resolved launch profile. */
export function buildDotnetRunArgs(resolved: ResolvedLaunchSettings): string[] {
  const base = resolved.hasEnvOverrides
    ? ["run", "--no-launch-profile"]
    : ["run", "--launch-profile", resolved.profileName];
  if (resolved.args.length > 0) {
    return [...base, "--", ...resolved.args];
  }
  return base;
}
