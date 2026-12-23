<script setup lang="ts">
import { Search, Palette, Layers, FileCode } from "@lucide/vue";
import { useShellStore } from "../stores/shell";

const shell = useShellStore();
</script>

<template>
  <header
    class="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-surface-elevated px-4"
  >
    <div class="flex items-center gap-3 min-w-0">
      <div class="flex items-center gap-2 font-semibold tracking-tight text-text-primary">
        <Layers class="h-4 w-4 text-accent" />
        <span>All the Things</span>
      </div>
      <span class="h-4 w-px bg-border-subtle" />
      <span
        class="truncate rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-muted"
      >
        {{ shell.workspace.name }}
      </span>
    </div>

    <button
      type="button"
      class="flex w-full max-w-md items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
      @click="shell.commandPaletteOpen = true"
    >
      <span class="flex items-center gap-2">
        <Search class="h-3.5 w-3.5" />
        <span>Search tools and commands...</span>
      </span>
      <kbd
        class="rounded border border-border-subtle bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
      >
        Ctrl+K
      </kbd>
    </button>

    <div class="flex items-center gap-2">
      <button
        type="button"
        class="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
        title="Open all-the-things.yaml"
        @click="void shell.openWorkspaceConfig()"
      >
        <FileCode class="h-3.5 w-3.5" />
        <span>Config</span>
      </button>
      <button
        type="button"
        class="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
        :title="`Switch theme (current: ${shell.theme})`"
        @click="shell.cycleTheme()"
      >
        <Palette class="h-3.5 w-3.5" />
        <span class="capitalize">{{ shell.theme }}</span>
      </button>
    </div>
  </header>
</template>
