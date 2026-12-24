<script setup lang="ts">
import {
  TooltipArrow,
  TooltipContent,
  TooltipPortal,
  TooltipRoot,
  TooltipTrigger,
} from "reka-ui";

export type TooltipTone = "ok" | "warn" | "error" | "neutral";

export interface TooltipBadge {
  label: string;
  tone?: TooltipTone;
  mono?: boolean;
}

export interface TooltipItem {
  label: string;
  value?: string;
  tone?: TooltipTone;
}

withDefaults(
  defineProps<{
    label: string;
    shortcut?: string;
    description?: string;
    badge?: TooltipBadge;
    items?: TooltipItem[];
    side?: "top" | "right" | "bottom" | "left";
    sideOffset?: number;
    align?: "start" | "center" | "end";
    delayDuration?: number;
    disabled?: boolean;
  }>(),
  {
    side: "top",
    sideOffset: 8,
    align: "center",
    disabled: false,
  },
);

function badgeClasses(tone: TooltipTone = "neutral", mono = false): string {
  const toneClass: Record<TooltipTone, string> = {
    ok: "bg-status-ok/15 text-status-ok",
    warn: "bg-status-warn/15 text-status-warn",
    error: "bg-status-error/15 text-status-error",
    neutral: "border border-border-subtle text-text-muted",
  };
  return `${toneClass[tone]} ${mono ? "font-mono" : ""}`;
}

function dotClasses(tone: TooltipTone = "neutral"): string {
  const toneClass: Record<TooltipTone, string> = {
    ok: "bg-status-ok",
    warn: "bg-status-warn",
    error: "bg-status-error",
    neutral: "bg-text-muted/50",
  };
  return toneClass[tone];
}
</script>

<template>
  <slot v-if="disabled" />
  <TooltipRoot v-else :delay-duration="delayDuration">
    <TooltipTrigger as-child>
      <slot />
    </TooltipTrigger>

    <TooltipPortal>
      <TooltipContent
        :side="side"
        :side-offset="sideOffset"
        :align="align"
        :collision-padding="10"
        class="att-tooltip z-50 max-w-64 rounded-lg border border-border-subtle bg-surface-elevated px-2.5 py-2 text-xs text-text-primary shadow-xl select-none"
      >
        <div class="flex items-center justify-between gap-2.5">
          <span class="truncate font-medium text-text-primary">{{ label }}</span>
          <div class="flex shrink-0 items-center gap-1.5">
            <span
              v-if="badge"
              class="rounded-full px-1.5 py-0.5 text-[10px] leading-none font-medium"
              :class="badgeClasses(badge.tone, badge.mono)"
            >
              {{ badge.label }}
            </span>
            <kbd
              v-if="shortcut"
              class="rounded border border-border-subtle bg-surface-base px-1 py-0.5 font-mono text-[10px] leading-none text-text-muted"
            >
              {{ shortcut }}
            </kbd>
          </div>
        </div>

        <p
          v-if="description"
          class="mt-1 text-[11px] leading-snug text-text-muted"
        >
          {{ description }}
        </p>

        <ul
          v-if="items && items.length > 0"
          class="mt-2 flex flex-col gap-1 border-t border-border-subtle/70 pt-1.5 text-[11px]"
        >
          <li
            v-for="item in items"
            :key="item.label"
            class="flex items-center justify-between gap-3"
          >
            <span class="flex min-w-0 items-center gap-1.5 text-text-primary">
              <span
                class="h-1.5 w-1.5 shrink-0 rounded-full"
                :class="dotClasses(item.tone)"
                aria-hidden="true"
              />
              <span class="truncate">{{ item.label }}</span>
            </span>
            <span v-if="item.value" class="shrink-0 font-mono text-[10px] text-text-muted">
              {{ item.value }}
            </span>
          </li>
        </ul>

        <slot name="content" />

        <TooltipArrow
          class="fill-surface-elevated stroke-border-subtle"
          :width="8"
          :height="4"
        />
      </TooltipContent>
    </TooltipPortal>
  </TooltipRoot>
</template>
