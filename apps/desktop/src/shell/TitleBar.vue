<script setup lang="ts">
import { inject, onMounted, onUnmounted, ref } from "vue";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  Search,
  Palette,
  FileCode,
  FolderOpen,
  ChevronDown,
  Check,
  Plus,
  Settings,
} from "@lucide/vue";
import { RUNTIME_KEY } from "../core/runtime";
import {
  APP_THEME_LABELS,
  useShellStore,
  type LoadedWorkspacePayload,
} from "../stores/shell";
import AppLogo from "../components/AppLogo.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();

const menuOpen = ref(false);
const showCreate = ref(false);
const newName = ref("");
const linkedPath = ref("");
const createError = ref<string | null>(null);
const menuRef = ref<HTMLElement | null>(null);

async function broadcastWorkspaceConfigs(payload: LoadedWorkspacePayload) {
  const disabled = new Set(payload.disabledPlugins ?? []);
  for (const record of runtime.registry.list()) {
    const id = record.manifest.id;
    const shouldDisable = disabled.has(id);
    if (shouldDisable && record.status !== "disabled") {
      await runtime.registry.deactivate(id);
    } else if (!shouldDisable && record.status === "disabled") {
      await runtime.registry.activate(id);
    } else if (!shouldDisable) {
      runtime.eventBus.emit(`config:${id}:changed`, payload.plugins[id]);
    }
  }
}

async function selectWorkspace(id: string) {
  menuOpen.value = false;
  if (id === shell.activeWorkspaceId) return;
  const payload = await shell.switchWorkspace(id);
  if (payload) await broadcastWorkspaceConfigs(payload);
}

async function pickProjectFolder() {
  createError.value = null;
  if (!("__TAURI_INTERNALS__" in window)) {
    createError.value = "Folder picker requires the Tauri desktop app.";
    return;
  }
  try {
    const selected = await openDialog({
      multiple: false,
      directory: true,
      title: "Select project folder",
    });
    if (typeof selected === "string" && selected) {
      linkedPath.value = selected;
      if (!newName.value.trim()) {
        const parts = selected.split(/[\\/]/).filter(Boolean);
        if (parts.length >= 1) {
          newName.value = parts[parts.length - 1]!;
        }
      }
    }
  } catch (err) {
    createError.value = err instanceof Error ? err.message : String(err);
  }
}

