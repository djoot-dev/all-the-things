import { afterEach, describe, expect, test } from "bun:test";
import type { HomeCardState, PtyOptions, PtySession } from "@djoot-dev/all-the-things-sdk";
import { createMockHost } from "@djoot-dev/all-the-things-sdk/testing";
import {
  activeTabId,
  closeTerminalTab,
  createTerminalTab,
  disposeTerminalTabs,
  getActiveTab,
  renameTerminalTab,
  restartTerminalTab,
  setTerminalsHost,
  terminalTabs,
} from "../src/state";

interface FakePtyController {
  session: PtySession;
  emitData: (chunk: string) => void;
  emitExit: (code: number | null) => void;
  killed: () => boolean;
}

function createFakePty(id: string, command: string): FakePtyController {
  const dataCbs = new Set<(chunk: string) => void>();
  const exitCbs = new Set<(code: number | null) => void>();
  let isKilled = false;

  const session: PtySession = {
    id,
    command,
    write() {},
    resize() {},
    async getBuffer() {
      return "";
    },
    onData(cb) {
      dataCbs.add(cb);
      return () => dataCbs.delete(cb);
    },
    onExit(cb) {
      exitCbs.add(cb);
      return () => exitCbs.delete(cb);
    },
    kill() {
      isKilled = true;
    },
  };

  return {
    session,
    emitData: (chunk) => dataCbs.forEach((cb) => cb(chunk)),
    emitExit: (code) => exitCbs.forEach((cb) => cb(code)),
    killed: () => isKilled,
  };
}

function makeHost(defaultCommand = "/bin/zsh") {
  let seq = 0;
  const controllers = new Map<string, FakePtyController>();
  const cards: Array<HomeCardState | null> = [];
  const createCalls: PtyOptions[] = [];

  const host = createMockHost({
    pty: {
      create: async (opts) => {
        createCalls.push(opts);
        const id = `pty-${++seq}`;
        const ctrl = createFakePty(id, opts.command ?? defaultCommand);
        controllers.set(id, ctrl);
        return ctrl.session;
      },
      get: (id) => controllers.get(id)?.session,
      list: () => [],
    },
    ui: {
      ...createMockHost().ui,
      setHomeCard(state) {
        cards.push(state);
      },
    },
  });

  setTerminalsHost(host);
  return { host, controllers, cards, createCalls };
}

afterEach(() => {
  disposeTerminalTabs();
});

describe("terminals state", () => {
  test("creates tabs with formatted shell names, custom labels, and updates home card badge", async () => {
    const { host, cards } = makeHost("C:\\Program Files\\PowerShell\\7\\pwsh.exe");

    const t1 = await createTerminalTab(host, 100, 30);
    expect(t1.title).toBe("pwsh 1");
    expect(t1.defaultTitle).toBe("pwsh 1");
    expect(t1.customTitle).toBe(false);
    expect(activeTabId.value).toBe(t1.id);
    expect(getActiveTab()?.id).toBe(t1.id);
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "1 running", tone: "ok" });

    const t2 = await createTerminalTab(host, 120, 40, { label: "API Logs" });
    expect(t2.title).toBe("API Logs");
    expect(t2.customTitle).toBe(true);
    expect(activeTabId.value).toBe(t2.id);
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "2 running", tone: "ok" });
  });

  test("parses OSC 0/2 window titles across split chunks unless tab has a custom title", async () => {
    const { host, controllers } = makeHost("/bin/zsh");
    const tab = await createTerminalTab(host);
    const ctrl = controllers.get(tab.id)!;

    // OSC 2 terminated with BEL (\x07)
    ctrl.emitData("prompt \x1b]2;~/projects/app\x07$ ");
    expect(tab.title).toBe("~/projects/app");

    // OSC 0 split across two chunks and terminated with ST (\x1b\\)
    ctrl.emitData("\x1b]0;bun ");
    expect(tab.title).toBe("~/projects/app");
    ctrl.emitData("test\x1b\\done");
    expect(tab.title).toBe("bun test");

    // Custom rename prevents subsequent OSC overrides
    renameTerminalTab(tab.id, "Pinned Shell");
    expect(tab.title).toBe("Pinned Shell");
    expect(tab.customTitle).toBe(true);

    ctrl.emitData("\x1b]2;ignored-title\x07");
    expect(tab.title).toBe("Pinned Shell");

    // Clearing rename reverts to defaultTitle and re-enables OSC updates
    renameTerminalTab(tab.id, "   ");
    expect(tab.title).toBe("zsh 1");
    expect(tab.customTitle).toBe(false);

    ctrl.emitData("\x1b]2;restored-title\x07");
    expect(tab.title).toBe("restored-title");
  });

  test("tracks PTY exit status and updates home card badge", async () => {
    const { host, controllers, cards } = makeHost();
    const tab = await createTerminalTab(host);
    const ctrl = controllers.get(tab.id)!;

    ctrl.emitExit(130);
    expect(tab.running).toBe(false);
    expect(tab.exitCode).toBe(130);
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "1 exited", tone: "neutral" });
  });

  test("restarts a tab in place, killing the previous session and preserving title preferences", async () => {
    const { host, controllers } = makeHost();
    const t1 = await createTerminalTab(host);
    const oldCtrl = controllers.get(t1.id)!;
    renameTerminalTab(t1.id, "Build");

    const restarted = await restartTerminalTab(host, t1.id, 140, 45);
    expect(restarted).not.toBeNull();
    expect(oldCtrl.killed()).toBe(true);
    expect(restarted!.id).not.toBe(t1.id);
    expect(restarted!.title).toBe("Build");
    expect(restarted!.customTitle).toBe(true);
    expect(activeTabId.value).toBe(restarted!.id);
    expect(terminalTabs.value).toHaveLength(1);

    expect(await restartTerminalTab(host, "missing-id", 80, 24)).toBeNull();
  });

  test("closes tabs, kills sessions, selects fallback active tab, and resets badge when empty", async () => {
    const { host, controllers, cards } = makeHost();
    const t1 = await createTerminalTab(host);
    const t2 = await createTerminalTab(host);
    const t3 = await createTerminalTab(host);

    // Active is t3; closing t3 falls back to t2
    closeTerminalTab(t3.id);
    expect(controllers.get(t3.id)!.killed()).toBe(true);
    expect(activeTabId.value).toBe(t2.id);

    // Closing t2 falls back to t1
    closeTerminalTab(t2.id);
    expect(activeTabId.value).toBe(t1.id);

    // Closing last tab clears activeTabId and resets badge to PTY
    closeTerminalTab(t1.id);
    expect(activeTabId.value).toBeNull();
    expect(terminalTabs.value).toHaveLength(0);
    expect(cards[cards.length - 1]?.badge).toEqual({ label: "PTY", tone: "neutral" });
  });
});
