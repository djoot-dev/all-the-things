<script setup lang="ts">
import { computed, inject } from "vue";
import { useRouter } from "vue-router";
import {
  AlertTriangle,
  ArrowUpRight,
  FolderGit2,
  Plus,
  Puzzle,
  RotateCw,
  SlidersHorizontal,
} from "@lucide/vue";
import type { StatusTone } from "@djoot-dev/all-the-things-sdk";
import { RUNTIME_KEY } from "../core/runtime";
import { resolvePluginIcon } from "../core/icons";
import { useShellStore } from "../stores/shell";
import PluginSlot from "./PluginSlot.vue";

const runtime = inject(RUNTIME_KEY)!;
const router = useRouter();
const shell = useShellStore();

const isMac =
  typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const modKey = isMac ? "⌘" : "Ctrl+";

const cards = computed(() =>
  runtime.registry
    .list()
    .filter((r) => r.status !== "disabled" && r.manifest.contributes?.homeCard !== false),
);

const sidebarOrder = computed(() => runtime.registry.sidebarItems().map((r) => r.manifest.id));

const activeSignalsCount = computed(
  () =>
    cards.value.filter(
      (r) => r.status === "active" && r.homeCardState?.badge?.tone === "ok",
    ).length,
);

const attentionCount = computed(
  () =>
    cards.value.filter(
      (r) =>
        r.status === "error" ||
        r.homeCardState?.badge?.tone === "error" ||
        r.homeCardState?.badge?.tone === "warn",
    ).length,
);

function shortcutFor(pluginId: string): string | null {
  const idx = sidebarOrder.value.indexOf(pluginId);
  return idx >= 0 && idx < 8 ? `${modKey}${idx + 2}` : null;
}

function badgeClasses(tone: StatusTone = "neutral", mono = false): string {
  const toneClass: Record<StatusTone, string> = {
    ok: "bg-status-ok/15 text-status-ok",
    warn: "bg-status-warn/15 text-status-warn",
    error: "bg-status-error/15 text-status-error",
    neutral: "border border-border-subtle text-text-muted",
  };
  return `${toneClass[tone]} ${mono ? "font-mono" : ""}`;
}

function dotClasses(tone: StatusTone = "neutral"): string {
  const toneClass: Record<StatusTone, string> = {
    ok: "bg-status-ok",
    warn: "bg-status-warn",
    error: "bg-status-error",
    neutral: "bg-text-muted/50",
  };
  return toneClass[tone];
}

function cardAccentBorder(tone?: StatusTone): string {
  if (tone === "error") return "border-status-error/35 hover:border-status-error/60";
  if (tone === "warn") return "border-status-warn/35 hover:border-status-warn/60";
  return "border-border-subtle hover:border-accent/45";
}

function openPlugin(pluginId: string) {
  void router.push(`/p/${pluginId}`);
}

