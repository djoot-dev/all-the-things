<script setup lang="ts">
import { computed, inject } from "vue";
import { useRoute, RouterLink } from "vue-router";
import { Home, AlertTriangle, PanelLeftOpen, PanelLeftClose } from "@lucide/vue";
import type { StatusTone } from "@all-the-things/plugin-sdk";
import { RUNTIME_KEY } from "../core/runtime";
import { resolvePluginIcon } from "../core/icons";
import { useShellStore } from "../stores/shell";

const runtime = inject(RUNTIME_KEY)!;
const route = useRoute();
const shell = useShellStore();

const sidebarItems = computed(() => runtime.registry.sidebarItems());

const isMac =
  typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const modKey = isMac ? "⌘" : "Ctrl+";

function activityDotClass(tone?: StatusTone): string | null {
  switch (tone) {
    case "ok":
      return "bg-status-ok";
    case "warn":
      return "bg-status-warn";
    case "error":
      return "bg-status-error";
    default:
      return null;
  }
}

function activityPillClass(tone?: StatusTone): string {
  switch (tone) {
    case "ok":
      return "bg-status-ok/15 text-status-ok";
    case "warn":
      return "bg-status-warn/15 text-status-warn";
    case "error":
      return "bg-status-error/15 text-status-error";
    default:
      return "border border-border-subtle text-text-muted";
  }
}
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
        class="relative flex h-9 w-full items-center gap-2.5 overflow-hidden rounded-md px-2.5 transition-all duration-150 active:scale-[0.98]"
        :class="
          route.name === 'home'
            ? 'bg-accent/15 text-accent'
            : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
        "
        :title="shell.sidebarExpanded ? `Home (${modKey}1)` : `Home (${modKey}1)`"
      >
        <span
          v-if="route.name === 'home'"
          class="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-accent"
          aria-hidden="true"
        />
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
          v-for="(item, idx) in sidebarItems"
          :key="item.manifest.id"
          :to="`/p/${item.manifest.id}`"
          class="relative flex h-9 w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-md px-2.5 transition-all duration-150 active:scale-[0.98]"
          :class="
            route.params.pluginId === item.manifest.id
              ? 'bg-accent/15 text-accent'
              : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
          "
          :title="
            shell.sidebarExpanded
              ? idx < 8
                ? `${item.manifest.contributes?.sidebar?.label ?? item.manifest.name} (${modKey}${idx + 2})`
                : undefined
              : `${item.manifest.contributes?.sidebar?.label ?? item.manifest.name}${idx < 8 ? ` (${modKey}${idx + 2})` : ''}`
          "
        >
          <span
            v-if="route.params.pluginId === item.manifest.id"
            class="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-accent"
            aria-hidden="true"
          />
          <span class="relative flex shrink-0 items-center justify-center">
            <AlertTriangle v-if="item.status === 'error'" class="h-4 w-4 shrink-0 text-status-error" aria-hidden="true" />
            <component :is="resolvePluginIcon(item.manifest.icon)" v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span
              v-if="!shell.sidebarExpanded && item.status !== 'error' && activityDotClass(item.homeCardState?.badge?.tone)"
              class="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full ring-2 ring-surface-elevated"
              :class="activityDotClass(item.homeCardState?.badge?.tone)"
              aria-hidden="true"
            />
          </span>
          <span
            class="min-w-0 flex-1 truncate text-xs font-medium whitespace-nowrap transition-opacity duration-150"
            :class="shell.sidebarExpanded ? 'opacity-100' : 'opacity-0'"
          >
            {{ item.manifest.contributes?.sidebar?.label ?? item.manifest.name }}
          </span>
          <span
            v-if="
              shell.sidebarExpanded &&
              item.status !== 'error' &&
              item.homeCardState?.badge &&
              activityDotClass(item.homeCardState.badge.tone)
            "
            class="max-w-16 shrink-0 truncate rounded-full px-1.5 py-0.5 text-[10px] font-medium"
            :class="[
              activityPillClass(item.homeCardState.badge.tone),
              item.homeCardState.badge.mono ? 'font-mono' : '',
            ]"
          >
            {{ item.homeCardState.badge.label }}
          </span>
        </RouterLink>
      </div>
    </nav>

    <div class="my-1 h-px w-full bg-border-subtle" />

    <button
      type="button"
      class="flex h-9 w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-md px-2.5 text-text-muted transition-all duration-150 hover:bg-surface-hover hover:text-text-primary active:scale-[0.98]"
      :title="`${shell.sidebarExpanded ? 'Collapse' : 'Expand'} sidebar (${modKey}B)`"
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
