<script setup lang="ts">
import { X } from "@lucide/vue";
import { useShellStore } from "../stores/shell";

const shell = useShellStore();
</script>

<template>
  <div
    role="region"
    aria-label="Notifications"
    aria-live="polite"
    class="pointer-events-none fixed right-4 bottom-10 z-40 flex flex-col gap-2"
  >
    <div
      v-for="toast in shell.toasts"
      :key="toast.id"
      :role="toast.level === 'error' ? 'alert' : 'status'"
      class="pointer-events-auto flex w-80 items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated p-3 shadow-lg"
    >
      <div class="min-w-0">
        <div
          class="text-xs font-medium"
          :class="{
            'text-status-error': toast.level === 'error',
            'text-status-warn': toast.level === 'warn',
            'text-text-primary': toast.level === 'info',
          }"
        >
          {{ toast.title }}
        </div>
        <p v-if="toast.body" class="mt-0.5 text-xs text-text-muted">{{ toast.body }}</p>
      </div>
      <button
        type="button"
        class="rounded p-0.5 text-text-muted hover:bg-surface-hover hover:text-text-primary"
        aria-label="Dismiss notification"
        @click="shell.dismissToast(toast.id)"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
