<script setup lang="ts">
import type { Component } from "vue";

defineProps<{
  title: string;
  subtitle?: string;
  icon?: Component;
}>();
</script>

<template>
  <header
    class="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle/70 pb-4"
  >
    <div class="flex min-w-0 items-center gap-3">
      <span
        v-if="icon"
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent/10 text-accent"
      >
        <component :is="icon" class="h-4 w-4" aria-hidden="true" />
      </span>
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="truncate text-base font-semibold tracking-tight text-text-primary">
            {{ title }}
          </h1>
          <slot name="badge" />
        </div>
        <div v-if="subtitle || $slots.subtitle" class="mt-0.5 text-xs text-text-muted">
          <slot name="subtitle">{{ subtitle }}</slot>
        </div>
      </div>
    </div>

    <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
