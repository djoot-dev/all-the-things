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
  APP_THEME_META,
  type AppTheme,
  useShellStore,
  type LoadedWorkspacePayload,
} from "../stores/shell";
import { Tooltip } from "@all-the-things/ui";
import AppLogo from "../components/AppLogo.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();

const isMac =
  typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const shortcutPalette = isMac ? "⌘K" : "Ctrl+K";
const shortcutSettings = isMac ? "⌘," : "Ctrl+,";

const menuOpen = ref(false);
const themeMenuOpen = ref(false);
const showCreate = ref(false);
const newName = ref("");
const linkedPath = ref("");
const createError = ref<string | null>(null);
const creating = ref(false);
const menuRef = ref<HTMLElement | null>(null);
const themeMenuRef = ref<HTMLElement | null>(null);

function selectTheme(next: AppTheme) {
  shell.applyTheme(next);
  themeMenuOpen.value = false;
}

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
  if (creating.value) return;
  createError.value = null;
  creating.value = true;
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
  } finally {
    creating.value = false;
  }
}

function onClickOutside(e: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(e.target as Node)) {
    menuOpen.value = false;
    showCreate.value = false;
  }
  if (themeMenuRef.value && !themeMenuRef.value.contains(e.target as Node)) {
    themeMenuOpen.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    if (
      shell.pendingTrustPlugins.length > 0 ||
      shell.commandPaletteOpen ||
      shell.addPluginModalOpen ||
      shell.onboardingOpen ||
      shell.settingsOpen
    ) {
      return;
    }
    if (menuOpen.value) {
      menuOpen.value = false;
      showCreate.value = false;
    }
    if (themeMenuOpen.value) {
      themeMenuOpen.value = false;
    }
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
          <span class="max-w-40 truncate" :title="shell.workspace.name">{{ shell.workspace.name }}</span>
          <ChevronDown class="h-3 w-3 text-text-muted" aria-hidden="true" />
        </button>

        <Transition name="att-popover">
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
              role="menuitemradio"
              :aria-checked="ws.id === shell.activeWorkspaceId"
              class="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover"
              :class="ws.id === shell.activeWorkspaceId ? 'text-text-primary' : 'text-text-muted'"
              @click="void selectWorkspace(ws.id)"
            >
              <span class="truncate" :title="ws.name">{{ ws.name }}</span>
              <Check v-if="ws.id === shell.activeWorkspaceId" class="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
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
              <p v-if="createError" role="alert" class="text-[11px] text-status-error">{{ createError }}</p>
              <div class="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  :disabled="creating"
                  class="rounded border border-border-subtle bg-surface-base px-2.5 py-1 text-[11px] text-text-muted hover:bg-surface-hover disabled:opacity-50"
                  @click="showCreate = false"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  :disabled="creating || !newName.trim()"
                  class="rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
                >
                  {{ creating ? "Creating..." : "Create" }}
                </button>
              </div>
            </form>
          </div>
        </div>
        </Transition>
      </div>
    </div>

    <button
      type="button"
      class="flex w-full max-w-md items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-muted transition-colors hover:border-accent/40 hover:bg-surface-hover hover:text-text-primary active:scale-[0.995]"
      @click="shell.commandPaletteOpen = true"
    >
      <span class="flex items-center gap-2">
        <Search class="h-3.5 w-3.5" />
        <span>Search tools and commands...</span>
      </span>
      <kbd
        class="rounded border border-border-subtle bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
      >
        {{ shortcutPalette }}
      </kbd>
    </button>

    <div class="flex items-center gap-2">
      <Tooltip side="bottom" label="Workspace Config" description="Open all-the-things.yaml in your editor">
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary active:scale-[0.98]"
          @click="void shell.openWorkspaceConfig()"
        >
          <FileCode class="h-3.5 w-3.5" />
          <span>Config</span>
        </button>
      </Tooltip>

      <div ref="themeMenuRef" class="relative">
        <Tooltip
          side="bottom"
          label="Switch Theme"
          :description="`Current: ${APP_THEME_LABELS[shell.theme]}`"
          :disabled="themeMenuOpen"
        >
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary active:scale-[0.98]"
            aria-haspopup="menu"
            :aria-expanded="themeMenuOpen"
            :aria-label="`Switch theme (current: ${APP_THEME_LABELS[shell.theme]})`"
            @click="themeMenuOpen = !themeMenuOpen"
          >
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full border border-border-subtle"
              :style="{ backgroundColor: APP_THEME_META.find((t) => t.id === shell.theme)?.swatches.accent }"
              aria-hidden="true"
            />
            <Palette class="h-3.5 w-3.5" aria-hidden="true" />
            <span class="hidden sm:inline">{{ APP_THEME_LABELS[shell.theme] }}</span>
          </button>
        </Tooltip>

        <Transition name="att-popover">
          <div
            v-if="themeMenuOpen"
            role="menu"
            aria-label="Choose theme"
            class="absolute top-full right-0 z-40 mt-1.5 w-60 overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated p-1.5 shadow-2xl"
          >
            <div class="px-2 py-1 text-[10px] font-semibold tracking-wider text-text-muted uppercase">
              Theme
            </div>
            <button
              v-for="t in APP_THEME_META"
              :key="t.id"
              type="button"
              role="menuitemradio"
              :aria-checked="shell.theme === t.id"
              class="flex w-full items-center justify-between gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-hover"
              :class="shell.theme === t.id ? 'bg-accent/10 text-text-primary' : 'text-text-muted hover:text-text-primary'"
              @click="selectTheme(t.id)"
            >
              <span class="flex min-w-0 items-center gap-2.5">
                <span class="flex shrink-0 items-center -space-x-1" aria-hidden="true">
                  <span
                    class="h-3.5 w-3.5 rounded-full border border-border-subtle"
                    :style="{ backgroundColor: t.swatches.base }"
                  />
                  <span
                    class="h-3.5 w-3.5 rounded-full border border-border-subtle"
                    :style="{ backgroundColor: t.swatches.accent }"
                  />
                </span>
                <span class="truncate text-xs font-medium">{{ t.label }}</span>
              </span>
              <Check v-if="shell.theme === t.id" class="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
            </button>
          </div>
        </Transition>
      </div>

      <Tooltip side="bottom" label="Settings" :shortcut="shortcutSettings">
        <button
          type="button"
          class="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface-base text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary active:scale-[0.98]"
          aria-label="Settings"
          @click="shell.openSettings()"
        >
          <Settings class="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    </div>
  </header>
</template>
