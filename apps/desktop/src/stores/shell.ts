import { defineStore } from "pinia";
import { ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { NotifyOptions, WorkspaceInfo } from "@all-the-things/plugin-sdk";

export type AppTheme = "dark" | "midnight" | "light";

export interface ToastMessage extends NotifyOptions {
  id: number;
  pluginId: string;
}

const THEME_STORAGE_KEY = "att:theme";

export const useShellStore = defineStore("shell", () => {
  const initialTheme = (localStorage.getItem(THEME_STORAGE_KEY) as AppTheme | null) ?? "dark";
  const theme = ref<AppTheme>(initialTheme);
  const commandPaletteOpen = ref(false);
  const toasts = ref<ToastMessage[]>([]);
  const workspace = ref<WorkspaceInfo>({
    name: "default-workspace",
    path: ".",
    platform: "windows",
  });

  const themeListeners = new Set<(next: string) => void>();
  let nextToastId = 1;

  function applyTheme(next: AppTheme) {
    theme.value = next;
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    for (const cb of themeListeners) cb(next);
  }

  function cycleTheme() {
    const order: AppTheme[] = ["dark", "midnight", "light"];
    const idx = order.indexOf(theme.value);
    applyTheme(order[(idx + 1) % order.length]);
  }

  function onThemeChange(cb: (next: string) => void): () => void {
    themeListeners.add(cb);
    return () => themeListeners.delete(cb);
  }

  function pushToast(pluginId: string, opts: NotifyOptions) {
    const id = nextToastId++;
    toasts.value.push({ id, pluginId, ...opts });
    window.setTimeout(() => dismissToast(id), 4500);
  }

  function dismissToast(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  async function openWorkspaceConfig() {
    if (!("__TAURI_INTERNALS__" in window)) {
      pushToast("shell", {
        level: "warn",
        title: "Desktop runtime required",
        body: "Opening all-the-things.yaml requires the Tauri desktop app.",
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

  applyTheme(initialTheme);

  return {
    theme,
    commandPaletteOpen,
    toasts,
    workspace,
    applyTheme,
    cycleTheme,
    onThemeChange,
    pushToast,
    dismissToast,
    openWorkspaceConfig,
  };
});
