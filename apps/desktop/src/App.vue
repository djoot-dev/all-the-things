<script setup lang="ts">
import TitleBar from "./shell/TitleBar.vue";
import Sidebar from "./shell/Sidebar.vue";
import StatusBar from "./shell/StatusBar.vue";
import CommandPalette from "./shell/CommandPalette.vue";
import AddPluginModal from "./shell/AddPluginModal.vue";
import SettingsModal from "./shell/SettingsModal.vue";
import ToastContainer from "./shell/ToastContainer.vue";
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
    <SettingsModal />
    <ToastContainer />
  </div>
</template>
