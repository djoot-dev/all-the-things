<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Plus, Terminal } from "@lucide/vue";
import type { PtySession, Unsubscribe } from "@all-the-things/plugin-sdk";
import { getTerminalsHost } from "../index";

const containerEl = ref<HTMLDivElement | null>(null);
const statusText = ref("Ready");
let term: XTerm | null = null;
let fitAddon: FitAddon | null = null;
let session: PtySession | null = null;
let unsubTheme: Unsubscribe | undefined;
let unsubSessionData: Unsubscribe | undefined;
let unsubSessionExit: Unsubscribe | undefined;
let termInputDisposable: { dispose(): void } | undefined;
let resizeObserver: ResizeObserver | undefined;

function readTerminalTheme() {
  const styles = getComputedStyle(document.documentElement);
  return {
    background: styles.getPropertyValue("--term-bg").trim() || "#0b0d11",
    foreground: styles.getPropertyValue("--term-fg").trim() || "#e6edf3",
    cursor: styles.getPropertyValue("--term-cursor").trim() || "#6366f1",
  };
}

function cleanupSession() {
  unsubSessionData?.();
  unsubSessionData = undefined;
  unsubSessionExit?.();
  unsubSessionExit = undefined;
  session?.kill();
  session = null;
}

async function spawnShell() {
  const host = getTerminalsHost();
  if (!host || !term) return;

  const defaultShell =
    host.workspace.platform === "windows" ? "pwsh" : "/bin/zsh";

  try {
    cleanupSession();
    term.reset();
    session = await host.pty.create({
      command: defaultShell,
      cols: term.cols,
      rows: term.rows,
      label: defaultShell,
    });
    statusText.value = `Connected (${defaultShell})`;
    unsubSessionData = session.onData((data) => term?.write(data));
    unsubSessionExit = session.onExit((code) => {
      statusText.value = `Exited (${code ?? "unknown"})`;
    });
    term.focus();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    statusText.value = "Desktop runtime required for live PTY";
    term.writeln(`\x1b[33m[preview]\x1b[0m ${msg}`);
  }
}

function handleResize() {
  fitAddon?.fit();
  if (session && term) {
    session.resize(term.cols, term.rows);
  }
}

onMounted(() => {
  if (!containerEl.value) return;

  term = new XTerm({
    fontFamily: '"Cascadia Code", "JetBrains Mono", ui-monospace, Menlo, monospace',
    fontSize: 13,
    cursorBlink: true,
    theme: readTerminalTheme(),
  });
  fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  term.loadAddon(new SearchAddon());
  term.loadAddon(new WebLinksAddon());
  term.open(containerEl.value);
  fitAddon.fit();

  termInputDisposable = term.onData((data) => {
    session?.write(data);
  });

  resizeObserver = new ResizeObserver(() => handleResize());
  resizeObserver.observe(containerEl.value);

  const host = getTerminalsHost();
  unsubTheme = host?.ui.onThemeChange(() => {
    if (term) term.options.theme = readTerminalTheme();
  });

  void spawnShell();
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  termInputDisposable?.dispose();
  unsubTheme?.();
  cleanupSession();
  term?.dispose();
});
</script>

<template>
  <div class="flex h-full flex-col">
    <div
      class="flex h-11 shrink-0 items-center justify-between border-b border-border-subtle bg-surface-elevated px-4"
    >
      <div class="flex items-center gap-2 text-sm font-medium text-text-primary">
        <Terminal class="h-4 w-4 text-accent" />
        <span>Interactive Terminal</span>
        <span class="text-xs font-normal text-text-muted">{{ statusText }}</span>
      </div>
      <button
        type="button"
        class="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-primary hover:bg-surface-hover"
        @click="spawnShell"
      >
        <Plus class="h-3.5 w-3.5" />
        <span>Restart Shell</span>
      </button>
    </div>
    <div ref="containerEl" class="min-h-0 flex-1 bg-term-bg p-2" />
  </div>
</template>
