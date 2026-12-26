<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref, watch, type Component } from "vue";
import { useRouter } from "vue-router";
import {
  Search,
  ArrowRight,
  Home,
  Plus,
  FileCode,
  Settings,
  Palette,
  Terminal,
  PanelLeft,
} from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import { resolvePluginIcon } from "../core/icons";
import { useShellStore } from "../stores/shell";

interface PaletteItem {
  id: string;
  label: string;
  group: "Navigation" | "Modules" | "Commands" | "Shell";
  icon: Component;
  shortcut?: string;
  run: () => void;
}

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const router = useRouter();
const query = ref("");
const activeIndex = ref(0);
const inputRef = ref<HTMLInputElement | null>(null);
const listRef = ref<HTMLElement | null>(null);

const isMac =
  typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const modKey = isMac ? "⌘" : "Ctrl+";

function fuzzyScore(text: string, q: string): number {
  const lower = text.toLowerCase();
  if (!q) return 1;
  const idx = lower.indexOf(q);
  if (idx !== -1) return idx === 0 ? 100 : 60 - Math.min(idx, 40);
  // Subsequence match (e.g. "svc" -> "Services")
  let qi = 0;
  let score = 0;
  for (let i = 0; i < lower.length && qi < q.length; i++) {
    if (lower[i] === q[qi]) {
      score += i === 0 || lower[i - 1] === " " || lower[i - 1] === "-" ? 10 : 4;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}

const allItems = computed<PaletteItem[]>(() => {
  const sidebarOrder = runtime.registry.sidebarItems();
  const pluginEntries: PaletteItem[] = runtime.registry
    .list()
    .filter((r) => r.status !== "disabled")
    .map((r) => {
      const slotIdx = sidebarOrder.findIndex((s) => s.manifest.id === r.manifest.id);
      return {
        id: `nav:${r.manifest.id}`,
        label: `Open ${r.manifest.name}`,
        group: "Modules",
        icon: resolvePluginIcon(r.manifest.icon),
        shortcut: slotIdx >= 0 && slotIdx < 8 ? `${modKey}${slotIdx + 2}` : undefined,
        run: () => void router.push(`/p/${r.manifest.id}`),
      };
    });
  const cmdEntries: PaletteItem[] = runtime.commands.list().map((c) => ({
    id: c.id,
    label: c.title,
    group: "Commands",
    icon: Terminal,
    run: () => void runtime.commands.execute(c.id),
  }));
  return [
    {
      id: "nav:home",
      label: "Go to Home Hub",
      group: "Navigation",
      icon: Home,
      shortcut: `${modKey}1`,
      run: () => void router.push("/"),
    },
    ...pluginEntries,
    ...cmdEntries,
    {
      id: "shell:toggle-sidebar",
      label: shell.sidebarExpanded ? "Collapse Sidebar" : "Expand Sidebar",
      group: "Shell",
      icon: PanelLeft,
      shortcut: `${modKey}B`,
      run: () => shell.toggleSidebar(),
    },
    {
      id: "shell:new-plugin",
      label: "New Plugin (Add Module)",
      group: "Shell",
      icon: Plus,
      run: () => {
        shell.addPluginModalOpen = true;
      },
    },
    {
      id: "shell:open-config",
      label: "Open Workspace Config (all-the-things.yaml)",
      group: "Shell",
      icon: FileCode,
      run: () => void shell.openWorkspaceConfig(),
    },
    {
      id: "shell:open-settings",
      label: "Open Settings",
      group: "Shell",
      icon: Settings,
      shortcut: `${modKey},`,
      run: () => shell.openSettings(),
    },
    {
      id: "shell:cycle-theme",
      label: "Cycle Theme",
      group: "Shell",
      icon: Palette,
      run: () => shell.cycleTheme(),
    },
  ];
});

const items = computed<PaletteItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return allItems.value;
  return allItems.value
    .map((item) => ({ item, score: Math.max(fuzzyScore(item.label, q), fuzzyScore(item.group, q) * 0.5) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
});

const groupedSections = computed(() => {
  const groups: Array<{ group: string; items: Array<{ item: PaletteItem; flatIndex: number }> }> = [];
  const byGroup = new Map<string, Array<{ item: PaletteItem; flatIndex: number }>>();
  items.value.forEach((item, flatIndex) => {
    let bucket = byGroup.get(item.group);
    if (!bucket) {
      bucket = [];
      byGroup.set(item.group, bucket);
      groups.push({ group: item.group, items: bucket });
    }
    bucket.push({ item, flatIndex });
  });
  return groups;
});

function close() {
  shell.commandPaletteOpen = false;
  query.value = "";
  activeIndex.value = 0;
}

function select(run: () => void) {
  close();
  run();
}

watch(
  () => shell.commandPaletteOpen,
  async (open) => {
    if (open) {
      activeIndex.value = 0;
      await nextTick();
      inputRef.value?.focus();
    }
  },
);

watch(query, () => {
  activeIndex.value = 0;
});

watch(activeIndex, async (idx) => {
  await nextTick();
  const target = items.value[idx];
  if (!target || !listRef.value) return;
  const el = listRef.value.querySelector(`[data-cmd-index="${idx}"]`);
  el?.scrollIntoView({ block: "nearest" });
});

function onInputKeyDown(e: KeyboardEvent) {
  const list = items.value;
  if (list.length === 0) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % list.length;
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + list.length) % list.length;
  } else if (e.key === "Enter") {
    e.preventDefault();
    const target = list[activeIndex.value];
    if (target) select(target.run);
  }
}

function onKeyDown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    shell.commandPaletteOpen = !shell.commandPaletteOpen;
  } else if (e.key === "Escape" && shell.commandPaletteOpen) {
    if (shell.pendingTrustPlugins.length > 0) return;
    close();
  }
}

