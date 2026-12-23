<script setup lang="ts">
import { computed, inject } from "vue";
import { RUNTIME_KEY } from "../core/runtime";
import { useShellStore } from "../stores/shell";
import PluginSlot from "./PluginSlot.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();

const activeCount = computed(
  () => runtime.registry.list().filter((r) => r.status === "active").length,
);
const totalCount = computed(() => runtime.registry.list().length);
const statusWidgets = computed(() =>
  runtime.registry.list().filter((r) => r.status === "active" && r.statusBar),
);
</script>

<template>
  <footer
    class="flex h-7 shrink-0 items-center justify-between border-t border-border-subtle bg-surface-elevated px-3 text-[11px] text-text-muted"
  >
    <div class="flex items-center gap-3">
      <span class="flex items-center gap-1.5">
        <span class="h-2 w-2 rounded-full bg-status-ok" />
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
      <span class="capitalize">{{ shell.workspace.platform }}</span>
      <span>v0.1.0</span>
    </div>
  </footer>
</template>
