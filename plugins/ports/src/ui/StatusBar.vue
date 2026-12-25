<script setup lang="ts">
import { Network } from "@lucide/vue";
import { useHost } from "@djoot-dev/all-the-things-sdk";
import { portsState } from "../scanner";

const host = useHost();
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
    title="View listening ports"
    @click="host.ui.navigate('ports')"
  >
    <Network class="h-3 w-3 text-accent" />
    <span class="font-mono">{{ portsState.ports.length }}</span>
    <span>ports</span>
  </button>
</template>
