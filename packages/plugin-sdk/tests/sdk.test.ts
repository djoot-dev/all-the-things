import { describe, expect, test } from "bun:test";
import { createMockHost, definePlugin, resolvePath, stripAnsi } from "../src/index";

describe("stripAnsi", () => {
  test("removes CSI color and cursor codes", () => {
    expect(stripAnsi("\x1b[32mOK\x1b[0m \x1b[1;31mFAIL\x1b[0m")).toBe("OK FAIL");
  });

  test("removes OSC sequences", () => {
    expect(stripAnsi("\x1b]0;Window Title\x07hello\x1b]8;;https://example.com\x1b\\link")).toBe(
      "hellolink",
    );
  });

  test("leaves plain text unchanged", () => {
    expect(stripAnsi("plain log output 123")).toBe("plain log output 123");
  });
});

describe("resolvePath", () => {
  test("joins relative paths on unix workspaces", () => {
    const host = { workspace: { path: "/Users/dev/project/", name: "project", platform: "macos" as const } };
    expect(resolvePath(host, "src/index.ts")).toBe("/Users/dev/project/src/index.ts");
    expect(resolvePath(host, "./package.json")).toBe("/Users/dev/project/package.json");
  });

  test("preserves absolute unix and windows paths", () => {
    const host = { workspace: { path: "/Users/dev/project", name: "project", platform: "linux" as const } };
    expect(resolvePath(host, "/etc/hosts")).toBe("/etc/hosts");
    expect(resolvePath(host, "C:\\Users\\dev\\file.txt")).toBe("C:\\Users\\dev\\file.txt");
  });

  test("uses backslash separator for windows workspace roots", () => {
    const host = { workspace: { path: "C:\\work\\repo\\", name: "repo", platform: "windows" as const } };
    expect(resolvePath(host, ".\\apps\\desktop")).toBe("C:\\work\\repo\\apps\\desktop");
  });
});

describe("definePlugin and createMockHost", () => {
  test("definePlugin returns the plugin definition verbatim", () => {
    const plugin = definePlugin({
      manifest: {
        id: "sample",
        name: "Sample",
        version: "0.1.0",
        capabilities: ["events"],
      },
      activate() {},
    });
    expect(plugin.manifest.id).toBe("sample");
  });

  test("createMockHost supports events, storage, secrets, config, and overrides", async () => {
    const host = createMockHost({ pluginId: "test-plugin" });

    expect(host.pluginId).toBe("test-plugin");

    await host.storage.set("k", { a: 1 });
    expect(await host.storage.get<{ a: number }>("k")).toEqual({ a: 1 });

    await host.secrets.set("token", "s3cr3t");
    expect(await host.secrets.get("token")).toBe("s3cr3t");
    await host.secrets.delete("token");
    expect(await host.secrets.get("token")).toBeNull();

    const received: number[] = [];
    const unsub = host.events.on<number>("tick", (n) => received.push(n));
    host.events.emit("tick", 1);
    unsub();
    host.events.emit("tick", 2);
    expect(received).toEqual([1]);

    await host.config.set({ port: 3000 });
    expect(await host.config.get<{ port: number }>()).toEqual({ port: 3000 });
  });
});
