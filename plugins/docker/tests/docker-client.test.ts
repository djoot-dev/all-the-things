import { afterEach, describe, expect, test } from "bun:test";
import type {
  HomeCardState,
  NotifyOptions,
  ProcessHandle,
  SpawnOptions,
} from "@djoot-dev/all-the-things-sdk";
import { createMockHost } from "@djoot-dev/all-the-things-sdk/testing";
import {
  activeLogContainerId,
  closeOutputPane,
  composeFile,
  containers,
  detectComposeFile,
  disposeDocker,
  errorKind,
  errorMessage,
  isWorkspaceContainer,
  loading,
  openContainerShell,
  outputLines,
  outputMode,
  outputTitle,
  refreshDocker,
  runContainerAction,
  runningCount,
  setDockerHost,
  streamActive,
  streamContainerLogs,
  totalCount,
  workspaceProjectName,
} from "../src/docker-client";

interface FakeProcessController {
  handle: ProcessHandle;
  emitStdout: (chunk: string) => void;
  emitStderr: (chunk: string) => void;
  emitExit: (code: number | null) => void;
  killed: () => boolean;
}

function createFakeProcess(id = "proc-1"): FakeProcessController {
  const stdoutCbs = new Set<(c: string) => void>();
  const stderrCbs = new Set<(c: string) => void>();
  const exitCbs = new Set<(code: number | null) => void>();
  let isKilled = false;

  const handle: ProcessHandle = {
    id,
    onStdout(cb) {
      stdoutCbs.add(cb);
      return () => stdoutCbs.delete(cb);
    },
    onStderr(cb) {
      stderrCbs.add(cb);
      return () => stderrCbs.delete(cb);
    },
    onExit(cb) {
      exitCbs.add(cb);
      return () => exitCbs.delete(cb);
    },
    async write() {},
    async kill() {
      isKilled = true;
    },
  };

  return {
    handle,
    emitStdout: (chunk) => stdoutCbs.forEach((cb) => cb(chunk)),
    emitStderr: (chunk) => stderrCbs.forEach((cb) => cb(chunk)),
    emitExit: (code) => exitCbs.forEach((cb) => cb(code)),
    killed: () => isKilled,
  };
}

function createImmediateProcess(result: {
  code: number | null;
  stdout?: string;
  stderr?: string;
}): ProcessHandle {
  const ctrl = createFakeProcess();
  setTimeout(() => {
    if (result.stdout) ctrl.emitStdout(result.stdout);
    if (result.stderr) ctrl.emitStderr(result.stderr);
    ctrl.emitExit(result.code);
  }, 0);
  return ctrl.handle;
}

afterEach(() => {
  closeOutputPane();
  disposeDocker();
  loading.value = false;
  containers.value = [];
  errorKind.value = null;
  errorMessage.value = null;
  composeFile.value = null;
});

