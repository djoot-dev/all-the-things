<script setup lang="ts">
import { computed, ref } from "vue";
import { ConfirmButton, CopyButton, PageHeader } from "@all-the-things/ui";
import {
  ChevronDown,
  ChevronRight,
  Play,
  RotateCw,
  Search,
  Square,
  Star,
  Trash2,
  X,
} from "@lucide/vue";
import { useHost } from "@djoot-dev/all-the-things-sdk";
import {
  clearScriptLogs,
  runScript,
  scanScripts,
  scriptsState,
  stopAllScripts,
  stopScript,
  toggleFavorite,
  type ManagedScript,
} from "../runner";
import type { ScriptSource } from "../parsers";

const host = useHost();
const query = ref("");
const activeFilter = ref<"all" | "favorites" | ScriptSource>("all");

const runningCount = computed(
  () => scriptsState.items.filter((i) => i.status === "running").length,
);

const availableSources = computed(() => {
  const set = new Set<ScriptSource>();
  for (const item of scriptsState.items) set.add(item.script.source);
  return Array.from(set);
});

const filteredItems = computed(() => {
  const q = query.value.trim().toLowerCase();
  return scriptsState.items
    .filter((item) => {
      if (activeFilter.value === "favorites" && !item.favorite) return false;
      if (
        activeFilter.value !== "all" &&
        activeFilter.value !== "favorites" &&
        item.script.source !== activeFilter.value
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.script.name.toLowerCase().includes(q) ||
        item.script.preview.toLowerCase().includes(q) ||
        (item.script.description?.toLowerCase().includes(q) ?? false)
      );
    })
    .sort((a, b) => Number(b.favorite) - Number(a.favorite));
});

function statusDot(item: ManagedScript): string {
  if (item.status === "running") return "bg-status-ok animate-pulse";
  if (item.status === "ok") return "bg-status-ok";
  if (item.status === "error") return "bg-status-error";
  return "bg-text-muted/40";
}

