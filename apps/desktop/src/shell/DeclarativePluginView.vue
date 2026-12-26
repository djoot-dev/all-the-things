<script setup lang="ts">
import { computed, ref } from "vue";
import { Search } from "@lucide/vue";
import type {
  DeclarativeViewSection,
  DeclarativeViewState,
  PluginManifest,
  StatusTone,
} from "@djoot-dev/all-the-things-sdk";

const props = defineProps<{
  manifest: PluginManifest;
  view: DeclarativeViewState;
}>();

const query = ref("");

function toneBadgeClass(tone?: StatusTone): string {
  switch (tone) {
    case "ok":
      return "border-status-ok/30 bg-status-ok/10 text-status-ok";
    case "warn":
      return "border-status-warn/30 bg-status-warn/10 text-status-warn";
    case "error":
      return "border-status-error/30 bg-status-error/10 text-status-error";
    default:
      return "border-border-subtle bg-surface-elevated text-text-muted";
  }
}

function toneTextClass(tone?: StatusTone): string {
  switch (tone) {
    case "ok":
      return "text-status-ok";
    case "warn":
      return "text-status-warn";
    case "error":
      return "text-status-error";
    default:
      return "text-text-primary";
  }
}

function filterSection(section: DeclarativeViewSection, needle: string): DeclarativeViewSection {
  if (!needle) return section;
  if (section.type === "list") {
    return {
      ...section,
      items: section.items.filter(
        (item) =>
          item.title.toLowerCase().includes(needle) ||
          (item.subtitle?.toLowerCase().includes(needle) ?? false) ||
          (item.badge?.label.toLowerCase().includes(needle) ?? false),
      ),
    };
  }
  if (section.type === "table") {
    return {
      ...section,
      rows: section.rows.filter((row) =>
        Object.values(row).some((val) => String(val ?? "").toLowerCase().includes(needle)),
      ),
    };
  }
  if (section.type === "kv") {
    return {
      ...section,
      items: section.items.filter(
        (item) =>
          item.label.toLowerCase().includes(needle) || item.value.toLowerCase().includes(needle),
      ),
    };
  }
  return section;
}

const filteredSections = computed(() => {
  const needle = query.value.trim().toLowerCase();
  return props.view.sections.map((section) => filterSection(section, needle));
});
</script>

