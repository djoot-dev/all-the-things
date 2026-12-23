<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import { Search, ArrowRight } from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import { useShellStore } from "../stores/shell";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const router = useRouter();
const query = ref("");

const items = computed(() => {
  const q = query.value.trim().toLowerCase();
  const pluginEntries = runtime.registry.list().map((r) => ({
    id: `nav:${r.manifest.id}`,
    label: `Open ${r.manifest.name}`,
    group: "Modules",
    run: () => void router.push(`/p/${r.manifest.id}`),
  }));
  const cmdEntries = runtime.commands.list().map((c) => ({
    id: c.id,
    label: c.title,
    group: "Commands",
    run: () => void runtime.commands.execute(c.id),
  }));
  const all = [
    { id: "nav:home", label: "Go to Home Hub", group: "Navigation", run: () => void router.push("/") },
    {
      id: "shell:new-plugin",
      label: "New Plugin (Add Module)",
      group: "Shell",
      run: () => {
        shell.addPluginModalOpen = true;
      },
    },
    {
      id: "shell:open-config",
      label: "Open Workspace Config (all-the-things.yaml)",
      group: "Shell",
      run: () => void shell.openWorkspaceConfig(),
    },
    {
      id: "shell:open-settings",
      label: "Open Settings",
      group: "Shell",
      run: () => shell.openSettings(),
    },
    {
      id: "shell:cycle-theme",
      label: "Switch Theme",
      group: "Shell",
      run: () => shell.cycleTheme(),
    },
    ...pluginEntries,
    ...cmdEntries,
  ];
  return q ? all.filter((item) => item.label.toLowerCase().includes(q)) : all;
});

function close() {
  shell.commandPaletteOpen = false;
  query.value = "";
}

function select(run: () => void) {
  close();
  run();
}

function onKeyDown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    shell.commandPaletteOpen = !shell.commandPaletteOpen;
  } else if (e.key === "Escape" && shell.commandPaletteOpen) {
    close();
  }
}

onMounted(() => window.addEventListener("keydown", onKeyDown));
onUnmounted(() => window.removeEventListener("keydown", onKeyDown));
</script>

<template>
  <Teleport to="body">
    <div
      v-if="shell.commandPaletteOpen"
      class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24 backdrop-blur-[1px]"
      @click.self="close"
    >
      <div
        class="w-full max-w-lg overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated shadow-2xl"
      >
        <div class="flex items-center gap-2 border-b border-border-subtle px-3 py-2.5">
          <Search class="h-4 w-4 text-text-muted" />
          <input
            v-model="query"
            autofocus
            type="text"
            placeholder="Type a command or module name..."
            class="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
        </div>

        <div class="max-h-72 overflow-y-auto p-1.5">
          <div
            v-if="items.length === 0"
            class="px-3 py-6 text-center text-xs text-text-muted"
          >
            No matching commands
          </div>
          <button
            v-for="item in items"
            :key="item.id"
            type="button"
            class="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-text-primary transition-colors hover:bg-surface-hover"
            @click="select(item.run)"
          >
            <span>{{ item.label }}</span>
            <span class="flex items-center gap-2 text-[11px] text-text-muted">
              <span>{{ item.group }}</span>
              <ArrowRight class="h-3 w-3" />
            </span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
