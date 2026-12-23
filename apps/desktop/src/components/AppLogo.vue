<script setup lang="ts">
withDefaults(
  defineProps<{
    /** Background color used for negative-space cutouts inside the logo tiles. */
    cutColor?: string;
  }>(),
  {
    cutColor: "var(--surface-elevated)",
  },
);
</script>

<template>
  <svg
    viewBox="0 0 128 128"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect x="14" y="14" width="56" height="100" rx="12" fill="var(--text-primary)" />
    <path
      d="M29 50 L44 64 L29 78"
      fill="none"
      :stroke="cutColor"
      stroke-width="7.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <line
      x1="47"
      y1="78"
      x2="57"
      y2="78"
      :stroke="cutColor"
      stroke-width="7.5"
      stroke-linecap="round"
    />

    <rect x="78" y="14" width="36" height="46" rx="10" fill="var(--accent)" />
    <circle cx="96" cy="37" r="8" :fill="cutColor" />

    <rect x="78" y="68" width="36" height="46" rx="10" fill="var(--text-primary)" />
    <rect x="86" y="81" width="20" height="6.5" rx="3.25" :fill="cutColor" />
    <rect x="86" y="94" width="13" height="6.5" rx="3.25" :fill="cutColor" />
  </svg>
</template>
