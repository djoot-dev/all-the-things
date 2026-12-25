import { describe, expect, test } from "bun:test";
import {
  buildDotnetRunArgs,
  parseApplicationUrls,
  parseLaunchSettings,
  resolveLaunchProfile,
  splitCommandLineArgs,
  stripJsonc,
} from "../src/launch-settings";

describe("stripJsonc and parseLaunchSettings", () => {
  test("strips comments and trailing commas while preserving URLs inside strings", () => {
    const raw = `{
      // Single-line comment
      "profiles": {
        /* Block comment */
        "https": {
          "commandName": "Project",
          "applicationUrl": "https://localhost:7001;http://localhost:5001",
        },
      },
    }`;

    const parsed = parseLaunchSettings(raw);
    expect(parsed.profiles?.https?.applicationUrl).toBe(
      "https://localhost:7001;http://localhost:5001",
    );
    expect(stripJsonc('"http://example.com" // comment')).toBe('"http://example.com" ');
  });
});

describe("parseApplicationUrls", () => {
  test("extracts ports including wildcard hosts and default protocol ports", () => {
    const res = parseApplicationUrls("https://*:7123;http://+:5123;http://localhost");
    expect(res.urls).toEqual(["https://*:7123", "http://+:5123", "http://localhost"]);
    expect(res.ports).toEqual([7123, 5123, 80]);
  });
});

describe("splitCommandLineArgs", () => {
  test("handles quoted arguments with spaces", () => {
    expect(splitCommandLineArgs('--urls "http://localhost:5000" --tag \'my api\'')).toEqual([
      "--urls",
      "http://localhost:5000",
      "--tag",
      "my api",
    ]);
  });
});

describe("resolveLaunchProfile and buildDotnetRunArgs", () => {
  const sample = parseLaunchSettings(
    JSON.stringify({
      profiles: {
        IIS: { commandName: "IISExpress" },
        Api: {
          commandName: "Project",
          applicationUrl: "https://localhost:7001;http://localhost:5001",
          launchUrl: "swagger",
          commandLineArgs: '--env "Development Mode"',
          environmentVariables: { ASPNETCORE_ENVIRONMENT: "Development" },
        },
      },
    }),
  );

  test("prefers Project profile by default and builds launch-profile args", () => {
    const resolved = resolveLaunchProfile(sample);
    expect(resolved.profileName).toBe("Api");
    expect(resolved.openUrl).toBe("https://localhost:7001/swagger");
    expect(resolved.env.ASPNETCORE_URLS).toBe("https://localhost:7001;http://localhost:5001");
    expect(buildDotnetRunArgs(resolved)).toEqual([
      "run",
      "--launch-profile",
      "Api",
      "--",
      "--env",
      "Development Mode",
    ]);
  });

  test("switches to --no-launch-profile when env overrides are provided", () => {
    const resolved = resolveLaunchProfile(sample, "Api", { CUSTOM: "1" });
    expect(resolved.hasEnvOverrides).toBe(true);
    expect(resolved.env.CUSTOM).toBe("1");
    expect(buildDotnetRunArgs(resolved)).toEqual([
      "run",
      "--no-launch-profile",
      "--",
      "--env",
      "Development Mode",
    ]);
  });

  test("throws when requested profile is missing", () => {
    expect(() => resolveLaunchProfile(sample, "Missing")).toThrow(/not found/);
  });
});
