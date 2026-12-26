import { defineStore } from "pinia";
import { ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { NotifyOptions, WorkspaceInfo } from "@djoot-dev/all-the-things-sdk";
import type { DiscoveredPlugin } from "../core/external-plugins";
import {
  buildEffectiveRegistries,
  fetchPluginCatalog,
  loadUserPluginRegistries,
  saveUserPluginRegistries,
  type CatalogPluginEntry,
  type PluginRegistrySource,
  type RegistryFetchError,
} from "../core/plugin-catalog";

export type AppTheme = "obsidian" | "phosphor" | "paper" | "cobalt" | "sage";
export type SettingsSection = "appearance" | "workspace" | "plugins" | "shortcuts" | "updates";

export interface AppThemeMeta {
  id: AppTheme;
  label: string;
  vibe: string;
  swatches: {
    base: string;
    elevated: string;
    accent: string;
    text: string;
  };
}

export const APP_THEMES: AppTheme[] = ["sage", "obsidian", "phosphor", "paper", "cobalt"];

export const APP_THEME_META: AppThemeMeta[] = [
  {
    id: "sage",
    label: "Muted Sage",
    vibe: "Earthy low-contrast dark green-gray",
    swatches: { base: "#181a18", elevated: "#202320", accent: "#7ea888", text: "#e9e7df" },
  },
  {
    id: "obsidian",
    label: "Obsidian & Amber",
    vibe: "Warm dark studio with golden amber accent",
    swatches: { base: "#12110f", elevated: "#1a1815", accent: "#e09f24", text: "#ece7dc" },
  },
  {
    id: "phosphor",
    label: "Phosphor & Slate",
    vibe: "Cool dark slate with crisp emerald accent",
    swatches: { base: "#111314", elevated: "#181b1c", accent: "#2bb673", text: "#e6e8e6" },
  },
  {
    id: "paper",
    label: "Warm Paper",
    vibe: "Soft daylight surface with vermilion accent",
    swatches: { base: "#f1eee7", elevated: "#fbfaf6", accent: "#d94e2a", text: "#1a1917" },
  },
  {
    id: "cobalt",
    label: "Cobalt Night",
    vibe: "Neutral graphite with electric blue accent",
    swatches: { base: "#101214", elevated: "#171a1e", accent: "#3b82f6", text: "#e7eaee" },
  },
];

export const APP_THEME_LABELS: Record<AppTheme, string> = Object.fromEntries(
  APP_THEME_META.map((m) => [m.id, m.label]),
) as Record<AppTheme, string>;

export interface ToastMessage extends NotifyOptions {
  id: number;
  pluginId: string;
  durationMs: number;
  paused: boolean;
}

export interface WorkspaceEntry {
  id: string;
  name: string;
  configPath: string;
}

export interface WorkspaceRegistry {
  active: string;
  workspaces: WorkspaceEntry[];
}

export interface PluginSourceSpec {
  id: string;
  source: string;
}

export interface PluginRegistrySpec {
  name?: string;
  url: string;
}

export interface PendingTrustPlugin {
  discovered: DiscoveredPlugin;
  onApprove: () => Promise<void>;
  onDecline: () => void;
}

export interface LoadedWorkspacePayload {
  path: string;
  workspace: { name: string };
  enabledPlugins?: string[];
  disabledPlugins?: string[];
  pluginSources?: PluginSourceSpec[];
  pluginRegistries?: PluginRegistrySpec[];
  plugins: Record<string, unknown>;
  registry: WorkspaceRegistry;
  isFirstRun?: boolean;
  referencedSecrets?: string[];
}

const THEME_STORAGE_KEY = "att:theme";
const SIDEBAR_STORAGE_KEY = "att:sidebar-expanded";
const PLUGIN_ORDER_STORAGE_KEY = "att:plugin-order";
const ONBOARDING_STORAGE_KEY = "att:onboarding-completed";

function loadPluginOrder(): string[] {
  try {
    const raw = localStorage.getItem(PLUGIN_ORDER_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export const useShellStore = defineStore("shell", () => {
  const stored = localStorage.getItem(THEME_STORAGE_KEY) as AppTheme | null;
  const initialTheme: AppTheme = stored && APP_THEMES.includes(stored) ? stored : "sage";
  const theme = ref<AppTheme>(initialTheme);
  const sidebarExpanded = ref(localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true");
  const commandPaletteOpen = ref(false);
  const addPluginModalOpen = ref(false);
  const settingsOpen = ref(false);
  const settingsSection = ref<SettingsSection>("appearance");
  const onboardingOpen = ref(false);
  const onboardingIsFirstRun = ref(false);
  const builtInPluginIds = ref<string[]>([]);
  const toasts = ref<ToastMessage[]>([]);
  const workspace = ref<WorkspaceInfo>({
    name: "default-workspace",
    path: ".",
    platform: "windows",
  });
  const workspaces = ref<WorkspaceEntry[]>([]);
  const activeWorkspaceId = ref("default");
  const disabledPlugins = ref<string[]>([]);
  const pluginSources = ref<PluginSourceSpec[]>([]);
  const referencedSecrets = ref<string[]>([]);
  const workspacePluginRegistries = ref<PluginRegistrySpec[]>([]);
  const userPluginRegistries = ref<PluginRegistrySource[]>(loadUserPluginRegistries());
  const catalogPlugins = ref<CatalogPluginEntry[]>([]);
  const catalogErrors = ref<RegistryFetchError[]>([]);
  const catalogLoading = ref(false);
  const catalogLoaded = ref(false);
  const missingPluginSources = ref<PluginSourceSpec[]>([]);
  const pendingTrustPlugins = ref<PendingTrustPlugin[]>([]);
  const pluginOrder = ref<string[]>(loadPluginOrder());
  const configDir = ref("");
  const pluginsDir = ref("");

  const themeListeners = new Set<(next: string) => void>();
  const toastTimers = new Map<number, { timerId: number; startedAt: number; remainingMs: number }>();
  let nextToastId = 1;

  function applyTheme(next: AppTheme) {
    theme.value = next;
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    for (const cb of themeListeners) cb(next);
  }

  function cycleTheme() {
    const idx = APP_THEMES.indexOf(theme.value);
    applyTheme(APP_THEMES[(idx + 1) % APP_THEMES.length]);
  }

  function toggleSidebar() {
    sidebarExpanded.value = !sidebarExpanded.value;
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarExpanded.value));
  }

  function openSettings(section?: SettingsSection) {
    if (section) settingsSection.value = section;
    settingsOpen.value = true;
  }

  function hasCompletedOnboarding(): boolean {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === "true";
  }

  function startFirstRunOnboarding() {
    onboardingIsFirstRun.value = true;
    onboardingOpen.value = true;
  }

  function openOnboarding() {
    onboardingIsFirstRun.value = false;
    onboardingOpen.value = true;
  }

  function markOnboardingCompleted() {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "true");
    onboardingOpen.value = false;
    onboardingIsFirstRun.value = false;
  }

  function onThemeChange(cb: (next: string) => void): () => void {
    themeListeners.add(cb);
    return () => themeListeners.delete(cb);
  }

  function scheduleToastDismiss(id: number, delayMs: number) {
    const existing = toastTimers.get(id);
    if (existing) window.clearTimeout(existing.timerId);
    const timerId = window.setTimeout(() => dismissToast(id), Math.max(0, delayMs));
    toastTimers.set(id, { timerId, startedAt: Date.now(), remainingMs: Math.max(0, delayMs) });
  }

  function pushToast(pluginId: string, opts: NotifyOptions) {
    const id = nextToastId++;
    const durationMs = opts.level === "error" ? 8000 : opts.level === "warn" ? 6000 : 4500;
    toasts.value.push({ id, pluginId, durationMs, paused: false, ...opts });
    scheduleToastDismiss(id, durationMs);
  }

  function setToastPaused(id: number, paused: boolean) {
    const toast = toasts.value.find((t) => t.id === id);
    const entry = toastTimers.get(id);
    if (!toast || !entry || toast.paused === paused) return;
    toast.paused = paused;
    if (paused) {
      window.clearTimeout(entry.timerId);
      entry.remainingMs = Math.max(0, entry.remainingMs - (Date.now() - entry.startedAt));
    } else {
      scheduleToastDismiss(id, entry.remainingMs);
    }
  }

  function dismissToast(id: number) {
    const entry = toastTimers.get(id);
    if (entry) {
      window.clearTimeout(entry.timerId);
      toastTimers.delete(id);
    }
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  function applyLoadedWorkspace(payload: LoadedWorkspacePayload) {
    if (payload.path) workspace.value.path = payload.path;
    if (payload.workspace?.name) workspace.value.name = payload.workspace.name;
    disabledPlugins.value = payload.disabledPlugins ?? [];
    pluginSources.value = payload.pluginSources ?? [];
    referencedSecrets.value = payload.referencedSecrets ?? [];
    workspacePluginRegistries.value = payload.pluginRegistries ?? [];
    workspaces.value = payload.registry.workspaces;
    activeWorkspaceId.value = payload.registry.active;
  }

  function setPluginOrder(order: string[]) {
    pluginOrder.value = [...order];
    localStorage.setItem(PLUGIN_ORDER_STORAGE_KEY, JSON.stringify(pluginOrder.value));
  }

  function movePlugin(
    pluginId: string,
    beforePluginId: string | null,
    currentIds: string[],
  ) {
    if (pluginId === beforePluginId) return;
    const next = currentIds.filter((id) => id !== pluginId);
    if (beforePluginId === null) {
      next.push(pluginId);
    } else {
      const idx = next.indexOf(beforePluginId);
      if (idx === -1) {
        next.push(pluginId);
      } else {
        next.splice(idx, 0, pluginId);
      }
    }
    setPluginOrder(next);
  }

  function stepPluginOrder(pluginId: string, delta: -1 | 1, currentIds: string[]) {
    const idx = currentIds.indexOf(pluginId);
    if (idx === -1) return;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= currentIds.length) return;
    const next = [...currentIds];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setPluginOrder(next);
  }

  function resetPluginOrder() {
    pluginOrder.value = [];
    localStorage.removeItem(PLUGIN_ORDER_STORAGE_KEY);
  }

  function isPluginDisabled(pluginId: string): boolean {
    return disabledPlugins.value.includes(pluginId);
  }

  async function setPluginEnabled(pluginId: string, enabled: boolean): Promise<boolean> {
    if (!("__TAURI_INTERNALS__" in window)) {
      if (enabled) {
        disabledPlugins.value = disabledPlugins.value.filter((id) => id !== pluginId);
      } else if (!disabledPlugins.value.includes(pluginId)) {
        disabledPlugins.value = [...disabledPlugins.value, pluginId];
      }
      return true;
    }
    try {
      const updated = await invoke<string[]>("config_set_plugin_enabled", {
        pluginId,
        enabled,
      });
      disabledPlugins.value = updated;
      return true;
    } catch (err) {
      pushToast("shell", {
        level: "error",
        title: `Could not ${enabled ? "enable" : "disable"} plugin`,
        body: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  async function setPluginsEnabled(
    enabledIds: string[],
    disabledIds: string[],
  ): Promise<boolean> {
    if (!("__TAURI_INTERNALS__" in window)) {
      const next = new Set(disabledPlugins.value);
      for (const id of enabledIds) next.delete(id);
      for (const id of disabledIds) next.add(id);
      disabledPlugins.value = Array.from(next);
      return true;
    }
    try {
      const updated = await invoke<string[]>("config_set_plugins_enabled", {
        enabledIds,
        disabledIds,
      });
      disabledPlugins.value = updated;
      return true;
    } catch (err) {
      pushToast("shell", {
        level: "error",
        title: "Could not update plugin states",
        body: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  async function openWorkspaceConfig() {
    if (!("__TAURI_INTERNALS__" in window)) {
      pushToast("shell", {
        level: "warn",
        title: "Desktop runtime required",
        body: "Opening workspace config requires the Tauri desktop app.",
      });
      return;
    }
    try {
      await invoke<string>("config_open_file");
    } catch (err) {
      pushToast("shell", {
        level: "error",
        title: "Could not open config",
        body: err instanceof Error ? err.message : String(err),
      });
    }
  }

  async function switchWorkspace(id: string): Promise<LoadedWorkspacePayload | null> {
    if (!("__TAURI_INTERNALS__" in window)) return null;
    try {
      const payload = await invoke<LoadedWorkspacePayload>("workspace_switch", { id });
      applyLoadedWorkspace(payload);
      return payload;
    } catch (err) {
      pushToast("shell", {
        level: "error",
        title: "Could not switch workspace",
        body: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }

  async function createWorkspace(
    name: string,
    linkedConfigPath?: string,
  ): Promise<LoadedWorkspacePayload | null> {
    if (!("__TAURI_INTERNALS__" in window)) {
      pushToast("shell", {
        level: "warn",
        title: "Desktop runtime required",
        body: "Creating workspaces requires the Tauri desktop app.",
      });
      return null;
    }
    const payload = await invoke<LoadedWorkspacePayload>("workspace_create", {
      name,
      linkedConfigPath: linkedConfigPath?.trim() || null,
    });
    applyLoadedWorkspace(payload);
    return payload;
  }

  function effectivePluginRegistries(): PluginRegistrySource[] {
    return buildEffectiveRegistries(
      workspacePluginRegistries.value,
      userPluginRegistries.value,
    );
  }

  async function refreshPluginCatalog(force = false): Promise<void> {
    if (catalogLoading.value) return;
    if (catalogLoaded.value && !force) return;
    catalogLoading.value = true;
    try {
      const result = await fetchPluginCatalog(
        effectivePluginRegistries(),
        workspace.value.path,
      );
      catalogPlugins.value = result.plugins;
      catalogErrors.value = result.errors;
      catalogLoaded.value = true;
    } finally {
      catalogLoading.value = false;
    }
  }

  function addUserPluginRegistry(url: string, name?: string): boolean {
    const trimmed = url.trim();
    if (!trimmed) return false;
    if (effectivePluginRegistries().some((r) => r.url === trimmed)) return false;
    userPluginRegistries.value = [
      ...userPluginRegistries.value,
      { url: trimmed, name: name?.trim() || undefined, origin: "user" },
    ];
    saveUserPluginRegistries(userPluginRegistries.value);
    return true;
  }

  function removeUserPluginRegistry(url: string): void {
    userPluginRegistries.value = userPluginRegistries.value.filter((r) => r.url !== url);
    saveUserPluginRegistries(userPluginRegistries.value);
  }

  applyTheme(initialTheme);

  return {
    theme,
    sidebarExpanded,
    commandPaletteOpen,
    addPluginModalOpen,
    settingsOpen,
    settingsSection,
    onboardingOpen,
    onboardingIsFirstRun,
    builtInPluginIds,
    toasts,
    workspace,
    workspaces,
    activeWorkspaceId,
    disabledPlugins,
    pluginSources,
    referencedSecrets,
    workspacePluginRegistries,
    userPluginRegistries,
    catalogPlugins,
    catalogErrors,
    catalogLoading,
    catalogLoaded,
    missingPluginSources,
    pendingTrustPlugins,
    pluginOrder,
    configDir,
    pluginsDir,
    applyTheme,
    cycleTheme,
    toggleSidebar,
    openSettings,
    hasCompletedOnboarding,
    startFirstRunOnboarding,
    openOnboarding,
    markOnboardingCompleted,
    onThemeChange,
    pushToast,
    setToastPaused,
    dismissToast,
    applyLoadedWorkspace,
    isPluginDisabled,
    setPluginOrder,
    movePlugin,
    stepPluginOrder,
    resetPluginOrder,
    setPluginEnabled,
    setPluginsEnabled,
    openWorkspaceConfig,
    switchWorkspace,
    createWorkspace,
    effectivePluginRegistries,
    refreshPluginCatalog,
    addUserPluginRegistry,
    removeUserPluginRegistry,
  };
});
