import { ref } from "vue";
import type { HostAPI, PtySession, Unsubscribe } from "@djoot-dev/all-the-things-sdk";

export interface TerminalTab {
  id: string;
  title: string;
  defaultTitle: string;
  customTitle: boolean;
  command: string;
  createOpts?: Omit<CreateTerminalTabOptions, "cols" | "rows">;
  running: boolean;
  exitCode: number | null;
  session: PtySession;
  unsubData?: Unsubscribe;
  unsubExit?: Unsubscribe;
}

/** Extracts the latest OSC 0/2 window title from a PTY data chunk. */
function createTitleParser(onTitle: (title: string) => void): (chunk: string) => void {
  let carry = "";
  const oscPattern = /\x1b\][02];([^\x07\x1b]*)(?:\x07|\x1b\\)/g;

  return (chunk: string) => {
    const text = carry + chunk;
    carry = "";

    let lastTitle: string | null = null;
    oscPattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = oscPattern.exec(text)) !== null) {
      const cleaned = match[1].trim();
      if (cleaned) lastTitle = cleaned;
    }

    if (lastTitle) {
      onTitle(lastTitle);
    }

    const lastOscStart = text.lastIndexOf("\x1b]");
    if (lastOscStart !== -1 && lastOscStart >= text.length - 256) {
      const tail = text.slice(lastOscStart);
      if (!tail.includes("\x07") && !tail.includes("\x1b\\")) {
        carry = tail;
      }
    }
  };
}

function attachTabListeners(tab: TerminalTab): void {
  const parseTitle = createTitleParser((title) => {
    if (!tab.customTitle) {
      tab.title = title;
    }
  });
  tab.unsubData = tab.session.onData(parseTitle);
  tab.unsubExit = tab.session.onExit((code) => {
    tab.running = false;
    tab.exitCode = code;
    updateHomeCardBadge();
  });
}

function detachTabListeners(tab: TerminalTab): void {
  tab.unsubData?.();
  tab.unsubData = undefined;
  tab.unsubExit?.();
  tab.unsubExit = undefined;
}

/** Reactive tab state kept outside the view so PTY sessions survive route switches. */
export const terminalTabs = ref<TerminalTab[]>([]);
export const activeTabId = ref<string | null>(null);
let nextTabNumber = 1;
let terminalsHost: HostAPI | undefined;

export function setTerminalsHost(host: HostAPI | undefined): void {
  terminalsHost = host;
  updateHomeCardBadge();
}

export function updateHomeCardBadge(): void {
  if (!terminalsHost) return;
  const total = terminalTabs.value.length;
  const running = terminalTabs.value.filter((t) => t.running).length;
  if (total === 0) {
    terminalsHost.ui.setHomeCard({ badge: { label: "PTY", tone: "neutral" } });
  } else if (running > 0) {
    terminalsHost.ui.setHomeCard({ badge: { label: `${running} running`, tone: "ok" } });
  } else {
    terminalsHost.ui.setHomeCard({ badge: { label: `${total} exited`, tone: "neutral" } });
  }
}

function formatShellName(command: string): string {
  const parts = command.split(/[\\/]/);
  const name = parts[parts.length - 1] || command;
  return name.replace(/\.exe$/i, "");
}

export function getActiveTab(): TerminalTab | undefined {
  return terminalTabs.value.find((tab) => tab.id === activeTabId.value);
}

export interface CreateTerminalTabOptions {
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  label?: string;
  cols?: number;
  rows?: number;
}

export async function createTerminalTab(
  host: HostAPI,
  cols = 120,
  rows = 30,
  opts?: CreateTerminalTabOptions,
): Promise<TerminalTab> {
  const session = await host.pty.create({
    command: opts?.command,
    args: opts?.args,
    cwd: opts?.cwd,
    env: opts?.env,
    label: opts?.label,
    cols: opts?.cols ?? cols,
    rows: opts?.rows ?? rows,
  });
  const defaultTitle = opts?.label?.trim() || `${formatShellName(session.command)} ${nextTabNumber++}`;
  const tab: TerminalTab = {
    id: session.id,
    title: defaultTitle,
    defaultTitle,
    customTitle: Boolean(opts?.label?.trim()),
    command: session.command,
    createOpts: opts
      ? {
          command: opts.command,
          args: opts.args ? [...opts.args] : undefined,
          cwd: opts.cwd,
          env: opts.env ? { ...opts.env } : undefined,
          label: opts.label,
        }
      : undefined,
    running: true,
    exitCode: null,
    session,
  };
  terminalTabs.value.push(tab);
  attachTabListeners(terminalTabs.value[terminalTabs.value.length - 1]);
  activeTabId.value = tab.id;
  updateHomeCardBadge();
  return terminalTabs.value[terminalTabs.value.length - 1];
}

export async function restartTerminalTab(
  host: HostAPI,
  tabId: string,
  cols: number,
  rows: number,
): Promise<TerminalTab | null> {
  const index = terminalTabs.value.findIndex((t) => t.id === tabId);
  if (index === -1) return null;

  const previous = terminalTabs.value[index];
  detachTabListeners(previous);
  previous.session.kill();

  const session = await host.pty.create({
    command: previous.createOpts?.command,
    args: previous.createOpts?.args,
    cwd: previous.createOpts?.cwd,
    env: previous.createOpts?.env,
    label: previous.createOpts?.label,
    cols,
    rows,
  });
  const next: TerminalTab = {
    id: session.id,
    title: previous.customTitle ? previous.title : previous.defaultTitle,
    defaultTitle: previous.defaultTitle,
    customTitle: previous.customTitle,
    command: session.command,
    createOpts: previous.createOpts,
    running: true,
    exitCode: null,
    session,
  };
  terminalTabs.value.splice(index, 1, next);
  attachTabListeners(terminalTabs.value[index]);
  if (activeTabId.value === tabId) {
    activeTabId.value = next.id;
  }
  updateHomeCardBadge();
  return terminalTabs.value[index];
}

export function renameTerminalTab(tabId: string, name: string): void {
  const tab = terminalTabs.value.find((t) => t.id === tabId);
  if (!tab) return;
  const trimmed = name.trim();
  if (trimmed) {
    tab.title = trimmed;
    tab.customTitle = true;
  } else {
    tab.title = tab.defaultTitle;
    tab.customTitle = false;
  }
}

export function closeTerminalTab(tabId: string): void {
  const index = terminalTabs.value.findIndex((t) => t.id === tabId);
  if (index === -1) return;

  const [removed] = terminalTabs.value.splice(index, 1);
  detachTabListeners(removed);
  removed.session.kill();

  if (activeTabId.value === tabId) {
    const fallback = terminalTabs.value[index] ?? terminalTabs.value[index - 1] ?? null;
    activeTabId.value = fallback?.id ?? null;
  }
  updateHomeCardBadge();
}

export function disposeTerminalTabs(): void {
  for (const tab of terminalTabs.value) {
    detachTabListeners(tab);
  }
  terminalTabs.value = [];
  activeTabId.value = null;
  nextTabNumber = 1;
  terminalsHost = undefined;
}
