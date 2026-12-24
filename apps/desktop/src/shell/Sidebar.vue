<script setup lang="ts">
import { computed, inject } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { Home, AlertTriangle, PanelLeftOpen, PanelLeftClose } from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import { resolvePluginIcon } from "../core/icons";
import { useShellStore } from "../stores/shell";

const runtime = inject(RUNTIME_KEY)!;
const route = useRoute();
const shell = useShellStore();

const sidebarItems = computed(() => runtime.registry.sidebarItems());
</script>

<template>
  <aside
    aria-label="Sidebar"
    class="flex shrink-0 flex-col gap-1.5 overflow-hidden border-r border-border-subtle bg-surface-elevated px-2.5 py-3 transition-[width] duration-150 ease-out"
    :class="shell.sidebarExpanded ? 'w-52' : 'w-14'"
  >
    <nav aria-label="Primary navigation" class="flex min-h-0 flex-1 flex-col gap-1.5">
      <RouterLink
        to="/"
        class="flex h-9 w-full items-center gap-2.5 overflow-hidden rounded-md px-2.5 transition-colors"
        :class="
          route.name === 'home'
            ? 'bg-accent/15 text-accent'
            : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
        "
        :title="shell.sidebarExpanded ? undefined : 'Home'"
      >
        <Home class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span
          class="truncate text-xs font-medium whitespace-nowrap transition-opacity duration-150"
          :class="shell.sidebarExpanded ? 'opacity-100' : 'opacity-0'"
        >
          Home
        </span>
      </RouterLink>

      <div class="my-1 h-px w-full bg-border-subtle" />

      <div class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden">
        <RouterLink
          v-for="item in sidebarItems"
          :key="item.manifest.id"
          :to="`/p/${item.manifest.id}`"
          class="relative flex h-9 w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-md px-2.5 transition-colors"
          :class="
            route.params.pluginId === item.manifest.id
              ? 'bg-accent/15 text-accent'
              : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
          "
          :title="
            shell.sidebarExpanded
              ? undefined
              : (item.manifest.contributes?.sidebar?.label ?? item.manifest.name)
          "
        >
          <AlertTriangle v-if="item.status === 'error'" class="h-4 w-4 shrink-0 text-status-error" aria-hidden="true" />
          <component :is="resolvePluginIcon(item.manifest.icon)" v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
          <span
            class="truncate text-xs font-medium whitespace-nowrap transition-opacity duration-150"
            :class="shell.sidebarExpanded ? 'opacity-100' : 'opacity-0'"
          >
            {{ item.manifest.contributes?.sidebar?.label ?? item.manifest.name }}
          </span>
        </RouterLink>
      </div>
    </nav>

    <div class="my-1 h-px w-full bg-border-subtle" />

    <button
      type="button"
      class="flex h-9 w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-md px-2.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
      :title="shell.sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'"
      :aria-label="shell.sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'"
      :aria-expanded="shell.sidebarExpanded"
      @click="shell.toggleSidebar()"
    >
      <PanelLeftClose v-if="shell.sidebarExpanded" class="h-4 w-4 shrink-0" aria-hidden="true" />
      <PanelLeftOpen v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
      <span
        class="truncate text-xs font-medium whitespace-nowrap transition-opacity duration-150"
        :class="shell.sidebarExpanded ? 'opacity-100' : 'opacity-0'"
      >
        Collapse
      </span>
    </button>
  </aside>
</template>