function formatDuration(ms?: number): string {
  if (ms === undefined) return "";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function logText(item: ManagedScript): string {
  return item.logs.map((l) => l.text).join("\n");
}
</script>

<template>
  <div class="flex h-full flex-col gap-5 overflow-y-auto p-6">
    <PageHeader
      :icon="Play"
      title="Scripts"
      :subtitle="`${scriptsState.items.length} discovered · ${scriptsState.packageManager}`"
    >
      <template #actions>
        <ConfirmButton
          v-if="runningCount > 0"
          confirm-label="Stop All?"
          title="Stop all running scripts"
          aria-label="Stop all running scripts"
          @confirm="stopAllScripts()"
        >
          <template #icon>
            <Square class="h-3.5 w-3.5" />
          </template>
          <span>Stop All ({{ runningCount }})</span>
        </ConfirmButton>
        <button
          type="button"
          :disabled="scriptsState.loading"
          class="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 text-xs text-text-primary transition-colors hover:bg-surface-hover active:scale-[0.98] disabled:opacity-50"
          @click="scanScripts()"
        >
          <RotateCw class="h-3.5 w-3.5" :class="scriptsState.loading ? 'animate-spin' : ''" />
          <span>Rescan</span>
        </button>
      </template>
    </PageHeader>

    <div
      v-if="scriptsState.error"
      role="alert"
      class="flex items-start justify-between gap-3 rounded-lg border border-status-error/40 bg-surface-elevated px-4 py-3 text-xs text-status-error"
    >
      <span class="min-w-0 font-mono break-words">{{ scriptsState.error }}</span>
      <button
        type="button"
        class="shrink-0 rounded p-0.5 text-text-muted hover:bg-surface-hover hover:text-text-primary"
        aria-label="Dismiss error"
        @click="scriptsState.error = ''"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-52 flex-1">
        <Search class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
        <input
          v-model="query"
          type="text"
          aria-label="Filter scripts"
          placeholder="Filter scripts..."
          class="w-full rounded-md border border-border-subtle bg-surface-elevated py-1.5 pr-7 pl-8 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          @keydown.escape="query = ''"
        />
        <button
          v-if="query"
          type="button"
          class="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-primary"
          aria-label="Clear script filter"
          @click="query = ''"
        >
          <X class="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-1">
        <button
          type="button"
          :aria-pressed="activeFilter === 'all'"
          class="rounded-md px-2.5 py-1 text-xs transition-colors"
          :class="
            activeFilter === 'all'
              ? 'bg-accent/15 text-accent font-medium'
              : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
          "
          @click="activeFilter = 'all'"
        >
          All
        </button>
        <button
          type="button"
          :aria-pressed="activeFilter === 'favorites'"
          class="rounded-md px-2.5 py-1 text-xs transition-colors"
          :class="
            activeFilter === 'favorites'
              ? 'bg-accent/15 text-accent font-medium'
              : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
          "
          @click="activeFilter = 'favorites'"
        >
          Favorites
        </button>
        <button
          v-for="source in availableSources"
          :key="source"
          type="button"
          :aria-pressed="activeFilter === source"
          class="rounded-md px-2.5 py-1 text-xs transition-colors"
          :class="
            activeFilter === source
              ? 'bg-accent/15 text-accent font-medium'
              : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
          "
          @click="activeFilter = source"
        >
          {{ source }}
        </button>
      </div>
    </div>

    <div
      v-if="scriptsState.loading && scriptsState.items.length === 0"
      class="rounded-lg border border-border-subtle bg-surface-elevated p-6 text-center text-xs text-text-muted"
    >
      Scanning workspace scripts...
    </div>

    <div
      v-else-if="filteredItems.length === 0"
      class="rounded-lg border border-border-subtle bg-surface-elevated p-6 text-center text-xs text-text-muted"
    >
      {{
        scriptsState.items.length === 0
          ? "No scripts found in package.json, Makefile, justfile, or plugins.scripts.custom."
          : "No scripts match the current filter."
      }}
    </div>

    <div v-else class="flex flex-col gap-2">
      <div
        v-for="item in filteredItems"
        :key="item.script.id"
        class="overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div class="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded text-text-muted hover:bg-surface-hover hover:text-text-primary"
              :title="item.expanded ? 'Collapse logs' : 'Expand logs'"
              :aria-label="`${item.expanded ? 'Collapse' : 'Expand'} logs for ${item.script.name}`"
              :aria-expanded="item.expanded"
              @click="item.expanded = !item.expanded"
            >
              <ChevronDown v-if="item.expanded" class="h-4 w-4" aria-hidden="true" />
              <ChevronRight v-else class="h-4 w-4" aria-hidden="true" />
            </button>
            <span class="h-2 w-2 shrink-0 rounded-full" :class="statusDot(item)" />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="truncate text-sm font-medium text-text-primary">
                  {{ item.script.name }}
                </span>
                <span
                  class="shrink-0 rounded border border-border-subtle px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
                >
                  {{ item.script.source }}
                </span>
                <span
                  v-if="item.durationMs !== undefined && item.status !== 'running'"
                  class="shrink-0 font-mono text-[10px]"
                  :class="item.status === 'error' ? 'text-status-error' : 'text-text-muted'"
                >
                  {{ formatDuration(item.durationMs) }}
                  <template v-if="item.exitCode !== undefined && item.exitCode !== null">
                    (exit {{ item.exitCode }})
                  </template>
                </span>
              </div>
              <p class="truncate font-mono text-[11px] text-text-muted">
                {{ item.script.description || item.script.preview }}
              </p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="rounded p-1.5 transition-colors hover:bg-surface-hover"
              :class="item.favorite ? 'text-status-warn' : 'text-text-muted hover:text-text-primary'"
              :title="item.favorite ? 'Remove favorite' : 'Pin as favorite'"
              :aria-label="item.favorite ? `Remove ${item.script.name} from favorites` : `Pin ${item.script.name} as favorite`"
              :aria-pressed="item.favorite"
              @click="toggleFavorite(item.script.id)"
            >
              <Star class="h-3.5 w-3.5" :fill="item.favorite ? 'currentColor' : 'none'" aria-hidden="true" />
            </button>

            <button
              v-if="item.status === 'running'"
              type="button"
              class="inline-flex items-center gap-1 rounded-md border border-status-error/40 bg-surface-base px-2.5 py-1 text-xs text-status-error transition-colors hover:bg-surface-hover"
              @click="stopScript(item.script.id)"
            >
              <Square class="h-3 w-3" />
              <span>Stop</span>
            </button>
            <button
              v-else
              type="button"
              class="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-primary transition-colors hover:border-accent/40 hover:bg-surface-hover"
              @click="runScript(item.script.id)"
            >
              <Play class="h-3 w-3 text-accent" />
              <span>Run</span>
            </button>
          </div>
        </div>

        <div
          v-if="item.expanded"
          class="border-t border-border-subtle bg-term-bg px-4 py-2.5"
        >
          <div class="mb-2 flex items-center justify-between gap-2 text-[11px] text-text-muted">
            <span class="min-w-0 truncate font-mono" :title="item.script.preview">{{ item.script.preview }}</span>
            <div class="flex shrink-0 items-center gap-2">
              <CopyButton
                :text="logText(item)"
                title="Copy logs"
                @error="host.ui.notify({ level: 'warn', title: 'Could not access clipboard' })"
              />
              <button
                type="button"
                class="inline-flex items-center gap-1 hover:text-status-error"
                title="Clear logs"
                @click="clearScriptLogs(item.script.id)"
              >
                <Trash2 class="h-3 w-3" />
                <span>Clear</span>
              </button>
            </div>
          </div>
          <pre
            class="max-h-64 overflow-y-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-term-fg"
          ><template v-if="item.logs.length === 0"><span class="text-text-muted">No output yet.</span></template><template v-else><span
            v-for="(line, idx) in item.logs"
            :key="idx"
            class="block"
            :class="line.stream === 'stderr' ? 'text-status-error' : ''"
          >{{ line.text }}</span></template></pre>
        </div>
      </div>
    </div>
  </div>
</template>
