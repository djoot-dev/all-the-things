<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import TitleBar from "./shell/TitleBar.vue";
import Sidebar from "./shell/Sidebar.vue";
import StatusBar from "./shell/StatusBar.vue";
import CommandPalette from "./shell/CommandPalette.vue";
import AddPluginModal from "./shell/AddPluginModal.vue";
import PluginTrustModal from "./shell/PluginTrustModal.vue";
import SettingsModal from "./shell/SettingsModal.vue";
import ToastContainer from "./shell/ToastContainer.vue";
import { BACKGROUND_UPDATE_CHECK_MS, useUpdatesStore } from "./stores/updates";

const updates = useUpdatesStore();
let updateCheckTimerId: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  void updates.loadAppVersion();
  void updates.checkForUpdates({ silent: true });
  updateCheckTimerId = setInterval(() => {
    void updates.checkForUpdates({ silent: true });
  }, BACKGROUND_UPDATE_CHECK_MS);
});

onBeforeUnmount(() => {
  if (updateCheckTimerId !== null) clearInterval(updateCheckTimerId);
});
</script>

<template>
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
    <ToastContainer />
  </div>
</template>
