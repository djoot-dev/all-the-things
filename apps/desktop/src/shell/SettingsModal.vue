<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CircleArrowUp,
  Download,
  ExternalLink,
  FileCode,
  FolderGit2,
  GripVertical,
  KeyRound,
  Keyboard,
  Loader2,
  Palette,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "@lucide/vue";
import { ConfirmButton, CopyButton } from "@all-the-things/ui";
import { openUrl } from "@tauri-apps/plugin-opener";
import { loadExternalPlugin, type DiscoveredPlugin } from "../core/external-plugins";
import { isNewerVersion, type CatalogPluginEntry } from "../core/plugin-catalog";
import type { LoadedPluginRecord } from "../core/plugin-registry";
import {
  isExternalPluginTrusted,
  revokeExternalPluginTrust,
  trustExternalPlugin,
} from "../core/plugin-trust";
import { RUNTIME_KEY } from "../core/runtime";
import { isTauriRuntime, RELEASES_PAGE_URL } from "../core/updater";
import {
  APP_THEME_LABELS,
  APP_THEME_META,
  type LoadedWorkspacePayload,
  type SettingsSection,
  useShellStore,
} from "../stores/shell";
import { useUpdatesStore } from "../stores/updates";
import AppLogo from "../components/AppLogo.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const updates = useUpdatesStore();
const route = useRoute();
const router = useRouter();

const searchQuery = ref("");
const activePluginSettingsId = ref<string | null>(null);
const updatingPluginId = ref<string | null>(null);
const uninstallingPluginId = ref<string | null>(null);

const plugins = computed(() => runtime.registry.list());
const pluginIds = computed(() => plugins.value.map((p) => p.manifest.id));
const activePluginCount = computed(
  () => plugins.value.filter((p) => p.status === "active").length,
);

const draggingPluginId = ref<string | null>(null);
const dropTargetPluginId = ref<string | null>(null);
const dropPluginPosition = ref<"before" | "after">("before");

function onPluginDragStart(pluginId: string, event: DragEvent) {
  draggingPluginId.value = pluginId;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", pluginId);
  }
}

function onPluginDragOver(pluginId: string, event: DragEvent) {
  if (!draggingPluginId.value || draggingPluginId.value === pluginId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  const target = event.currentTarget as HTMLElement | null;
  if (!target) return;
  const rect = target.getBoundingClientRect();
  dropTargetPluginId.value = pluginId;
  dropPluginPosition.value = event.clientY < rect.top + rect.height / 2 ? "before" : "after";
}

function onPluginDrop(pluginId: string, event: DragEvent) {
  event.preventDefault();
  const sourceId = draggingPluginId.value;
  if (!sourceId || sourceId === pluginId) {
    clearPluginDragState();
    return;
  }
  const ids = pluginIds.value;
  let beforeId: string | null = pluginId;
  if (dropPluginPosition.value === "after") {
    const idx = ids.indexOf(pluginId);
    beforeId = idx >= 0 && idx + 1 < ids.length ? ids[idx + 1] : null;
  }
  shell.movePlugin(sourceId, beforeId, ids);
  clearPluginDragState();
}

function clearPluginDragState() {
  draggingPluginId.value = null;
  dropTargetPluginId.value = null;
}

const navItems = computed<
  Array<{
    id: SettingsSection;
    label: string;
    icon: typeof Settings;
    keywords: string;
    badge: string | null;
  }>
>(() => [
  {
    id: "appearance",
    label: "Appearance",
    icon: Palette,
    keywords: "theme color palette obsidian phosphor paper cobalt sage dark light logo accent",
    badge: null,
  },
  {
    id: "workspace",
    label: "Workspace",
    icon: FolderGit2,
    keywords: "config yaml path platform all-the-things.yaml onboarding setup wizard secrets keychain token",
    badge: null,
  },
  {
    id: "plugins",
    label: "Plugins",
    icon: Puzzle,
    keywords: "modules extensions reload enable capabilities settings",
    badge: plugins.value.length > 0 ? `${activePluginCount.value}` : null,
  },
  {
    id: "shortcuts",
    label: "Shortcuts",
    icon: Keyboard,
    keywords: "keyboard hotkeys command palette ctrl cmd escape",
    badge: null,
  },
  {
    id: "updates",
    label: "Updates",
    icon: CircleArrowUp,
    keywords: "update version release upgrade install check download",
    badge:
      (updates.state === "available" || updates.state === "installing") && updates.availableUpdate
        ? "New"
        : null,
  },
]);

const filteredNavItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return navItems.value;
  return navItems.value.filter(
    (item) => item.label.toLowerCase().includes(q) || item.keywords.includes(q),
  );
});

const activeSectionLabel = computed(
  () => navItems.value.find((i) => i.id === shell.settingsSection)?.label ?? "Settings",
);

const isMac =
  typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const modKey = isMac ? "⌘" : "Ctrl";

