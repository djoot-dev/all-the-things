<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";

const props = withDefaults(
  defineProps<{
    label?: string;
    confirmLabel?: string;
    title?: string;
    ariaLabel?: string;
    disabled?: boolean;
    size?: "xs" | "sm";
    timeoutMs?: number;
  }>(),
  {
    confirmLabel: "Confirm?",
    disabled: false,
    size: "sm",
    timeoutMs: 3000,
  },
);

const emit = defineEmits<{
  confirm: [];
}>();

const armed = ref(false);
let timerId: ReturnType<typeof setTimeout> | null = null;

function disarm() {
  armed.value = false;
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
}

function onClick() {
  if (props.disabled) return;
  if (!armed.value) {
    armed.value = true;
    timerId = setTimeout(disarm, props.timeoutMs);
    return;
  }
  disarm();
  emit("confirm");
}

onBeforeUnmount(disarm);
</script>

<template>
  <button
    type="button"
    :disabled="disabled"
    :title="armed ? 'Click again to confirm (or press Escape to cancel)' : title"
    :aria-label="ariaLabel ?? (armed ? confirmLabel : label)"
    class="inline-flex items-center justify-center gap-1 rounded-md border transition-all duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
    :class="[
      size === 'xs' ? 'h-6 px-1.5 text-[11px]' : 'h-7 px-2 text-xs',
      armed
        ? 'border-status-error/60 bg-status-error/15 font-medium text-status-error'
        : 'border-border-subtle bg-surface-elevated text-text-muted hover:border-status-error/40 hover:bg-surface-hover hover:text-status-error',
    ]"
    @click.stop="onClick"
    @keydown.escape.stop.prevent="disarm"
    @blur="disarm"
  >
    <slot v-if="!armed" name="icon" />
    <span v-if="armed">{{ confirmLabel }}</span>
    <span v-else-if="label">{{ label }}</span>
  </button>
</template>
