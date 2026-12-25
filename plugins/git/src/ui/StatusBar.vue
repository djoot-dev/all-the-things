<script setup lang="ts">
import { computed } from "vue";
import { GitBranch } from "@lucide/vue";
import { useHost } from "@djoot-dev/all-the-things-sdk";
import { gitState } from "../git";

const host = useHost();
const dirtyCount = computed(() => gitState.status.files.length);
</script>

<template>
  <button
    v-if="gitState.isRepo && gitState.status.branch"
    type="button"
    class="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
    title="Open Git Status"
    @click="host.ui.navigate('git')"
  >
    <GitBranch class="h-3 w-3 text-accent" />
    <span class="max-w-28 truncate font-mono">{{ gitState.status.branch }}</span>
    <span v-if="dirtyCount > 0" class="font-mono text-status-warn">•{{ dirtyCount }}</span>
    <span v-if="gitState.status.ahead > 0" class="font-mono">↑{{ gitState.status.ahead }}</span>
    <span v-if="gitState.status.behind > 0" class="font-mono">↓{{ gitState.status.behind }}</span>
  </button>
</template>