describe("docker-client", () => {
  test("parses docker ps JSON lines, dedupes ports, sorts containers, and updates home card", async () => {
    const cards: Array<HomeCardState | null> = [];
    const psOutput = [
      JSON.stringify({
        ID: "c2",
        Names: "/web-app",
        Image: "nginx:alpine",
        State: "Running",
        Status: "Up 2 hours",
        Ports:
          "0.0.0.0:8080->80/tcp, [::]:8080->80/tcp, 127.0.0.1:5353->5353/udp, 9000/tcp",
        Labels:
          "com.docker.compose.project=myproj,com.docker.compose.service=web,com.docker.compose.project.working_dir=/workspace/sub",
      }),
      "not-valid-json",
      JSON.stringify({
        ID: "c1",
        Names: "api-db",
        Image: "postgres:16",
        State: "exited",
        Status: "Exited (0) 5 minutes ago",
        Ports: "",
        Labels: "",
      }),
    ].join("\n");

    const host = createMockHost({
      workspace: { name: "demo", path: "/workspace", platform: "linux" },
      process: {
        spawn: async () => createImmediateProcess({ code: 0, stdout: psOutput }),
        list: async () => [],
        kill: async () => {},
      },
      ui: {
        ...createMockHost().ui,
        setHomeCard(state) {
          cards.push(state);
        },
      },
    });

    setDockerHost(host);
    await refreshDocker();

    expect(errorKind.value).toBeNull();
    expect(totalCount.value).toBe(2);
    expect(runningCount.value).toBe(1);
    expect(containers.value.map((c) => c.names)).toEqual(["api-db", "web-app"]);

    const web = containers.value[1];
    expect(web.state).toBe("running");
    expect(web.ports).toEqual([
      { label: "8080:80", hostPort: 8080, url: "http://localhost:8080" },
      { label: "5353:5353", hostPort: 5353, url: undefined },
      { label: "9000/tcp" },
    ]);
    expect(web.composeProject).toBe("myproj");
    expect(web.composeService).toBe("web");
    expect(isWorkspaceContainer(web)).toBe(true);
    expect(isWorkspaceContainer(containers.value[0])).toBe(false);
    expect(workspaceProjectName.value).toBe("myproj");

    const latestCard = cards[cards.length - 1];
    expect(latestCard?.badge).toEqual({ label: "1/2 running", tone: "ok" });
  });

  test("classifies missing CLI, stopped daemon, and generic errors", async () => {
    const cards: Array<HomeCardState | null> = [];
    let nextSpawn: () => Promise<ProcessHandle> = async () => {
      throw new Error("failed to spawn 'docker': No such file or directory (os error 2)");
    };

    const host = createMockHost({
      process: {
        spawn: () => nextSpawn(),
        list: async () => [],
        kill: async () => {},
      },
      ui: {
        ...createMockHost().ui,
        setHomeCard(state) {
          cards.push(state);
        },
      },
    });

    setDockerHost(host);
    await refreshDocker();
    expect(errorKind.value).toBe("not-installed");
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "No CLI", tone: "warn" });

    nextSpawn = async () =>
      createImmediateProcess({
        code: 1,
        stderr: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock.",
      });
    await refreshDocker();
    expect(errorKind.value).toBe("daemon-stopped");
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "Offline", tone: "warn" });

    nextSpawn = async () =>
      createImmediateProcess({
        code: 1,
        stderr: "permission denied while trying to access context",
      });
    await refreshDocker();
    expect(errorKind.value).toBe("error");
    expect(errorMessage.value).toContain("permission denied");
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "Error", tone: "error" });
  });

  test("detects configured composeFile or falls back to standard candidates", async () => {
    const existing = new Set<string>(["/workspace/docker-compose.yml"]);
    const base = createMockHost({
      workspace: { name: "demo", path: "/workspace", platform: "linux" },
      fs: {
        ...createMockHost().fs,
        exists: async (p) => existing.has(p),
      },
    });
    setDockerHost(base);

    expect(await detectComposeFile()).toBe("docker-compose.yml");
    expect(composeFile.value).toBe("docker-compose.yml");

    await base.config.set({ composeFile: "infra/custom.compose.yaml" });
    expect(await detectComposeFile()).toBeNull();

    existing.add("/workspace/infra/custom.compose.yaml");
    expect(await detectComposeFile()).toBe("infra/custom.compose.yaml");
  });

  test("streams container logs with ANSI stripping and stops stream when container is removed", async () => {
    const spawned: SpawnOptions[] = [];
    const logProc = createFakeProcess("logs-1");

    const host = createMockHost({
      process: {
        spawn: async (opts) => {
          spawned.push(opts);
          if (opts.args?.[0] === "logs") return logProc.handle;
          return createImmediateProcess({ code: 0, stdout: "" });
        },
        list: async () => [],
        kill: async () => {},
      },
    });

    setDockerHost(host);
    const container = {
      id: "abc123",
      names: "worker",
      image: "node:22",
      state: "running",
      status: "Up 1m",
      ports: [],
    };

    await streamContainerLogs(container);
    expect(outputMode.value).toBe("logs");
    expect(outputTitle.value).toBe("Logs · worker");
    expect(activeLogContainerId.value).toBe("abc123");
    expect(streamActive.value).toBe(true);

    logProc.emitStdout("\x1b[32mready\x1b[0m\nline ");
    logProc.emitStderr("two\n");
    expect(outputLines.value).toEqual(["ready", "line two", ""]);

    const removed = await runContainerAction(container, "rm");
    expect(removed).toBe(true);
    expect(logProc.killed()).toBe(true);
    expect(streamActive.value).toBe(false);
    expect(spawned.some((s) => s.args?.[0] === "rm" && s.args?.[1] === "-f")).toBe(true);
  });

  test("openContainerShell invokes terminals plugin when installed and warns otherwise", async () => {
    const notifications: NotifyOptions[] = [];
    const invoked: Array<{ pluginId: string; action: string; args: unknown }> = [];
    let terminalsInstalled = false;

    const host = createMockHost({
      plugins: {
        registerAction: () => () => {},
        isInstalled: (id) => id === "terminals" && terminalsInstalled,
        invoke: async <T = unknown>(pluginId: string, action: string, args?: unknown) => {
          invoked.push({ pluginId, action, args });
          return undefined as T;
        },
      },
      ui: {
        ...createMockHost().ui,
        notify(opts) {
          notifications.push(opts);
        },
      },
    });

    setDockerHost(host);
    const container = {
      id: "c99",
      names: "db",
      image: "postgres:16",
      state: "running",
      status: "Up 1m",
      ports: [],
    };

    await openContainerShell(container);
    expect(invoked).toHaveLength(0);
    expect(notifications[0]?.level).toBe("warn");

    terminalsInstalled = true;
    await openContainerShell(container);
    expect(invoked).toEqual([
      {
        pluginId: "terminals",
        action: "open",
        args: {
          command: "docker",
          args: ["exec", "-it", "c99", "sh"],
          label: "db",
        },
      },
    ]);
  });
});
