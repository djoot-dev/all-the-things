<script setup lang="ts">
import { onMounted, ref } from "vue";
import { GitBranch } from "@lucide/vue";
import { getScriptProxyHost } from "../index";

interface ProxyConfig {
  port?: number;
  rules?: Array<{ match: string; target: string; enabled: boolean }>;
  browser?: { executable?: string; profileDir?: string; flags?: string[] };
}

const config = ref<ProxyConfig>({ port: 8888, rules: [] });
const portOpen = ref(false);

onMounted(async () => {
  const host = getScriptProxyHost();
  if (!host) return;
  const loaded = await host.config.get<ProxyConfig>();
  if (loaded) config.value = loaded;
  portOpen.value = await host.net.isPortOpen(config.value.port ?? 8888);
});
</script>

<template>
  <div class="flex h-full flex-col gap-6 p-6">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <GitBranch class="h-5 w-5 text-status-warn" />
        <h1 class="text-lg font-semibold text-text-primary">Script Proxy</h1>
      </div>
      <span
        class="rounded-full px-2.5 py-1 font-mono text-xs"
        :class="
          portOpen
            ? 'bg-status-ok/15 text-status-ok'
            : 'border border-border-subtle text-text-muted'
        "
      >
        127.0.0.1:{{ config.port ?? 8888 }} · {{ portOpen ? "listening" : "idle" }}
      </span>
    </div>

    <div
      v-if="!config.rules?.length"
      class="rounded-lg border border-dashed border-border-subtle bg-surface-elevated p-6 text-sm text-text-muted"
    >
      No override rules configured yet. Add entries under
      <code class="font-mono">plugins.script-proxy.rules</code> in
      <code class="font-mono">all-the-things.yaml</code>.
    </div>

    <ul v-else class="flex flex-col gap-2">
      <li
        v-for="rule in config.rules"
        :key="rule.match"
        class="flex items-center justify-between gap-4 rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3 text-xs"
      >
        <div class="min-w-0 font-mono">
          <span class="text-text-primary">{{ rule.match }}</span>
          <span class="mx-2 text-text-muted">→</span>
          <span class="text-text-muted">{{ rule.target }}</span>
        </div>
        <span
          class="shrink-0 rounded-full px-2 py-0.5 text-[11px]"
          :class="
            rule.enabled
              ? 'bg-status-warn/15 text-status-warn'
              : 'bg-surface-hover text-text-muted'
          "
        >
          {{ rule.enabled ? "enabled" : "disabled" }}
        </span>
      </li>
    </ul>
  </div>
</template>
