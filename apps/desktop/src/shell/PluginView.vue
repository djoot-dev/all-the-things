<script setup lang="ts">
import { computed, inject } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { AlertTriangle, Power, RotateCw } from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import { useShellStore } from "../stores/shell";
import DeclarativePluginView from "./DeclarativePluginView.vue";
import PluginSlot from "./PluginSlot.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const route = useRoute();

const pluginId = computed(() => String(route.params.pluginId ?? ""));
const record = computed(() => runtime.registry.records.get(pluginId.value));

async function enablePlugin(id: string) {
  const ok = await shell.setPluginEnabled(id, true);
  if (ok) {
    await runtime.registry.activate(id);
  }
}
</script>

<template>
  <div v-if="!record" class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
    <p class="text-sm text-text-muted">Plugin "{{ pluginId }}" is not registered.</p>
    <RouterLink to="/" class="text-xs text-accent hover:underline">Back to Home Hub</RouterLink>
  </div>

  <div
    v-else-if="record.status === 'disabled'"
    class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
  >
    <Power class="h-6 w-6 text-text-muted" />
    <h2 class="text-base font-medium text-text-primary">{{ record.manifest.name }} is disabled</h2>
    <p class="max-w-md text-xs text-text-muted">
      This plugin is disabled in the current workspace configuration.
    </p>
    <div class="flex items-center gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
        @click="void enablePlugin(record.manifest.id)"
      >
        <Power class="h-3.5 w-3.5" />
        <span>Enable</span>
      </button>
      <RouterLink to="/" class="text-xs text-accent hover:underline">Back to Home Hub</RouterLink>
    </div>
  </div>

  <div
    v-else-if="record.status === 'error'"
    class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
  >
    <AlertTriangle class="h-6 w-6 text-status-error" />
    <h2 class="text-base font-medium text-text-primary">{{ record.manifest.name }} failed to load</h2>
    <p class="max-h-40 max-w-md overflow-y-auto font-mono text-xs break-words text-text-muted">{{ record.error }}</p>
    <div class="flex items-center gap-2">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
        @click="runtime.registry.reload(record.manifest.id)"
      >
        <RotateCw class="h-3.5 w-3.5" />
        <span>Reload</span>
      </button>
      <RouterLink to="/" class="text-xs text-accent hover:underline">Back to Home Hub</RouterLink>
    </div>
  </div>

  <PluginSlot
    v-else-if="record.view && record.host"
    :component="record.view"
    :host="record.host"
    class="h-full w-full"
  />

  <DeclarativePluginView
    v-else-if="record.declarativeView"
    :manifest="record.manifest"
    :view="record.declarativeView"
  />

  <div v-else class="flex h-full items-center justify-center text-sm text-text-muted">
    {{ record.manifest.name }} does not contribute a full view.
  </div>
</template>
