<script setup lang="ts">
import { provide, type Component } from "vue";
import { HOST_KEY, type HostAPI } from "@djoot-dev/all-the-things-sdk";

const props = defineProps<{
  component: Component;
  host: HostAPI;
}>();

provide(HOST_KEY, props.host);
</script>

<template>
  <component :is="component" />
</template>
