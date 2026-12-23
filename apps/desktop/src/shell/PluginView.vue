<script setup lang="ts">
import { computed, inject } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { AlertTriangle, RotateCw } from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import PluginSlot from "./PluginSlot.vue";

const runtime = inject(RUNTIME_KEY)!;
const route = useRoute();

const pluginId = computed(() => String(route.params.pluginId ?? ""));
const record = computed(() => runtime.registry.records.get(pluginId.value));
</script>

<template>
  <div v-if="!record" class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
    <p class="text-sm text-text-muted">Plugin "{{ pluginId }}" is not registered.</p>
    <RouterLink to="/" class="text-xs text-accent hover:underline">Back to Home Hub</RouterLink>
  </div>

  <div
    v-else-if="record.status === 'error'"
    class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"
  >
    <AlertTriangle class="h-6 w-6 text-status-error" />
    <h2 class="text-base font-medium text-text-primary">{{ record.manifest.name }} failed to load</h2>
    <p class="max-w-md font-mono text-xs text-text-muted">{{ record.error }}</p>
    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
      @click="runtime.registry.reload(record.manifest.id)"
    >
      <RotateCw class="h-3.5 w-3.5" />
      <span>Reload</span>
    </button>
  </div>

  <PluginSlot
    v-else-if="record.view && record.host"
    :component="record.view"
    :host="record.host"
    class="h-full w-full"
  />

  <div v-else class="flex h-full items-center justify-center text-sm text-text-muted">
    {{ record.manifest.name }} does not contribute a full view.
  </div>
</template>
