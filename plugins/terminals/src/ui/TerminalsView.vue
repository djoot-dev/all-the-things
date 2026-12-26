<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Plus, RotateCw, Terminal, X } from "@lucide/vue";
import { useHost, type Unsubscribe } from "@djoot-dev/all-the-things-sdk";
import {
  activeTabId,
  closeTerminalTab,
  createTerminalTab,
  getActiveTab,
  renameTerminalTab,
  restartTerminalTab,
  terminalTabs,
  type TerminalTab,
} from "../state";

const host = useHost();

const containerEl = ref<HTMLDivElement | null>(null);
const errorText = ref<string | null>(null);
const editingTabId = ref<string | null>(null);
const editingTitle = ref("");
const renameInputRef = ref<HTMLInputElement[] | null>(null);
let term: XTerm | null = null;
let fitAddon: FitAddon | null = null;
let unsubTheme: Unsubscribe | undefined;
let unsubSessionData: Unsubscribe | undefined;
let termInputDisposable: { dispose(): void } | undefined;
let resizeObserver: ResizeObserver | undefined;
let attachToken = 0;

const activeTab = computed(() => getActiveTab());

const statusText = computed(() => {
  if (errorText.value) return errorText.value;
  const tab = activeTab.value;
  if (!tab) return "Ready";
  if (tab.running) return tab.command;
  return `Exited (${tab.exitCode ?? "unknown"})`;
});

function readTerminalTheme() {
  const styles = getComputedStyle(document.documentElement);
  return {
    background: styles.getPropertyValue("--term-bg").trim() || "#0b0d11",
    foreground: styles.getPropertyValue("--term-fg").trim() || "#e6edf3",
    cursor: styles.getPropertyValue("--term-cursor").trim() || "#6366f1",
  };
}

function detachSessionView() {
  unsubSessionData?.();
  unsubSessionData = undefined;
}

async function attachTab(tab: TerminalTab | undefined) {
  if (!term) return;
  const token = ++attachToken;
  detachSessionView();
  errorText.value = null;
  term.reset();

  if (!tab) return;

  try {
    const buffered = await tab.session.getBuffer();
    if (token !== attachToken || !term) return;
    if (buffered) {
      term.write(buffered);
    }
  } catch (err) {
    if (token !== attachToken || !term) return;
    const msg = err instanceof Error ? err.message : String(err);
    term.writeln(`\x1b[33m[buffer]\x1b[0m ${msg}`);
  }

  if (token !== attachToken || !term) return;
  unsubSessionData = tab.session.onData((data) => {
    term?.write(data);
  });
  fitAddon?.fit();
  if (tab.running) {
    tab.session.resize(term.cols, term.rows);
  }
  if (!editingTabId.value) {
    term.focus();
  }
}

async function selectTab(tabId: string) {
  if (editingTabId.value === tabId) return;
  if (activeTabId.value === tabId && unsubSessionData) return;
  activeTabId.value = tabId;
  await attachTab(terminalTabs.value.find((t) => t.id === tabId));
}

async function handleNewTab() {
  if (!term) return;
  errorText.value = null;
  try {
    const tab = await createTerminalTab(host, term.cols, term.rows);
    await attachTab(tab);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errorText.value = msg;
    host.ui.notify({
      level: "error",
      title: "Failed to start terminal",
      body: msg,
    });
    term.writeln(`\x1b[33m[error]\x1b[0m ${msg}`);
  }
}

async function handleRestartActive() {
  if (!term) return;
  const tab = activeTab.value;
  if (!tab) {
    await handleNewTab();
    return;
  }
  errorText.value = null;
  try {
    const next = await restartTerminalTab(host, tab.id, term.cols, term.rows);
    await attachTab(next ?? undefined);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errorText.value = msg;
    host.ui.notify({
      level: "error",
      title: "Failed to restart terminal",
      body: msg,
    });
    term.writeln(`\x1b[33m[error]\x1b[0m ${msg}`);
  }
}

function cycleTab(currentId: string, delta: -1 | 1) {
  const list = terminalTabs.value;
  if (list.length <= 1) return;
  const idx = list.findIndex((t) => t.id === currentId);
  if (idx === -1) return;
  const next = list[(idx + delta + list.length) % list.length];
  if (next) void selectTab(next.id);
}

async function handleCloseTab(tabId: string) {
  if (editingTabId.value === tabId) {
    editingTabId.value = null;
  }
  const wasActive = activeTabId.value === tabId;
  closeTerminalTab(tabId);
  if (wasActive) {
    await attachTab(getActiveTab());
  }
}

async function startRename(tab: TerminalTab) {
  editingTabId.value = tab.id;
  editingTitle.value = tab.title;
  await nextTick();
  const input = renameInputRef.value?.[0];
  input?.focus();
  input?.select();
}

