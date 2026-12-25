import { describe, expect, test } from "bun:test";
import {
  detectPackageManagerCommand,
  parseJustfileRecipes,
  parseMakefileTargets,
  parsePackageJsonScripts,
} from "../src/parsers";

describe("detectPackageManagerCommand", () => {
  test("uses direct invocation for yarn and `run` for bun/pnpm/npm", () => {
    expect(detectPackageManagerCommand("yarn", "dev")).toEqual({
      command: "yarn",
      args: ["dev"],
      preview: "yarn dev",
    });
    expect(detectPackageManagerCommand("bun", "test")).toEqual({
      command: "bun",
      args: ["run", "test"],
      preview: "bun run test",
    });
  });
});

describe("parsePackageJsonScripts", () => {
  test("extracts scripts and ignores malformed JSON", () => {
    const json = JSON.stringify({
      name: "demo",
      scripts: { dev: "vite", build: "vite build" },
    });

    expect(parsePackageJsonScripts(json, "pnpm")).toEqual([
      {
        id: "package.json:dev",
        name: "dev",
        source: "package.json",
        command: "pnpm",
        args: ["run", "dev"],
        preview: "pnpm run dev",
        description: "vite",
      },
      {
        id: "package.json:build",
        name: "build",
        source: "package.json",
        command: "pnpm",
        args: ["run", "build"],
        preview: "pnpm run build",
        description: "vite build",
      },
    ]);

    expect(parsePackageJsonScripts("{not valid json", "bun")).toEqual([]);
  });
});

describe("parseMakefileTargets", () => {
  test("parses targets with ## descriptions and skips special/dot targets and assignments", () => {
    const makefile = [
      ".PHONY: build test",
      "CC := gcc",
      "# comment",
      "build: ## Compile the project",
      "\t$(CC) main.c",
      ".internal:",
      "\techo hidden",
      "test: build ## Run unit tests",
      "\t./run-tests",
    ].join("\n");

    expect(parseMakefileTargets(makefile)).toEqual([
      {
        id: "Makefile:build",
        name: "build",
        source: "Makefile",
        command: "make",
        args: ["build"],
        preview: "make build",
        description: "Compile the project",
      },
      {
        id: "Makefile:test",
        name: "test",
        source: "Makefile",
        command: "make",
        args: ["test"],
        preview: "make test",
        description: "Run unit tests",
      },
    ]);
  });
});

describe("parseJustfileRecipes", () => {
  test("parses recipes, doc comments, skips private recipes and variables", () => {
    const justfile = [
      "set shell := ['bash', '-cu']",
      "version := '1.0.0'",
      "",
      "# Build release binary",
      "build target='debug':",
      "  cargo build",
      "",
      "_helper:",
      "  echo private",
      "",
      "@check:",
      "  cargo clippy",
    ].join("\n");

    expect(parseJustfileRecipes(justfile)).toEqual([
      {
        id: "justfile:build",
        name: "build",
        source: "justfile",
        command: "just",
        args: ["build"],
        preview: "just build",
        description: "Build release binary",
      },
      {
        id: "justfile:check",
        name: "check",
        source: "justfile",
        command: "just",
        args: ["check"],
        preview: "just check",
        description: undefined,
      },
    ]);
  });
});
