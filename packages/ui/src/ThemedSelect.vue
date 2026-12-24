<script setup lang="ts">
import { computed } from "vue";
import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from "reka-ui";
import { Check, ChevronDown } from "@lucide/vue";

export interface SelectOption {
  value: string;
  label: string;
}

const props = withDefaults(
  defineProps<{
    modelValue: string;
    options: Array<string | SelectOption>;
    ariaLabel?: string;
    placeholder?: string;
    disabled?: boolean;
    mono?: boolean;
    size?: "sm" | "md";
  }>(),
  {
    disabled: false,
    mono: false,
    size: "md",
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const normalizedOptions = computed<SelectOption[]>(() =>
  props.options.map((opt) =>
    typeof opt === "string" ? { value: opt, label: opt } : opt,
  ),
);

function onUpdate(val: unknown) {
  if (typeof val === "string") {
    emit("update:modelValue", val);
  }
}
</script>

<template>
  <SelectRoot :model-value="modelValue" :disabled="disabled" @update:model-value="onUpdate">
    <SelectTrigger
      :aria-label="ariaLabel"
      class="inline-flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-elevated text-text-primary transition-colors hover:bg-surface-hover focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      :class="[
        size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-8 px-2.5 text-xs',
        mono ? 'font-mono' : '',
      ]"
    >
      <SelectValue :placeholder="placeholder" class="truncate" />
      <ChevronDown class="h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
    </SelectTrigger>

    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="4"
        class="z-50 max-h-64 min-w-[var(--reka-select-trigger-width)] overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated p-1 shadow-2xl"
      >
        <SelectViewport class="overflow-y-auto">
          <SelectItem
            v-for="opt in normalizedOptions"
            :key="opt.value"
            :value="opt.value"
            class="relative flex cursor-pointer items-center justify-between gap-2 rounded-md py-1.5 pr-2.5 pl-2 text-xs text-text-primary outline-none select-none data-[highlighted]:bg-surface-hover data-[state=checked]:text-accent"
            :class="mono ? 'font-mono' : ''"
          >
            <SelectItemText class="truncate">{{ opt.label }}</SelectItemText>
            <SelectItemIndicator class="shrink-0">
              <Check class="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