function commitRename(tabId: string) {
  if (editingTabId.value !== tabId) return;
  renameTerminalTab(tabId, editingTitle.value);
  editingTabId.value = null;
  term?.focus();
}

function cancelRename() {
  editingTabId.value = null;
  term?.focus();
}

function handleResize() {
  fitAddon?.fit();
  const tab = activeTab.value;
  if (tab?.running && term) {
    tab.session.resize(term.cols, term.rows);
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
    const tab = activeTab.value;
    if (tab?.running) {
      tab.session.write(data);
    }
  });

  resizeObserver = new ResizeObserver(() => handleResize());
  resizeObserver.observe(containerEl.value);

  unsubTheme = host.ui.onThemeChange(() => {
    if (term) term.options.theme = readTerminalTheme();
  });

  const existing = getActiveTab() ?? terminalTabs.value[0];
  if (existing) {
    activeTabId.value = existing.id;
    void attachTab(existing);
  } else {
    void handleNewTab();
  }
});

onBeforeUnmount(() => {
  // Detach only the view listeners so PTY sessions remain alive across navigation.
  attachToken++;
  resizeObserver?.disconnect();
  termInputDisposable?.dispose();
  unsubTheme?.();
  detachSessionView();
  term?.dispose();
  term = null;
});
</script>

<template>
  <div class="flex h-full flex-col">
    <div
      class="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface-elevated px-3"
    >
      <div
        role="tablist"
        aria-label="Terminal sessions"
        class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
      >
        <div
          v-for="tab in terminalTabs"
          :key="tab.id"
          role="tab"
          tabindex="0"
          :aria-selected="tab.id === activeTabId"
          class="group flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors"
          :class="
            tab.id === activeTabId
              ? 'border-border-subtle bg-surface-base text-text-primary'
              : 'border-transparent text-text-muted hover:bg-surface-hover hover:text-text-primary'
          "
          @click="selectTab(tab.id)"
          @keydown.enter.prevent="selectTab(tab.id)"
          @keydown.space.prevent="selectTab(tab.id)"
          @keydown.arrow-left.prevent="cycleTab(tab.id, -1)"
          @keydown.arrow-right.prevent="cycleTab(tab.id, 1)"
        >
          <span
            class="h-1.5 w-1.5 shrink-0 rounded-full"
            :class="tab.running ? 'bg-status-ok' : 'bg-text-muted/50'"
            aria-hidden="true"
          />
          <Terminal class="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
          <input
            v-if="editingTabId === tab.id"
            ref="renameInputRef"
            v-model="editingTitle"
            type="text"
            aria-label="Rename terminal tab"
            class="w-28 rounded border border-accent bg-surface-elevated px-1 py-0.5 text-xs text-text-primary outline-none"
            @click.stop
            @keydown.enter.prevent="commitRename(tab.id)"
            @keydown.escape.prevent="cancelRename"
            @blur="commitRename(tab.id)"
          />
          <span
            v-else
            class="max-w-36 truncate"
            title="Double-click to rename"
            @dblclick.stop="startRename(tab)"
          >
            {{ tab.title }}
          </span>
          <button
            type="button"
            class="ml-0.5 flex h-5 w-5 items-center justify-center rounded text-text-muted opacity-60 hover:bg-surface-hover hover:text-text-primary hover:opacity-100"
            title="Close terminal"
            :aria-label="`Close ${tab.title}`"
            @click.stop="handleCloseTab(tab.id)"
          >
            <X class="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text-primary"
          title="New terminal"
          aria-label="New terminal"
          @click="handleNewTab"
        >
          <Plus class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <span
          class="hidden max-w-52 truncate text-xs text-text-muted sm:inline"
          :title="statusText"
        >
          {{ statusText }}
        </span>
        <button
          type="button"
          title="Restart active terminal"
          class="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-primary hover:bg-surface-hover"
          @click="handleRestartActive"
        >
          <RotateCw class="h-3.5 w-3.5" />
          <span>Restart</span>
        </button>
      </div>
    </div>

    <div
      v-if="terminalTabs.length === 0"
      class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 bg-term-bg p-6 text-center text-sm text-text-muted"
    >
      <p>No active terminal sessions.</p>
      <p
        v-if="errorText"
        role="alert"
        class="max-w-md rounded-md border border-status-error/30 bg-status-error/10 px-3 py-2 font-mono text-xs break-words text-status-error"
      >
        {{ errorText }}
      </p>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
        @click="handleNewTab"
      >
        <Plus class="h-3.5 w-3.5" />
        <span>New Terminal</span>
      </button>
    </div>

    <div
      ref="containerEl"
      class="min-h-0 flex-1 bg-term-bg p-2"
      :class="{ hidden: terminalTabs.length === 0 }"
    />
  </div>
</template>
