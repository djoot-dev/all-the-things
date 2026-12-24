<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { Check, Copy } from "@lucide/vue";

const props = withDefaults(
  defineProps<{
    text: string;
    label?: string;
    copiedLabel?: string;
    title?: string;
  }>(),
  {
    label: "Copy",
    copiedLabel: "Copied",
    title: "Copy to clipboard",
  },
);

const emit = defineEmits<{
  copied: [];
  error: [];
}>();

const copied = ref(false);
let timerId: ReturnType<typeof setTimeout> | null = null;

async function handleCopy() {
  try {
    await navigator.clipboard.writeText(props.text);
    copied.value = true;
    if (timerId !== null) clearTimeout(timerId);
    timerId = setTimeout(() => {
      copied.value = false;
      timerId = null;
    }, 1600);
    emit("copied");
  } catch {
    emit("error");
  }
}

onBeforeUnmount(() => {
  if (timerId !== null) clearTimeout(timerId);
});
</script>

<template>
  <button
    type="button"
    class="inline-flex items-center gap-1.5 rounded px-2 py-0.5 transition-colors hover:bg-surface-hover active:scale-[0.97]"
    :class="copied ? 'text-status-ok' : 'text-text-muted hover:text-text-primary'"
    :title="copied ? copiedLabel : title"
    @click="void handleCopy()"
  >
    <Check v-if="copied" class="h-3 w-3" aria-hidden="true" />
    <Copy v-else class="h-3 w-3" aria-hidden="true" />
    <span>{{ copied ? copiedLabel : label }}</span>
  </button>
</template>
