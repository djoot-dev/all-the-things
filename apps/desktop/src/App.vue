<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted } from "vue";
import { useRouter } from "vue-router";
import { TooltipProvider } from "reka-ui";
import TitleBar from "./shell/TitleBar.vue";
import Sidebar from "./shell/Sidebar.vue";
import StatusBar from "./shell/StatusBar.vue";
import CommandPalette from "./shell/CommandPalette.vue";
import AddPluginModal from "./shell/AddPluginModal.vue";
import PluginTrustModal from "./shell/PluginTrustModal.vue";
import SettingsModal from "./shell/SettingsModal.vue";
import OnboardingModal from "./shell/OnboardingModal.vue";
import ToastContainer from "./shell/ToastContainer.vue";
import { RUNTIME_KEY } from "./core/runtime";
import { useShellStore } from "./stores/shell";
import { BACKGROUND_UPDATE_CHECK_MS, useUpdatesStore } from "./stores/updates";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const router = useRouter();
const updates = useUpdatesStore();
let updateCheckTimerId: ReturnType<typeof setInterval> | null = null;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

function onGlobalKeyDown(e: KeyboardEvent) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
  if (isEditableTarget(e.target)) return;

  const key = e.key.toLowerCase();
  if (key === "b" && !e.shiftKey) {
    e.preventDefault();
    shell.toggleSidebar();
    return;
  }

  if (!e.shiftKey && key >= "1" && key <= "9") {
    const slot = Number(key);
    if (slot === 1) {
      e.preventDefault();
      void router.push("/");
      return;
    }
    const items = runtime.registry.sidebarItems();
    const target = items[slot - 2];
    if (target) {
      e.preventDefault();
      void router.push(`/p/${target.manifest.id}`);
    }
  }
}

onMounted(() => {
  window.addEventListener("keydown", onGlobalKeyDown);
  void updates.loadAppVersion();
  void updates.checkForUpdates({ silent: true });
  updateCheckTimerId = setInterval(() => {
    void updates.checkForUpdates({ silent: true });
  }, BACKGROUND_UPDATE_CHECK_MS);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onGlobalKeyDown);
  if (updateCheckTimerId !== null) clearInterval(updateCheckTimerId);
});
</script>

<template>
  <TooltipProvider :delay-duration="260" :skip-delay-duration="150">
    <div class="flex h-full w-full flex-col overflow-hidden bg-surface-base text-text-primary">
      <TitleBar />
      <div class="flex min-h-0 flex-1">
        <Sidebar />
        <main class="min-w-0 flex-1 overflow-auto">
          <RouterView />
        </main>
      </div>
      <StatusBar />
      <CommandPalette />
      <AddPluginModal />
      <PluginTrustModal />
      <SettingsModal />
      <OnboardingModal />
      <ToastContainer />
    </div>
  </TooltipProvider>
</template>
