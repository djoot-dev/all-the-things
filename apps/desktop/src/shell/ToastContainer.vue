<script setup lang="ts">
import { AlertTriangle, Info, X, XCircle } from "@lucide/vue";
import { useShellStore } from "../stores/shell";

const shell = useShellStore();
</script>

<template>
  <div
    role="region"
    aria-label="Notifications"
    class="pointer-events-none fixed right-4 bottom-10 z-[60] flex flex-col gap-2"
  >
    <TransitionGroup name="att-toast">
      <div
        v-for="toast in shell.toasts"
        :key="toast.id"
        :role="toast.level === 'error' ? 'alert' : 'status'"
        :aria-live="toast.level === 'error' ? 'assertive' : 'polite'"
        class="pointer-events-auto relative flex w-80 items-start justify-between gap-2.5 overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated p-3 pl-3.5 shadow-xl"
        @mouseenter="shell.setToastPaused(toast.id, true)"
        @mouseleave="shell.setToastPaused(toast.id, false)"
        @focusin="shell.setToastPaused(toast.id, true)"
        @focusout="shell.setToastPaused(toast.id, false)"
      >
        <span
          class="absolute top-0 bottom-0 left-0 w-[3px]"
          :class="{
            'bg-status-error': toast.level === 'error',
            'bg-status-warn': toast.level === 'warn',
            'bg-accent': toast.level === 'info',
          }"
          aria-hidden="true"
        />
        <div class="flex min-w-0 items-start gap-2.5">
          <XCircle
            v-if="toast.level === 'error'"
            class="mt-0.5 h-4 w-4 shrink-0 text-status-error"
            aria-hidden="true"
          />
          <AlertTriangle
            v-else-if="toast.level === 'warn'"
            class="mt-0.5 h-4 w-4 shrink-0 text-status-warn"
            aria-hidden="true"
          />
          <Info
            v-else
            class="mt-0.5 h-4 w-4 shrink-0 text-accent"
            aria-hidden="true"
          />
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
            <p v-if="toast.body" class="mt-0.5 text-xs break-words text-text-muted">{{ toast.body }}</p>
          </div>
        </div>
        <button
          type="button"
          class="flex h-6 w-6 shrink-0 items-center justify-center rounded text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
          aria-label="Dismiss notification"
          @click="shell.dismissToast(toast.id)"
        >
          <X class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span
          class="att-toast-progress absolute right-0 bottom-0 left-0 h-[2px] opacity-60"
          :class="{
            'bg-status-error': toast.level === 'error',
            'bg-status-warn': toast.level === 'warn',
            'bg-accent': toast.level === 'info',
          }"
          :style="{
            animationDuration: `${toast.durationMs}ms`,
            animationPlayState: toast.paused ? 'paused' : 'running',
          }"
          aria-hidden="true"
        />
      </div>
    </TransitionGroup>
  </div>
</template>
