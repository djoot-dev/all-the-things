<script setup lang="ts">
import type { Component } from "vue";

defineProps<{
  icon?: Component;
  title: string;
  description?: string;
}>();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border-subtle bg-surface-elevated/60 px-6 py-12 text-center"
  >
    <div
      v-if="icon"
      class="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-base text-text-muted"
    >
      <component :is="icon" class="h-5 w-5" aria-hidden="true" />
    </div>
    <div>
      <h2 class="text-sm font-medium text-text-primary">{{ title }}</h2>
      <p v-if="description || $slots.description" class="mt-1 max-w-md text-xs text-text-muted">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <div v-if="$slots.actions" class="mt-1 flex flex-wrap items-center justify-center gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>