async function pickYamlFile() {
  createError.value = null;
  if (!("__TAURI_INTERNALS__" in window)) {
    createError.value = "File picker requires the Tauri desktop app.";
    return;
  }
  try {
    const selected = await openDialog({
      multiple: false,
      directory: false,
      title: "Select workspace YAML config",
      filters: [{ name: "YAML", extensions: ["yaml", "yml"] }],
    });
    if (typeof selected === "string" && selected) {
      linkedPath.value = selected;
      if (!newName.value.trim()) {
        const parts = selected.split(/[\\/]/).filter(Boolean);
        if (parts.length >= 2) {
          newName.value = parts[parts.length - 2]!;
        }
      }
    }
  } catch (err) {
    createError.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleCreate() {
  createError.value = null;
  try {
    const payload = await shell.createWorkspace(newName.value, linkedPath.value);
    if (!payload) return;
    await broadcastWorkspaceConfigs(payload);
    newName.value = "";
    linkedPath.value = "";
    showCreate.value = false;
    menuOpen.value = false;
  } catch (err) {
    createError.value = err instanceof Error ? err.message : String(err);
  }
}

function onClickOutside(e: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(e.target as Node)) {
    menuOpen.value = false;
    showCreate.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape" && menuOpen.value) {
    menuOpen.value = false;
    showCreate.value = false;
  }
}

onMounted(() => {
  document.addEventListener("mousedown", onClickOutside);
  window.addEventListener("keydown", onKeyDown);
});
onUnmounted(() => {
  document.removeEventListener("mousedown", onClickOutside);
  window.removeEventListener("keydown", onKeyDown);
});
</script>

<template>
  <header
    class="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-surface-elevated px-4"
  >
    <div class="flex min-w-0 items-center gap-3">
      <div class="flex items-center gap-2 font-semibold tracking-tight text-text-primary">
        <AppLogo class="h-5 w-5 shrink-0" />
        <span>All the Things</span>
      </div>
      <span class="h-4 w-px bg-border-subtle" />

      <div ref="menuRef" class="relative">
        <button
          type="button"
          class="flex items-center gap-1.5 truncate rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-primary transition-colors hover:bg-surface-hover"
          aria-haspopup="menu"
          :aria-expanded="menuOpen"
          :aria-label="`Switch workspace (current: ${shell.workspace.name})`"
          @click="menuOpen = !menuOpen"
        >
          <span class="max-w-40 truncate">{{ shell.workspace.name }}</span>
          <ChevronDown class="h-3 w-3 text-text-muted" aria-hidden="true" />
        </button>

        <div
          v-if="menuOpen"
          role="menu"
          aria-label="Workspaces"
          class="absolute top-full left-0 z-40 mt-1.5 w-72 overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated shadow-2xl"
        >
          <div class="flex flex-col p-1.5">
            <div class="px-2 py-1 text-[10px] font-semibold tracking-wider text-text-muted uppercase">
              Workspaces
            </div>
            <button
              v-for="ws in shell.workspaces"
              :key="ws.id"
              type="button"
              class="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover"
              :class="ws.id === shell.activeWorkspaceId ? 'text-text-primary' : 'text-text-muted'"
              @click="void selectWorkspace(ws.id)"
            >
              <span class="truncate">{{ ws.name }}</span>
              <Check v-if="ws.id === shell.activeWorkspaceId" class="h-3.5 w-3.5 shrink-0 text-accent" />
            </button>
          </div>

          <div class="border-t border-border-subtle p-1.5">
            <button
              v-if="!showCreate"
              type="button"
              class="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
              @click="showCreate = true"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>New Workspace</span>
            </button>

            <form v-else class="flex flex-col gap-2 p-1" @submit.prevent="void handleCreate()">
              <input
                v-model="newName"
                autofocus
                type="text"
                aria-label="Workspace name"
                placeholder="Workspace name (e.g. Work)"
                class="rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
              />
              <div class="flex items-center gap-1.5">
                <input
                  v-model="linkedPath"
                  type="text"
                  aria-label="Folder or YAML path"
                  placeholder="Folder or YAML path (optional)"
                  class="min-w-0 flex-1 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 font-mono text-[11px] text-text-primary focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  class="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface-base text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                  title="Select project folder (creates all-the-things.yaml if missing)"
                  aria-label="Select project folder"
                  @click="void pickProjectFolder()"
                >
                  <FolderOpen class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface-base text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                  title="Link existing YAML file"
                  aria-label="Link existing YAML file"
                  @click="void pickYamlFile()"
                >
                  <FileCode class="h-3.5 w-3.5" />
                </button>
              </div>
              <p class="text-[10px] text-text-muted">
                Pick a folder to create <code>all-the-things.yaml</code> if missing, or leave blank.
              </p>
              <p v-if="createError" class="text-[11px] text-status-error">{{ createError }}</p>
              <div class="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  class="rounded border border-border-subtle bg-surface-base px-2 py-1 text-[11px] text-text-muted hover:bg-surface-hover"
                  @click="showCreate = false"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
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
        title="Open workspace config YAML"
        @click="void shell.openWorkspaceConfig()"
      >
        <FileCode class="h-3.5 w-3.5" />
        <span>Config</span>
      </button>
      <button
        type="button"
        class="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
        :title="`Switch theme (current: ${APP_THEME_LABELS[shell.theme]})`"
        @click="shell.cycleTheme()"
      >
        <Palette class="h-3.5 w-3.5" />
        <span>{{ APP_THEME_LABELS[shell.theme] }}</span>
      </button>
      <button
        type="button"
        class="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface-base text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
        title="Settings (Ctrl+,)"
        aria-label="Settings"
        @click="shell.openSettings()"
      >
        <Settings class="h-3.5 w-3.5" />
      </button>
    </div>
  </header>
</template>