async function reloadPlugin(pluginId: string) {
  await runtime.registry.reload(pluginId);
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
    <!-- Workspace launchpad header -->
    <div class="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle/70 pb-5">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="truncate text-xl font-semibold tracking-tight text-text-primary">
            {{ shell.workspace.name }}
          </h1>
          <span
            class="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface-elevated px-2.5 py-0.5 text-[11px] text-text-muted"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-status-ok" aria-hidden="true" />
            <span>{{ cards.length }} module{{ cards.length === 1 ? "" : "s" }}</span>
          </span>
          <span
            v-if="activeSignalsCount > 0"
            class="inline-flex items-center gap-1 rounded-full bg-status-ok/15 px-2.5 py-0.5 text-[11px] font-medium text-status-ok"
          >
            {{ activeSignalsCount }} active
          </span>
          <span
            v-if="attentionCount > 0"
            class="inline-flex items-center gap-1 rounded-full bg-status-warn/15 px-2.5 py-0.5 text-[11px] font-medium text-status-warn"
          >
            {{ attentionCount }} need{{ attentionCount === 1 ? "s" : "" }} attention
          </span>
        </div>
        <div class="mt-1.5 flex items-center gap-1.5 text-xs text-text-muted">
          <FolderGit2 class="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
          <span class="truncate font-mono text-[11px]" :title="shell.workspace.path">{{ shell.workspace.path }}</span>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary active:scale-[0.98]"
          @click="shell.openSettings('plugins')"
        >
          <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Manage</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90 active:scale-[0.98]"
          @click="shell.addPluginModalOpen = true"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Module</span>
        </button>
      </div>
    </div>

    <!-- Empty state -->
    <div
      v-if="cards.length === 0"
      class="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-subtle bg-surface-elevated/60 px-6 py-14 text-center"
    >
      <div class="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-base text-text-muted">
        <Puzzle class="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <h2 class="text-sm font-medium text-text-primary">No active modules</h2>
        <p class="mt-1 max-w-sm text-xs text-text-muted">
          Enable built-in modules in Settings or install a new plugin to populate your workspace hub.
        </p>
      </div>
      <div class="mt-1 flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
          @click="shell.openSettings('plugins')"
        >
          <SlidersHorizontal class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Open Plugin Settings</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90"
          @click="shell.addPluginModalOpen = true"
        >
          <Plus class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Module</span>
        </button>
      </div>
    </div>

    <!-- Module cards grid -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <template v-for="record in cards" :key="record.manifest.id">
        <div
          v-if="record.status === 'error'"
          class="flex flex-col justify-between gap-4 rounded-xl border border-status-error/40 bg-surface-elevated p-5 shadow-sm"
        >
          <div>
            <div class="flex items-center gap-2.5 text-status-error">
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-status-error/15">
                <AlertTriangle class="h-4 w-4" aria-hidden="true" />
              </span>
              <div class="min-w-0">
                <div class="truncate text-sm font-medium">{{ record.manifest.name }}</div>
                <div class="text-[11px] text-status-error/80">Failed to load</div>
              </div>
            </div>
            <p class="mt-3 max-h-32 overflow-y-auto rounded-md border border-status-error/20 bg-surface-base p-2.5 font-mono text-[11px] break-words text-text-muted">
              {{ record.error }}
            </p>
          </div>
          <button
            type="button"
            class="inline-flex w-fit items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover active:scale-[0.98]"
            @click="reloadPlugin(record.manifest.id)"
          >
            <RotateCw class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reload Plugin</span>
          </button>
        </div>

        <div
          v-else
          role="button"
          tabindex="0"
          :aria-label="`Open ${record.manifest.name}`"
          class="group flex cursor-pointer flex-col gap-3.5 rounded-xl border bg-surface-elevated p-5 text-left shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-surface-hover/50 hover:shadow-lg active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          :class="cardAccentBorder(record.homeCardState?.badge?.tone)"
          @click="openPlugin(record.manifest.id)"
          @keydown.enter.prevent="openPlugin(record.manifest.id)"
          @keydown.space.prevent="openPlugin(record.manifest.id)"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2.5">
              <span
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 text-accent transition-colors group-hover:border-accent/35 group-hover:bg-accent/15"
              >
                <component
                  :is="resolvePluginIcon(record.manifest.icon)"
                  class="h-4 w-4"
                  aria-hidden="true"
                />
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="truncate text-sm font-medium text-text-primary">
                    {{ record.manifest.name }}
                  </span>
                  <kbd
                    v-if="shortcutFor(record.manifest.id)"
                    class="hidden rounded border border-border-subtle bg-surface-base px-1 py-0.5 font-mono text-[9px] text-text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 sm:inline"
                  >
                    {{ shortcutFor(record.manifest.id) }}
                  </kbd>
                </div>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <span
                v-if="record.homeCardState?.badge"
                class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                :class="badgeClasses(record.homeCardState.badge.tone, record.homeCardState.badge.mono)"
              >
                {{ record.homeCardState.badge.label }}
              </span>
              <ArrowUpRight
                class="h-3.5 w-3.5 text-text-muted opacity-40 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
          </div>

          <PluginSlot
            v-if="record.homeCard && record.host"
            :component="record.homeCard"
            :host="record.host"
          />

          <template v-else>
            <p
              v-if="record.homeCardState?.summary ?? record.manifest.description"
              class="text-xs leading-relaxed text-text-muted"
            >
              {{ record.homeCardState?.summary ?? record.manifest.description }}
            </p>
            <ul
              v-if="record.homeCardState?.items?.length"
              class="flex flex-col gap-1.5 rounded-lg border border-border-subtle/70 bg-surface-base/60 px-3 py-2 text-xs"
            >
              <li
                v-for="item in record.homeCardState.items"
                :key="item.label"
                class="flex items-center justify-between gap-2"
              >
                <span class="flex min-w-0 items-center gap-2 text-text-primary">
                  <span
                    class="h-1.5 w-1.5 shrink-0 rounded-full"
                    :class="dotClasses(item.tone)"
                  />
                  <span class="truncate">{{ item.label }}</span>
                </span>
                <span v-if="item.value" class="shrink-0 font-mono text-[11px] text-text-muted">
                  {{ item.value }}
                </span>
              </li>
            </ul>
          </template>

          <div
            v-if="record.homeCardState?.actions?.length"
            class="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle/70 pt-3"
          >
            <button
              v-for="action in record.homeCardState.actions"
              :key="action.id"
              type="button"
              class="rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs font-medium text-text-primary transition-colors hover:border-accent/40 hover:bg-surface-hover active:scale-[0.98]"
              @click.stop="void action.onClick()"
            >
              {{ action.label }}
            </button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