onMounted(() => window.addEventListener("keydown", onKeyDown));
onUnmounted(() => window.removeEventListener("keydown", onKeyDown));
</script>

<template>
  <Teleport to="body">
    <Transition name="att-modal">
      <div
        v-if="shell.commandPaletteOpen"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-24 backdrop-blur-[2px]"
        @click.self="close"
      >
        <div
          class="att-modal-panel w-full max-w-lg overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated shadow-2xl"
        >
          <div class="flex items-center gap-2.5 border-b border-border-subtle px-3.5 py-2.5">
            <Search class="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              role="combobox"
              aria-label="Search commands and modules"
              aria-expanded="true"
              aria-controls="command-palette-list"
              :aria-activedescendant="items[activeIndex] ? `cmd-${items[activeIndex]!.id.replace(/[^a-zA-Z0-9_-]/g, '-')}` : undefined"
              placeholder="Type a command or module name..."
              class="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
              @keydown="onInputKeyDown"
            />
            <kbd
              class="shrink-0 rounded border border-border-subtle bg-surface-base px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
            >
              Esc
            </kbd>
          </div>

          <div
            id="command-palette-list"
            ref="listRef"
            role="listbox"
            aria-label="Commands"
            class="max-h-80 overflow-y-auto p-1.5"
          >
            <div
              v-if="items.length === 0"
              role="status"
              aria-live="polite"
              class="px-3 py-8 text-center text-xs text-text-muted"
            >
              No matching commands for "{{ query }}"
            </div>

            <div
              v-for="(section, sIdx) in groupedSections"
              :key="section.group"
              :class="sIdx > 0 ? 'mt-2' : ''"
            >
              <div
                class="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-text-muted uppercase"
              >
                {{ section.group }}
              </div>
              <button
                v-for="{ item, flatIndex } in section.items"
                :id="`cmd-${item.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`"
                :key="item.id"
                :data-cmd-index="flatIndex"
                type="button"
                role="option"
                :aria-selected="flatIndex === activeIndex"
                class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors"
                :class="
                  flatIndex === activeIndex
                    ? 'bg-accent/15 text-text-primary'
                    : 'text-text-primary hover:bg-surface-hover'
                "
                @mouseenter="activeIndex = flatIndex"
                @click="select(item.run)"
              >
                <span class="flex min-w-0 items-center gap-2.5">
                  <component
                    :is="item.icon"
                    class="h-3.5 w-3.5 shrink-0"
                    :class="flatIndex === activeIndex ? 'text-accent' : 'text-text-muted'"
                    aria-hidden="true"
                  />
                  <span class="truncate font-medium" :title="item.label">{{ item.label }}</span>
                </span>
                <span class="flex shrink-0 items-center gap-2 text-[11px] text-text-muted">
                  <kbd
                    v-if="item.shortcut"
                    class="rounded border border-border-subtle bg-surface-base px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
                  >
                    {{ item.shortcut }}
                  </kbd>
                  <ArrowRight
                    class="h-3 w-3 transition-transform duration-150"
                    :class="flatIndex === activeIndex ? 'translate-x-0.5 text-accent' : 'opacity-40'"
                    aria-hidden="true"
                  />
                </span>
              </button>
            </div>
          </div>

          <div
            class="flex items-center justify-between border-t border-border-subtle bg-surface-base/60 px-3.5 py-1.5 text-[10px] text-text-muted"
          >
            <span class="flex items-center gap-3">
              <span><kbd class="font-mono">↑↓</kbd> navigate</span>
              <span><kbd class="font-mono">↵</kbd> select</span>
            </span>
            <span role="status" aria-live="polite">{{ items.length }} command{{ items.length === 1 ? "" : "s" }}</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
