<script setup lang="ts">
import { CircleArrowUp } from "@lucide/vue";
import { computed, inject } from "vue";
import { RUNTIME_KEY } from "../core/runtime";
import { useShellStore } from "../stores/shell";
import { useUpdatesStore } from "../stores/updates";
import PluginSlot from "./PluginSlot.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const updates = useUpdatesStore();

const activeCount = computed(
  () => runtime.registry.list().filter((r) => r.status === "active").length,
);
const totalCount = computed(() => runtime.registry.list().length);
const statusWidgets = computed(() =>
  runtime.registry.list().filter((r) => r.status === "active" && r.statusBar),
);

const hasUpdate = computed(
  () =>
    (updates.state === "available" || updates.state === "installing") &&
    Boolean(updates.availableUpdate),
);
const versionLabel = computed(() =>
  updates.appVersion ? `v${updates.appVersion}` : "All the Things",
);
const updateTitle = computed(() =>
  hasUpdate.value
    ? `All the Things v${updates.availableUpdate?.version} is available. Click to update.`
    : "Check for updates",
);
</script>

<template>
  <footer
    class="flex h-7 shrink-0 items-center justify-between border-t border-border-subtle bg-surface-elevated px-3 text-[11px] text-text-muted"
  >
    <div class="flex items-center gap-3">
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-status-ok" aria-hidden="true" />
        <span>{{ activeCount }}/{{ totalCount }} plugins active</span>
      </span>
      <PluginSlot
        v-for="widget in statusWidgets"
        :key="widget.manifest.id"
        :component="widget.statusBar!"
        :host="widget.host!"
      />
    </div>
    <div class="flex items-center gap-3">
      <button
        type="button"
        :title="updateTitle"
        class="inline-flex items-center gap-1.5 rounded px-1 font-mono transition-colors hover:text-text-primary"
        :class="hasUpdate ? 'text-accent' : 'text-text-muted'"
        @click="shell.openSettings('updates')"
      >
        <span v-if="hasUpdate" class="relative flex h-1.5 w-1.5">
          <span
            class="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60"
          />
          <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
        </span>
        <span>{{ versionLabel }}</span>
        <template v-if="hasUpdate">
          <CircleArrowUp class="h-3 w-3" />
          <span class="font-sans font-medium">v{{ updates.availableUpdate?.version }}</span>
        </template>
      </button>
    </div>
  </footer>
</template>