const shortcuts = computed(() => [
  { keys: `${modKey}+K`, action: "Open Command Palette" },
  { keys: `${modKey}+,`, action: "Open Settings" },
  { keys: `${modKey}+B`, action: "Toggle Sidebar" },
  { keys: `${modKey}+1`, action: "Go to Home Hub" },
  { keys: `${modKey}+2–9`, action: "Jump to sidebar module" },
  { keys: "Esc", action: "Close active modal or palette" },
]);

watch(
  () => shell.settingsOpen,
  (open) => {
    if (open) {
      searchQuery.value = "";
      activePluginSettingsId.value = null;
      void updates.loadAppVersion();
      if (shell.settingsSection === "plugins") {
        void shell.refreshPluginCatalog();
      }
    }
  },
);

watch(
  () => shell.settingsSection,
  (section) => {
    if (shell.settingsOpen && section === "plugins") {
      void shell.refreshPluginCatalog();
    }
  },
);

const catalogById = computed(() => {
  const map = new Map<string, CatalogPluginEntry>();
  for (const entry of shell.catalogPlugins) {
    map.set(entry.id, entry);
  }
  return map;
});

function getCatalogUpdate(record: LoadedPluginRecord): CatalogPluginEntry | null {
  if (!record.external?.managed) return null;
  const entry = catalogById.value.get(record.manifest.id);
  if (!entry) return null;
  return isNewerVersion(entry.version, record.manifest.version) ? entry : null;
}

function close() {
  shell.settingsOpen = false;
}

function runOnboardingWizard() {
  close();
  shell.openOnboarding();
}

async function togglePluginEnabled(pluginId: string, currentlyDisabled: boolean) {
  const enable = currentlyDisabled;
  const ok = await shell.setPluginEnabled(pluginId, enable);
  if (!ok) return;
  if (enable) {
    await runtime.registry.activate(pluginId);
  } else {
    await runtime.registry.deactivate(pluginId);
    if (activePluginSettingsId.value === pluginId) {
      activePluginSettingsId.value = null;
    }
  }
}

async function updatePlugin(record: LoadedPluginRecord) {
  const ext = record.external;
  const catalogUpdate = getCatalogUpdate(record);
  if ((!ext?.source && !catalogUpdate) || !ext || !isTauriRuntime() || updatingPluginId.value) {
    return;
  }

  const id = record.manifest.id;
  updatingPluginId.value = id;
  try {
    const updated = catalogUpdate
      ? await invoke<DiscoveredPlugin>("plugins_install_from_source", {
          req: {
            source: catalogUpdate.source,
            scope: ext.scope,
            workspacePath: shell.workspace.path,
            overwrite: true,
          },
        })
      : await invoke<DiscoveredPlugin>("plugins_update", {
          req: {
            id,
            scope: ext.scope,
            workspacePath: shell.workspace.path,
          },
        });

    if (!isExternalPluginTrusted(updated)) {
      await runtime.registry.replace(
        { manifest: updated.manifest, activate() {} },
        { external: updated, disabled: true },
      );
      if (!shell.pendingTrustPlugins.some((p) => p.discovered.id === updated.id)) {
        shell.pendingTrustPlugins.push({
          discovered: updated,
          onApprove: async () => {
            trustExternalPlugin(updated);
            const loaded = await loadExternalPlugin(updated);
            await runtime.registry.replace(loaded, { external: updated, disabled: false });
          },
          onDecline: () => {
            shell.pushToast("plugins", {
              level: "info",
              title: `Updated "${updated.manifest.name}" (disabled)`,
              body: "New permissions must be approved before enabling.",
            });
          },
        });
      }
      return;
    }

    const loaded = await loadExternalPlugin(updated);
    await runtime.registry.replace(loaded, { external: updated });
    shell.pushToast("plugins", {
      level: "info",
      title: `Updated "${updated.manifest.name}"`,
      body: `Now on v${updated.manifest.version} (${updated.source ?? ext.source ?? ext.dirPath})`,
    });
  } catch (err) {
    shell.pushToast("plugins", {
      level: "error",
      title: `Failed to update "${record.manifest.name}"`,
      body: err instanceof Error ? err.message : String(err),
    });
  } finally {
    updatingPluginId.value = null;
  }
}

async function uninstallPlugin(record: LoadedPluginRecord) {
  const ext = record.external;
  if (!ext?.managed || !isTauriRuntime() || uninstallingPluginId.value) return;

  const id = record.manifest.id;
  uninstallingPluginId.value = id;
  try {
    await runtime.registry.unregister(id);
    await invoke("plugins_uninstall", {
      req: {
        id,
        scope: ext.scope,
        workspacePath: shell.workspace.path,
      },
    });
    revokeExternalPluginTrust(ext);
    if (activePluginSettingsId.value === id) {
      activePluginSettingsId.value = null;
    }
    if (route.path === `/p/${id}` || route.path.startsWith(`/p/${id}/`)) {
      void router.push("/");
    }
    shell.pushToast("plugins", {
      level: "info",
      title: `Uninstalled "${record.manifest.name}"`,
      body: ext.dirPath,
    });
  } catch (err) {
    shell.pushToast("plugins", {
      level: "error",
      title: `Failed to uninstall "${record.manifest.name}"`,
      body: err instanceof Error ? err.message : String(err),
    });
  } finally {
    uninstallingPluginId.value = null;
  }
}

