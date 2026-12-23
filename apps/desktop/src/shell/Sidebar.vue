<script setup lang="ts">
import { computed, inject } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { Home, AlertTriangle } from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import { resolvePluginIcon } from "../core/icons";

const runtime = inject(RUNTIME_KEY)!;
const route = useRoute();

const sidebarItems = computed(() => runtime.registry.sidebarItems());
</script>

<template>
  <aside
    class="flex w-14 shrink-0 flex-col items-center gap-2 border-r border-border-subtle bg-surface-elevated py-3"
  >
    <RouterLink
      to="/"
      class="flex h-9 w-9 items-center justify-center rounded-md transition-colors"
      :class="
        route.name === 'home'
          ? 'bg-accent/15 text-accent'
          : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
      "
      title="Home"
    >
      <Home class="h-4 w-4" />
    </RouterLink>

    <div class="my-1 h-px w-6 bg-border-subtle" />

    <RouterLink
      v-for="item in sidebarItems"
      :key="item.manifest.id"
      :to="`/p/${item.manifest.id}`"
      class="relative flex h-9 w-9 items-center justify-center rounded-md transition-colors"
      :class="
        route.params.pluginId === item.manifest.id
          ? 'bg-accent/15 text-accent'
          : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
      "
      :title="item.manifest.contributes?.sidebar?.label ?? item.manifest.name"
    >
      <AlertTriangle v-if="item.status === 'error'" class="h-4 w-4 text-status-error" />
      <component :is="resolvePluginIcon(item.manifest.icon)" v-else class="h-4 w-4" />
    </RouterLink>
  </aside>
</template>
