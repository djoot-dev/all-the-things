<script setup lang="ts">
import { computed, inject } from "vue";
import { useRouter } from "vue-router";
import { AlertTriangle, RotateCw, Plus } from "@lucide/vue";
import type { StatusTone } from "@all-the-things/plugin-sdk";
import { RUNTIME_KEY } from "../core/runtime";
import { resolvePluginIcon } from "../core/icons";
import { useShellStore } from "../stores/shell";
import PluginSlot from "./PluginSlot.vue";

const runtime = inject(RUNTIME_KEY)!;
const router = useRouter();
const shell = useShellStore();

const cards = computed(() =>
  runtime.registry
    .list()
    .filter((r) => r.status !== "disabled" && r.manifest.contributes?.homeCard !== false),
);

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

function openPlugin(pluginId: string) {
  void router.push(`/p/${pluginId}`);
}

async function reloadPlugin(pluginId: string) {
  await runtime.registry.reload(pluginId);
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 p-6">
    <div class="flex items-end justify-between gap-4">
      <div>
        <h1 class="text-xl font-semibold tracking-tight text-text-primary">Home</h1>
        <p class="mt-0.5 text-sm text-text-muted">Workspace modules and quick status</p>
      </div>
      <button
        type="button"
        class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-accent/40 hover:bg-surface-hover"
        @click="shell.addPluginModalOpen = true"
      >
        <Plus class="h-3.5 w-3.5" />
        <span>Add Module</span>
      </button>
    </div>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <template v-for="record in cards" :key="record.manifest.id">
        <div
          v-if="record.status === 'error'"
          class="flex flex-col justify-between gap-4 rounded-xl border border-status-error/40 bg-surface-elevated p-5"
        >
          <div>
            <div class="flex items-center gap-2 text-status-error">
              <AlertTriangle class="h-4 w-4" />
              <span class="font-medium">{{ record.manifest.name }}</span>
            </div>
            <p class="mt-2 font-mono text-xs text-text-muted">
              {{ record.error }}
            </p>
          </div>
          <button
            type="button"
            class="inline-flex w-fit items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
            @click="reloadPlugin(record.manifest.id)"
          >
            <RotateCw class="h-3.5 w-3.5" />
            <span>Reload Plugin</span>
          </button>
        </div>

        <div
          v-else
          role="button"
          tabindex="0"
          :aria-label="`Open ${record.manifest.name}`"
          class="flex cursor-pointer flex-col gap-3 rounded-xl border border-border-subtle bg-surface-elevated p-5 text-left transition-colors hover:border-accent/40 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          @click="openPlugin(record.manifest.id)"
          @keydown.enter.prevent="openPlugin(record.manifest.id)"
          @keydown.space.prevent="openPlugin(record.manifest.id)"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2 font-medium text-text-primary">
              <component
                :is="resolvePluginIcon(record.manifest.icon)"
                class="h-4 w-4 shrink-0 text-accent"
              />
              <span class="truncate">{{ record.manifest.name }}</span>
            </div>
            <span
              v-if="record.homeCardState?.badge"
              class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
              :class="badgeClasses(record.homeCardState.badge.tone, record.homeCardState.badge.mono)"
            >
              {{ record.homeCardState.badge.label }}
            </span>
          </div>

          <PluginSlot
            v-if="record.homeCard && record.host"
            :component="record.homeCard"
            :host="record.host"
          />

          <template v-else>
            <p
              v-if="record.homeCardState?.summary ?? record.manifest.description"
              class="text-xs text-text-muted"
            >
              {{ record.homeCardState?.summary ?? record.manifest.description }}
            </p>
            <ul
              v-if="record.homeCardState?.items?.length"
              class="flex flex-col gap-1.5 text-xs"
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
            class="mt-auto flex flex-wrap items-center gap-2 pt-1"
          >
            <button
              v-for="action in record.homeCardState.actions"
              :key="action.id"
              type="button"
              class="rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-primary transition-colors hover:bg-surface-hover"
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