async function openReleasesPage() {
  if (isTauriRuntime()) {
    await openUrl(RELEASES_PAGE_URL);
  } else {
    window.open(RELEASES_PAGE_URL, "_blank", "noopener,noreferrer");
  }
}

const WORKSPACE_SECRETS_STORAGE_KEY = "att:workspace-secret-keys";

function loadSavedSecretKeys(): string[] {
  try {
    const raw = localStorage.getItem(WORKSPACE_SECRETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function parseSecretTarget(rawKey: string): { scope: string; key: string } {
  const slash = rawKey.indexOf("/");
  if (slash > 0 && slash < rawKey.length - 1) {
    return {
      scope: rawKey.slice(0, slash).trim(),
      key: rawKey.slice(slash + 1).trim(),
    };
  }
  return { scope: "workspace", key: rawKey.trim() };
}

const savedSecretKeys = ref<string[]>(loadSavedSecretKeys());
const secretPresence = ref<Record<string, boolean>>({});
const secretsLoading = ref(false);
const editingSecretKey = ref<string | null>(null);
const editingSecretValue = ref("");
const newSecretKey = ref("");
const newSecretValue = ref("");
const secretBusyKey = ref<string | null>(null);

const allSecretKeys = computed(() => {
  const set = new Set<string>([...shell.referencedSecrets, ...savedSecretKeys.value]);
  return Array.from(set).sort((a, b) => a.localeCompare(b));
});

function persistSavedSecretKeys(keys: string[]) {
  savedSecretKeys.value = keys;
  localStorage.setItem(WORKSPACE_SECRETS_STORAGE_KEY, JSON.stringify(keys));
}

async function refreshSecretStatuses() {
  if (!isTauriRuntime()) return;
  secretsLoading.value = true;
  try {
    const next: Record<string, boolean> = {};
    for (const rawKey of allSecretKeys.value) {
      const { scope, key } = parseSecretTarget(rawKey);
      if (!scope || !key) continue;
      try {
        const val = await invoke<string | null>("secrets_get", { pluginId: scope, key });
        next[rawKey] = Boolean(val && val.length > 0);
      } catch {
        next[rawKey] = false;
      }
    }
    secretPresence.value = next;
  } finally {
    secretsLoading.value = false;
  }
}

async function reloadWorkspaceAfterSecretChange() {
  if (!isTauriRuntime()) return;
  try {
    const payload = await invoke<LoadedWorkspacePayload>("config_reload");
    shell.applyLoadedWorkspace(payload);
    for (const [pluginId, value] of Object.entries(payload.plugins ?? {})) {
      runtime.eventBus.emit(`config:${pluginId}:changed`, value);
    }
  } catch (err) {
    shell.pushToast("shell", {
      level: "warn",
      title: "Secret saved, but config reload failed",
      body: err instanceof Error ? err.message : String(err),
    });
  }
}

async function saveSecret(rawKey: string, value: string) {
  const trimmedKey = rawKey.trim();
  const { scope, key } = parseSecretTarget(trimmedKey);
  if (!scope || !key || !value) return;
  if (!isTauriRuntime()) {
    shell.pushToast("shell", {
      level: "warn",
      title: "Desktop runtime required",
      body: "Storing secrets in the OS keychain requires the Tauri desktop app.",
    });
    return;
  }

  secretBusyKey.value = trimmedKey;
  try {
    await invoke("secrets_set", { pluginId: scope, key, value });
    if (!savedSecretKeys.value.includes(trimmedKey)) {
      persistSavedSecretKeys([...savedSecretKeys.value, trimmedKey]);
    }
    secretPresence.value = { ...secretPresence.value, [trimmedKey]: true };
    editingSecretKey.value = null;
    editingSecretValue.value = "";
    newSecretKey.value = "";
    newSecretValue.value = "";
    await reloadWorkspaceAfterSecretChange();
    shell.pushToast("shell", {
      level: "info",
      title: `Saved secret "${trimmedKey}"`,
      body: "Stored in OS keychain and applied to workspace config.",
    });
  } catch (err) {
    shell.pushToast("shell", {
      level: "error",
      title: `Failed to save secret "${trimmedKey}"`,
      body: err instanceof Error ? err.message : String(err),
    });
  } finally {
    secretBusyKey.value = null;
  }
}

async function deleteSecret(rawKey: string) {
  const { scope, key } = parseSecretTarget(rawKey);
  if (!scope || !key || !isTauriRuntime()) return;

  secretBusyKey.value = rawKey;
  try {
    await invoke("secrets_delete", { pluginId: scope, key });
    secretPresence.value = { ...secretPresence.value, [rawKey]: false };
    if (!shell.referencedSecrets.includes(rawKey)) {
      persistSavedSecretKeys(savedSecretKeys.value.filter((k) => k !== rawKey));
    }
    if (editingSecretKey.value === rawKey) {
      editingSecretKey.value = null;
      editingSecretValue.value = "";
    }
    await reloadWorkspaceAfterSecretChange();
    shell.pushToast("shell", {
      level: "info",
      title: `Removed secret "${rawKey}"`,
    });
  } catch (err) {
    shell.pushToast("shell", {
      level: "error",
      title: `Failed to remove secret "${rawKey}"`,
      body: err instanceof Error ? err.message : String(err),
    });
  } finally {
    secretBusyKey.value = null;
  }
}

watch(
  () => [shell.settingsOpen, shell.settingsSection] as const,
  ([open, section]) => {
    if (open && section === "workspace") {
      void refreshSecretStatuses();
    }
  },
);

function onKeyDown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key === ",") {
    e.preventDefault();
    if (shell.settingsOpen) {
      close();
    } else {
      shell.openSettings();
    }
  } else if (e.key === "Escape" && shell.settingsOpen) {
    if (
      shell.pendingTrustPlugins.length > 0 ||
      shell.commandPaletteOpen ||
      shell.addPluginModalOpen ||
      shell.onboardingOpen
    ) {
      return;
    }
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
        v-if="shell.settingsOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        @click.self="close"
      >
        <div
          class="att-modal-panel flex h-[min(560px,86vh)] w-full max-w-3xl overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated shadow-2xl"
        >
        <!-- Left Rail -->
        <aside
          class="flex w-52 shrink-0 flex-col border-r border-border-subtle bg-surface-base/70 p-3"
        >
          <div class="mb-3 flex items-center gap-2 px-1.5 text-sm font-semibold text-text-primary">
            <Settings class="h-4 w-4 text-accent" />
            <span>Settings</span>
          </div>

          <label class="relative mb-3 block">
            <Search
              class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            />
            <input
              v-model="searchQuery"
              type="text"
              aria-label="Filter settings"
              placeholder="Filter settings..."
              class="w-full rounded-md border border-border-subtle bg-surface-elevated py-1.5 pr-2 pl-8 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </label>

          <nav aria-label="Settings sections" class="flex-1 space-y-0.5 overflow-y-auto">
            <button
              v-for="item in filteredNavItems"
              :key="item.id"
              type="button"
              :aria-current="shell.settingsSection === item.id ? 'page' : undefined"
              class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors"
              :class="
                shell.settingsSection === item.id
                  ? 'bg-surface-hover text-text-primary'
                  : 'text-text-muted hover:bg-surface-hover/60 hover:text-text-primary'
              "
              @click="shell.settingsSection = item.id"
            >
              <span class="flex items-center gap-2 truncate">
                <component
                  :is="item.icon"
                  class="h-3.5 w-3.5 shrink-0"
                  :class="shell.settingsSection === item.id ? 'text-accent' : ''"
                />
                <span class="truncate">{{ item.label }}</span>
              </span>
              <span
                v-if="item.badge"
                class="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
              >
                {{ item.badge }}
              </span>
            </button>

            <p
              v-if="filteredNavItems.length === 0"
              class="px-2 py-4 text-center text-xs text-text-muted"
            >
              No matching sections
            </p>
          </nav>

          <div class="mt-2 border-t border-border-subtle pt-2.5 px-1.5 flex items-center gap-2">
            <AppLogo class="h-5 w-5 shrink-0" cut-color="var(--surface-base)" />
            <span class="truncate text-[11px] text-text-muted">
              All the Things
            </span>
          </div>
        </aside>

        <!-- Right Pane -->
        <div class="flex min-w-0 flex-1 flex-col">
          <header
            class="flex h-12 shrink-0 items-center justify-between border-b border-border-subtle px-5"
          >
            <h2 class="text-sm font-semibold text-text-primary">{{ activeSectionLabel }}</h2>
            <button
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
              aria-label="Close settings"
              @click="close"
            >
              <X class="h-4 w-4" />
            </button>
          </header>

          <div class="min-h-0 flex-1 overflow-y-auto p-5 space-y-5">
            <!-- Appearance -->
            <template v-if="shell.settingsSection === 'appearance'">
              <div
                class="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface-base p-4"
              >
                <div class="flex items-center gap-3.5 min-w-0">
                  <div
                    class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-surface-elevated"
                  >
                    <AppLogo class="h-8 w-8" />
                  </div>
                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-text-primary">
                      {{ APP_THEME_LABELS[shell.theme] }}
                    </div>
                    <div class="text-xs text-text-muted">
                      Active theme — logo accent tile and terminals update automatically.
                    </div>
                  </div>
                </div>
              </div>

              <div class="space-y-2.5">
                <div class="text-xs font-medium text-text-muted">Theme</div>
                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    v-for="meta in APP_THEME_META"
                    :key="meta.id"
                    type="button"
                    :aria-pressed="shell.theme === meta.id"
                    class="flex items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors"
                    :class="
                      shell.theme === meta.id
                        ? 'border-accent bg-surface-hover'
                        : 'border-border-subtle bg-surface-base hover:bg-surface-hover/70'
                    "
                    @click="shell.applyTheme(meta.id)"
                  >
                    <div class="space-y-2 min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span
                          class="h-4 w-4 rounded-sm border border-border-subtle"
                          :style="{ backgroundColor: meta.swatches.base }"
                        />
                        <span
                          class="h-4 w-4 rounded-sm border border-border-subtle"
                          :style="{ backgroundColor: meta.swatches.elevated }"
                        />
                        <span
                          class="h-4 w-4 rounded-sm border border-border-subtle"
                          :style="{ backgroundColor: meta.swatches.accent }"
                        />
                        <span
                          class="h-4 w-4 rounded-sm border border-border-subtle"
                          :style="{ backgroundColor: meta.swatches.text }"
                        />
                      </div>
                      <div>
                        <div class="text-xs font-semibold text-text-primary">{{ meta.label }}</div>
                        <div class="text-[11px] text-text-muted">{{ meta.vibe }}</div>
                      </div>
                    </div>
                    <span
                      v-if="shell.theme === meta.id"
                      class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg"
                    >
                      <Check class="h-3 w-3 stroke-[2.5]" />
                    </span>
                  </button>
                </div>
              </div>
            </template>

            <!-- Workspace -->
            <template v-else-if="shell.settingsSection === 'workspace'">
              <div class="space-y-3 rounded-lg border border-border-subtle bg-surface-base p-4 text-xs">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-text-muted">Name</span>
                  <span class="font-medium text-text-primary">{{ shell.workspace.name }}</span>
                </div>
                <div class="h-px bg-border-subtle" />
                <div class="flex items-center justify-between gap-3">
                  <span class="text-text-muted">Path</span>
                  <span class="truncate font-mono text-text-primary">{{ shell.workspace.path }}</span>
                </div>
                <div class="h-px bg-border-subtle" />
                <div class="flex items-center justify-between gap-3">
                  <span class="text-text-muted">Platform</span>
                  <span class="capitalize text-text-primary">{{ shell.workspace.platform }}</span>
                </div>
              </div>

              <div class="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface-base p-4">
                <div>
                  <div class="text-xs font-semibold text-text-primary">Workspace Config</div>
                  <div class="mt-0.5 text-xs text-text-muted">
                    Edit <code>all-the-things.yaml</code> to configure enabled/disabled plugins and defaults.
                  </div>
                </div>
                <button
                  type="button"
                  class="flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
                  @click="void shell.openWorkspaceConfig()"
                >
                  <FileCode class="h-3.5 w-3.5" />
                  <span>Open YAML</span>
                </button>
              </div>

              <div class="space-y-3 rounded-lg border border-border-subtle bg-surface-base p-4">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <div class="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                      <KeyRound class="h-3.5 w-3.5 text-accent" />
                      <span>Keychain Secrets</span>
                    </div>
                    <div class="mt-0.5 text-xs text-text-muted">
                      Store secrets in your OS keychain and reference them in
                      <code>all-the-things.yaml</code> as <code>${secret:KEY}</code> (or
                      <code>${secret:KEY:-fallback}</code>).
                    </div>
                  </div>
                  <button
                    v-if="isTauriRuntime()"
                    type="button"
                    class="flex shrink-0 items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated px-2 py-1 text-[11px] text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                    :disabled="secretsLoading"
                    @click="void refreshSecretStatuses()"
                  >
                    <RefreshCw class="h-3 w-3" :class="secretsLoading ? 'animate-spin' : ''" />
                    <span>Refresh</span>
                  </button>
                </div>

                <div
                  v-if="secretsLoading && allSecretKeys.length === 0"
                  class="rounded-md border border-border-subtle bg-surface-elevated/50 px-3 py-3 text-center text-xs text-text-muted"
                >
                  Checking keychain secrets...
                </div>
                <div
                  v-else-if="allSecretKeys.length === 0"
                  class="rounded-md border border-dashed border-border-subtle bg-surface-elevated/40 px-3 py-3 text-center text-xs text-text-muted"
                >
                  No secrets stored or referenced in this workspace yet.
                </div>
                <div v-else class="space-y-1.5">
                  <div
                    v-for="rawKey in allSecretKeys"
                    :key="rawKey"
                    class="rounded-md border border-border-subtle bg-surface-elevated/70 px-3 py-2 text-xs"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-2">
                        <code class="truncate font-mono text-text-primary" :title="rawKey">{{ rawKey }}</code>
                        <span
                          class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                          :class="
                            secretPresence[rawKey]
                              ? 'bg-status-ok/15 text-status-ok'
                              : 'bg-status-warn/15 text-status-warn'
                          "
                        >
                          {{ secretPresence[rawKey] ? "Stored" : "Missing" }}
                        </span>
                      </div>
                      <div class="flex shrink-0 items-center gap-1">
                        <CopyButton
                          :text="`\${secret:${rawKey}}`"
                          title="Copy ${secret:...} placeholder"
                        />
                        <button
                          type="button"
                          class="rounded border border-border-subtle bg-surface-base px-2.5 py-1 text-[11px] text-text-primary transition-colors hover:bg-surface-hover"
                          :disabled="secretBusyKey === rawKey"
                          :aria-label="`${secretPresence[rawKey] ? 'Update' : 'Set'} secret ${rawKey}`"
                          @click="
                            editingSecretKey = editingSecretKey === rawKey ? null : rawKey;
                            editingSecretValue = '';
                          "
                        >
                          {{ secretPresence[rawKey] ? "Update" : "Set" }}
                        </button>
                        <ConfirmButton
                          v-if="secretPresence[rawKey]"
                          label="Remove"
                          confirm-label="Delete?"
                          :aria-label="`Remove secret ${rawKey}`"
                          :disabled="secretBusyKey === rawKey"
                          @confirm="void deleteSecret(rawKey)"
                        />
                      </div>
                    </div>

                    <form
                      v-if="editingSecretKey === rawKey"
                      class="mt-2 flex items-center gap-2"
                      @submit.prevent="void saveSecret(rawKey, editingSecretValue)"
                    >
                      <input
                        v-model="editingSecretValue"
                        type="password"
                        autocomplete="off"
                        :aria-label="`New value for secret ${rawKey}`"
                        placeholder="Enter secret value..."
                        class="min-w-0 flex-1 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                      />
                      <button
                        type="submit"
                        class="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-fg disabled:opacity-50"
                        :disabled="!editingSecretValue || secretBusyKey === rawKey"
                      >
                        Save
                      </button>
                    </form>
                  </div>
                </div>

                <form
                  class="flex flex-wrap items-center gap-2 pt-1"
                  @submit.prevent="void saveSecret(newSecretKey, newSecretValue)"
                >
                  <input
                    v-model="newSecretKey"
                    type="text"
                    autocomplete="off"
                    aria-label="New secret name"
                    placeholder="SECRET_NAME"
                    class="w-40 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                  />
                  <input
                    v-model="newSecretValue"
                    type="password"
                    autocomplete="off"
                    aria-label="New secret value"
                    placeholder="Secret value (stored in OS keychain)"
                    class="min-w-0 flex-1 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    class="flex shrink-0 items-center gap-1 rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-accent-fg disabled:opacity-50"
                    :disabled="!newSecretKey.trim() || !newSecretValue || Boolean(secretBusyKey)"
                  >
                    <Plus class="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              </div>

              <div class="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface-base p-4">
                <div>
                  <div class="text-xs font-semibold text-text-primary">Setup Wizard</div>
                  <div class="mt-0.5 text-xs text-text-muted">
                    Re-run the onboarding wizard to configure workspace, starter modules, and theme.
                  </div>
                </div>
                <button
                  type="button"
                  class="flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
                  @click="runOnboardingWizard"
                >
                  <Sparkles class="h-3.5 w-3.5 text-accent" />
                  <span>Run Wizard</span>
                </button>
              </div>
            </template>

            <!-- Plugins -->
            <template v-else-if="shell.settingsSection === 'plugins'">
              <div v-if="plugins.length === 0" class="py-8 text-center text-xs text-text-muted">
                No plugins registered.
              </div>
              <div v-else class="space-y-2.5">
                <div class="flex items-center justify-between gap-2 text-[11px] text-text-muted">
                  <span>Drag or use arrows to reorder across the sidebar and Home Hub.</span>
                  <button
                    v-if="shell.pluginOrder.length > 0"
                    type="button"
                    class="shrink-0 font-medium text-accent hover:underline"
                    @click="shell.resetPluginOrder()"
                  >
                    Reset order
                  </button>
                </div>
                <div
                  v-for="(record, idx) in plugins"
                  :key="record.manifest.id"
                  draggable="true"
                  class="relative overflow-hidden rounded-lg border border-border-subtle bg-surface-base transition-opacity"
                  :class="draggingPluginId === record.manifest.id ? 'opacity-40' : ''"
                  @dragstart="onPluginDragStart(record.manifest.id, $event)"
                  @dragover="onPluginDragOver(record.manifest.id, $event)"
                  @drop="onPluginDrop(record.manifest.id, $event)"
                  @dragend="clearPluginDragState"
                >
                  <span
                    v-if="
                      dropTargetPluginId === record.manifest.id &&
                      dropPluginPosition === 'before'
                    "
                    class="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-accent"
                    aria-hidden="true"
                  />
                  <span
                    v-if="
                      dropTargetPluginId === record.manifest.id &&
                      dropPluginPosition === 'after'
                    "
                    class="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-accent"
                    aria-hidden="true"
                  />
                  <div class="flex flex-wrap items-center justify-between gap-3 p-3.5">
                    <div class="flex min-w-0 flex-1 items-center gap-2.5">
                      <GripVertical
                        class="h-4 w-4 shrink-0 cursor-grab text-text-muted/60 active:cursor-grabbing"
                        aria-hidden="true"
                      />
                      <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <span
                            class="truncate text-xs font-semibold text-text-primary"
                            :title="record.manifest.name"
                          >
                            {{ record.manifest.name }}
                          </span>
                          <span class="shrink-0 font-mono text-[10px] text-text-muted">
                            v{{ record.manifest.version }}
                          </span>
                          <span
                            v-if="record.external"
                            class="rounded border border-border-subtle bg-surface-elevated px-1.5 py-0.5 text-[10px] capitalize text-text-muted"
                            :title="record.external.dirPath"
                          >
                            {{ record.external.scope }}
                          </span>
                          <span
                            v-if="getCatalogUpdate(record)"
                            class="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent"
                          >
                            v{{ getCatalogUpdate(record)?.version }} available
                          </span>
                          <span
                            class="rounded px-1.5 py-0.5 text-[10px] font-medium capitalize"
                            :class="
                              record.status === 'active'
                                ? 'bg-status-ok/15 text-status-ok'
                                : record.status === 'error'
                                  ? 'bg-status-error/15 text-status-error'
                                  : 'bg-surface-hover text-text-muted'
                            "
                          >
                            {{ record.status }}
                          </span>
                        </div>
                        <p
                          class="mt-0.5 truncate text-[11px] text-text-muted"
                          :title="record.manifest.description"
                        >
                          {{ record.manifest.description }}
                        </p>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        class="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-35"
                        :disabled="idx === 0"
                        :aria-label="`Move ${record.manifest.name} up`"
                        title="Move up"
                        @click="shell.stepPluginOrder(record.manifest.id, -1, pluginIds)"
                      >
                        <ArrowUp class="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        class="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-35"
                        :disabled="idx === plugins.length - 1"
                        :aria-label="`Move ${record.manifest.name} down`"
                        title="Move down"
                        @click="shell.stepPluginOrder(record.manifest.id, 1, pluginIds)"
                      >
                        <ArrowDown class="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        v-if="record.settings && record.status !== 'disabled'"
                        type="button"
                        :aria-expanded="activePluginSettingsId === record.manifest.id"
                        :aria-label="`${activePluginSettingsId === record.manifest.id ? 'Hide' : 'Configure'} ${record.manifest.name} settings`"
                        class="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1 text-[11px] font-medium text-text-primary transition-colors hover:bg-surface-hover"
                        @click="
                          activePluginSettingsId =
                            activePluginSettingsId === record.manifest.id
                              ? null
                              : record.manifest.id
                        "
                      >
                        {{ activePluginSettingsId === record.manifest.id ? "Hide" : "Configure" }}
                      </button>
                      <button
                        type="button"
                        :aria-label="`${record.status === 'disabled' ? 'Enable' : 'Disable'} ${record.manifest.name}`"
                        class="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-surface-hover"
                        :class="
                          record.status === 'disabled'
                            ? 'text-accent'
                            : 'text-text-muted hover:text-text-primary'
                        "
                        @click="
                          void togglePluginEnabled(
                            record.manifest.id,
                            record.status === 'disabled',
                          )
                        "
                      >
                        {{ record.status === "disabled" ? "Enable" : "Disable" }}
                      </button>
                      <button
                        v-if="record.status !== 'disabled'"
                        type="button"
                        class="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                        title="Reload plugin"
                        :aria-label="`Reload ${record.manifest.name}`"
                        @click="void runtime.registry.reload(record.manifest.id)"
                      >
                        <RefreshCw class="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        v-if="record.external?.source || getCatalogUpdate(record)"
                        type="button"
                        class="flex h-7 w-7 items-center justify-center rounded-md border bg-surface-elevated transition-colors hover:bg-surface-hover disabled:opacity-40"
                        :class="
                          getCatalogUpdate(record)
                            ? 'border-accent/50 text-accent'
                            : 'border-border-subtle text-text-muted hover:text-text-primary'
                        "
                        :disabled="
                          updatingPluginId === record.manifest.id ||
                          uninstallingPluginId === record.manifest.id
                        "
                        :title="
                          getCatalogUpdate(record)
                            ? `Update to v${getCatalogUpdate(record)?.version} from ${getCatalogUpdate(record)?.source}`
                            : `Update from ${record.external?.source}`
                        "
                        :aria-label="`Update ${record.manifest.name}`"
                        @click="void updatePlugin(record)"
                      >
                        <Loader2
                          v-if="updatingPluginId === record.manifest.id"
                          class="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <Download v-else class="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <ConfirmButton
                        v-if="record.external?.managed"
                        confirm-label="Uninstall"
                        title="Uninstall plugin"
                        :aria-label="`Uninstall ${record.manifest.name}`"
                        :disabled="
                          uninstallingPluginId === record.manifest.id ||
                          updatingPluginId === record.manifest.id
                        "
                        @confirm="void uninstallPlugin(record)"
                      >
                        <template #icon>
                          <Loader2
                            v-if="uninstallingPluginId === record.manifest.id"
                            class="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <Trash2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
                        </template>
                      </ConfirmButton>
                    </div>
                  </div>
                  <div
                    v-if="record.settings && activePluginSettingsId === record.manifest.id"
                    class="border-t border-border-subtle bg-surface-elevated p-3.5"
                  >
                    <component :is="record.settings" :host="record.host" />
                  </div>
                </div>
              </div>
            </template>

            <!-- Shortcuts -->
            <template v-else-if="shell.settingsSection === 'shortcuts'">
              <div class="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-base">
                <div
                  v-for="s in shortcuts"
                  :key="s.keys"
                  class="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                >
                  <span class="text-text-primary">{{ s.action }}</span>
                  <kbd
                    class="rounded border border-border-subtle bg-surface-elevated px-2 py-0.5 font-mono text-[11px] text-text-muted"
                  >
                    {{ s.keys }}
                  </kbd>
                </div>
              </div>
            </template>

            <!-- Updates -->
            <template v-else-if="shell.settingsSection === 'updates'">
              <div class="space-y-4">
                <div class="rounded-lg border border-border-subtle bg-surface-base p-4">
                  <div class="flex items-center justify-between gap-3">
                    <div class="min-w-0 flex-1" aria-live="polite">
                      <p class="text-xs font-semibold text-text-primary">
                        All the Things<template v-if="updates.appVersion"> v{{ updates.appVersion }}</template>
                      </p>
                      <p v-if="updates.state === 'up-to-date'" class="mt-0.5 text-[11px] text-status-ok">
                        You're on the latest version.
                      </p>
                      <p
                        v-else-if="updates.state === 'available' && updates.availableUpdate"
                        class="mt-0.5 text-[11px] text-accent"
                      >
                        Version v{{ updates.availableUpdate.version }} is available.
                      </p>
                      <p v-else-if="updates.state === 'installing'" class="mt-0.5 text-[11px] text-text-muted">
                        {{ updates.message }}
                      </p>
                      <p v-else-if="updates.state === 'error'" class="mt-0.5 text-[11px] text-status-error">
                        {{ updates.message }}
                      </p>
                      <p v-else class="mt-0.5 text-[11px] text-text-muted">
                        Check for new desktop releases and install updates automatically.
                      </p>
                    </div>

                    <button
                      v-if="updates.state === 'available'"
                      type="button"
                      class="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition-opacity hover:opacity-90"
                      @click="void updates.installUpdate()"
                    >
                      <Download class="h-3.5 w-3.5" />
                      <span>Install &amp; Restart</span>
                    </button>
                    <button
                      v-else
                      type="button"
                      class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                      :disabled="updates.state === 'checking' || updates.state === 'installing'"
                      :aria-busy="updates.state === 'checking' || updates.state === 'installing'"
                      @click="void updates.checkForUpdates()"
                    >
                      <Loader2
                        v-if="updates.state === 'checking' || updates.state === 'installing'"
                        class="h-3.5 w-3.5 animate-spin"
                      />
                      <RefreshCw v-else class="h-3.5 w-3.5" />
                      <span>Check for Updates</span>
                    </button>
                  </div>
                </div>

                <div
                  v-if="
                    (updates.state === 'available' || updates.state === 'installing') &&
                    updates.availableUpdate
                  "
                  class="rounded-lg border border-border-subtle bg-surface-base p-4"
                >
                  <div class="mb-2 flex items-center justify-between gap-3">
                    <p class="text-xs font-semibold text-text-primary">What's new</p>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 text-[11px] text-text-muted transition-colors hover:text-text-primary"
                      @click="void openReleasesPage()"
                    >
                      <span>All releases</span>
                      <ExternalLink class="h-3 w-3" />
                    </button>
                  </div>
                  <pre
                    v-if="updates.availableUpdate.body"
                    class="max-h-60 overflow-y-auto whitespace-pre-wrap font-sans text-xs text-text-muted"
                  >{{ updates.availableUpdate.body }}</pre>
                  <p v-else class="text-[11px] text-text-muted">
                    No release notes available for v{{ updates.availableUpdate.version }}.
                  </p>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
    </Transition>
  </Teleport>
</template>