<template>
  <div class="flex h-full flex-col overflow-hidden bg-surface-base">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <h1 class="truncate text-sm font-semibold text-text-primary">
            {{ view.title ?? manifest.name }}
          </h1>
          <span
            v-if="view.badge"
            class="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium"
            :class="[toneBadgeClass(view.badge.tone), view.badge.mono ? 'font-mono' : '']"
          >
            {{ view.badge.label }}
          </span>
        </div>
        <p
          v-if="view.subtitle ?? manifest.description"
          class="mt-0.5 truncate text-xs text-text-muted"
          :title="view.subtitle ?? manifest.description"
        >
          {{ view.subtitle ?? manifest.description }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div v-if="view.searchable" class="relative">
          <Search class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
          <input
            v-model="query"
            type="text"
            :aria-label="view.searchPlaceholder ?? 'Filter items'"
            :placeholder="view.searchPlaceholder ?? 'Filter…'"
            class="w-48 rounded-md border border-border-subtle bg-surface-elevated py-1 pl-8 pr-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>
        <button
          v-for="action in view.actions ?? []"
          :key="action.id"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-surface-hover"
          :class="
            action.tone
              ? toneBadgeClass(action.tone)
              : 'border-border-subtle bg-surface-elevated text-text-primary'
          "
          @click="void action.onClick()"
        >
          {{ action.label }}
        </button>
      </div>
    </header>

    <main class="flex-1 space-y-5 overflow-y-auto p-5">
      <section v-for="(section, idx) in filteredSections" :key="idx" class="space-y-2">
        <h2 v-if="section.title" class="text-xs font-semibold uppercase tracking-wider text-text-muted">
          {{ section.title }}
        </h2>

        <!-- Key-Value grid -->
        <div
          v-if="section.type === 'kv'"
          class="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div
            v-for="item in section.items"
            :key="item.label"
            class="rounded-lg border border-border-subtle bg-surface-elevated px-3.5 py-2.5"
          >
            <div class="text-[11px] text-text-muted">{{ item.label }}</div>
            <div
              class="mt-0.5 truncate text-sm font-medium"
              :class="[toneTextClass(item.tone), item.mono ? 'font-mono text-xs' : '']"
            >
              {{ item.value }}
            </div>
          </div>
        </div>

        <!-- List -->
        <div
          v-else-if="section.type === 'list'"
          class="divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated"
        >
          <div
            v-if="section.items.length === 0"
            class="px-4 py-6 text-center text-xs text-text-muted"
          >
            {{ section.emptyText ?? "No items to display." }}
          </div>
          <div
            v-for="item in section.items"
            :key="item.id"
            :role="item.onClick ? 'button' : undefined"
            :tabindex="item.onClick ? 0 : undefined"
            class="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors"
            :class="item.onClick ? 'cursor-pointer hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2' : ''"
            @click="item.onClick && void item.onClick()"
            @keydown.enter.self.prevent="item.onClick && void item.onClick()"
            @keydown.space.self.prevent="item.onClick && void item.onClick()"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="truncate text-xs font-medium text-text-primary" :title="item.title">{{ item.title }}</span>
                <span
                  v-if="item.badge"
                  class="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium"
                  :class="[toneBadgeClass(item.badge.tone), item.badge.mono ? 'font-mono' : '']"
                >
                  {{ item.badge.label }}
                </span>
              </div>
              <p v-if="item.subtitle" class="mt-0.5 truncate text-[11px] text-text-muted" :title="item.subtitle">
                {{ item.subtitle }}
              </p>
            </div>
            <div v-if="item.actions?.length" class="flex shrink-0 items-center gap-1.5" @click.stop>
              <button
                v-for="act in item.actions"
                :key="act.id"
                type="button"
                class="rounded-md border border-border-subtle bg-surface-base px-2 py-1 text-[11px] text-text-primary hover:bg-surface-hover"
                @click="void act.onClick()"
              >
                {{ act.label }}
              </button>
            </div>
          </div>
        </div>

        <!-- Table -->
        <div
          v-else-if="section.type === 'table'"
          class="overflow-x-auto rounded-lg border border-border-subtle bg-surface-elevated"
        >
          <table class="w-full border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-border-subtle text-[11px] text-text-muted">
                <th v-for="col in section.columns" :key="col.key" class="px-3.5 py-2 font-medium">
                  {{ col.label }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border-subtle">
              <tr v-if="section.rows.length === 0">
                <td
                  :colspan="section.columns.length"
                  class="px-4 py-6 text-center text-xs text-text-muted"
                >
                  {{ section.emptyText ?? "No rows." }}
                </td>
              </tr>
              <tr v-for="(row, rIdx) in section.rows" :key="rIdx" class="hover:bg-surface-hover/50">
                <td
                  v-for="col in section.columns"
                  :key="col.key"
                  class="px-3.5 py-2 text-text-primary"
                  :class="col.mono ? 'font-mono text-[11px]' : ''"
                >
                  {{ row[col.key] ?? "" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Code / Log block -->
        <pre
          v-else-if="section.type === 'code'"
          class="overflow-auto rounded-lg border border-border-subtle bg-term-bg p-3.5 font-mono text-xs leading-relaxed text-term-fg"
          :style="section.maxHeight ? { maxHeight: `${section.maxHeight}px` } : undefined"
        >{{ section.content }}</pre>

        <!-- Text block -->
        <div
          v-else-if="section.type === 'text'"
          class="whitespace-pre-wrap rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3 text-xs leading-relaxed text-text-primary"
        >
          {{ section.content }}
        </div>
      </section>
    </main>
  </div>
</template>
