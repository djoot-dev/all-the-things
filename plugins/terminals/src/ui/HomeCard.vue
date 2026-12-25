<script setup lang="ts">
import { useHost } from "@djoot-dev/all-the-things-sdk";
import { activeTabId, terminalTabs } from "../state";

const host = useHost();

function openTab(tabId: string) {
  activeTabId.value = tabId;
  host.ui.navigate("terminals");
}
</script>

<template>
  <div
    class="rounded-md border border-border-subtle bg-term-bg px-3 py-2 font-mono text-[11px] text-term-fg"
  >
    <div v-if="terminalTabs.length === 0">&gt; Interactive shell ready</div>
    <ul v-else class="space-y-1">
      <li v-for="tab in terminalTabs" :key="tab.id">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left hover:bg-surface-hover/40"
          @click.stop="openTab(tab.id)"
        >
          <span class="flex min-w-0 items-center gap-2">
            <span
              class="h-1.5 w-1.5 shrink-0 rounded-full"
              :class="tab.running ? 'bg-status-ok' : 'bg-text-muted/50'"
            />
            <span class="truncate">{{ tab.title }}</span>
          </span>
          <span class="shrink-0 text-[10px] text-text-muted">
            {{ tab.running ? "running" : `exited (${tab.exitCode ?? "?"})` }}
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
