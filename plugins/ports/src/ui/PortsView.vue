<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { ConfirmButton, PageHeader } from "@all-the-things/ui";
import {
  ExternalLink,
  Network,
  RotateCw,
  Search,
  Skull,
  X,
} from "@lucide/vue";
import { useHost } from "@djoot-dev/all-the-things-sdk";
import {
  killPortProcess,
  portsState,
  probePort,
  scanPorts,
  startAutoRefresh,
  stopAutoRefresh,
  toggleAutoRefresh,
} from "../scanner";

const host = useHost();
const query = ref("");
const probeInput = ref("");
const probeResult = ref<string | null>(null);

const filteredPorts = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return portsState.ports;
  return portsState.ports.filter(
    (p) =>
      String(p.port).includes(q) ||
      p.processName.toLowerCase().includes(q) ||
      (p.pid !== null && String(p.pid).includes(q)) ||
      p.address.toLowerCase().includes(q),
  );
});

const duplicatePorts = computed(() => {
  const counts = new Map<number, number>();
  for (const p of portsState.ports) {
    counts.set(p.port, (counts.get(p.port) ?? 0) + 1);
  }
  const dupes = new Set<number>();
  for (const [port, count] of counts) {
    if (count > 1) dupes.add(port);
  }
  return dupes;
});

function rowKey(port: number, pid: number | null, address: string): string {
  return `${port}:${pid ?? "none"}:${address}`;
}

async function handleKill(pid: number | null): Promise<void> {
  if (pid === null) return;
  await killPortProcess(pid);
}

async function runProbe(): Promise<void> {
  const port = Number.parseInt(probeInput.value.trim(), 10);
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    probeResult.value = "Enter a valid port (1–65535)";
    return;
  }
  const open = await probePort(port);
  probeResult.value = open ? `Port ${port} is open` : `Port ${port} is closed`;
}

onMounted(() => {
  void scanPorts();
  startAutoRefresh();
});

onUnmounted(() => {
  stopAutoRefresh();
});
</script>

<template>
  <div class="flex h-full flex-col gap-5 overflow-y-auto p-6">
    <PageHeader
      :icon="Network"
      title="Ports & Processes"
      :subtitle="`${portsState.ports.length} listening TCP port${portsState.ports.length === 1 ? '' : 's'}`"
    >
      <template #actions>
        <button
          type="button"
          :aria-pressed="portsState.autoRefresh"
          class="h-8 rounded-md border px-2.5 text-xs transition-colors active:scale-[0.98]"
          :class="
            portsState.autoRefresh
              ? 'border-accent/40 bg-accent/15 text-accent'
              : 'border-border-subtle bg-surface-elevated text-text-muted hover:text-text-primary'
          "
          @click="toggleAutoRefresh()"
        >
          Auto-refresh: {{ portsState.autoRefresh ? "On" : "Off" }}
        </button>
        <button
          type="button"
          :disabled="portsState.loading"
          class="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 text-xs text-text-primary transition-colors hover:bg-surface-hover active:scale-[0.98] disabled:opacity-50"
          @click="scanPorts()"
        >
          <RotateCw class="h-3.5 w-3.5" :class="portsState.loading ? 'animate-spin' : ''" />
          <span>Refresh</span>
        </button>
      </template>
    </PageHeader>

    <div
      v-if="portsState.error"
      role="alert"
      class="flex items-start justify-between gap-3 rounded-lg border border-status-error/40 bg-surface-elevated px-4 py-3 text-xs text-status-error"
    >
      <span class="min-w-0 font-mono break-words">{{ portsState.error }}</span>
      <button
        type="button"
        class="shrink-0 rounded p-0.5 text-text-muted hover:bg-surface-hover hover:text-text-primary"
        aria-label="Dismiss error"
        @click="portsState.error = ''"
      >
        <X class="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <div class="relative min-w-52 flex-1">
        <Search class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
        <input
          v-model="query"
          type="text"
          aria-label="Filter ports by port, process, or PID"
          placeholder="Filter by port, process, or PID..."
          class="w-full rounded-md border border-border-subtle bg-surface-elevated py-1.5 pr-7 pl-8 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          @keydown.escape="query = ''"
        />
        <button
          v-if="query"
          type="button"
          class="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-text-muted hover:text-text-primary"
          aria-label="Clear port filter"
          @click="query = ''"
        >
          <X class="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      <form class="flex items-center gap-1.5" @submit.prevent="runProbe()">
        <input
          v-model="probeInput"
          type="text"
          inputmode="numeric"
          aria-label="Port number to check"
          placeholder="Check port"
          class="w-24 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          class="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary transition-colors hover:bg-surface-hover"
        >
          Probe
        </button>
        <span v-if="probeResult" class="font-mono text-[11px] text-text-muted">
          {{ probeResult }}
        </span>
      </form>
    </div>

    <div class="overflow-x-auto rounded-lg border border-border-subtle bg-surface-elevated">
      <table class="w-full border-collapse text-left text-xs">
        <thead class="border-b border-border-subtle bg-surface-base/60 text-[11px] text-text-muted">
          <tr>
            <th class="px-4 py-2 font-medium">Port</th>
            <th class="px-4 py-2 font-medium">Process</th>
            <th class="px-4 py-2 font-medium">PID</th>
            <th class="px-4 py-2 font-medium">Address</th>
            <th class="px-4 py-2 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border-subtle">
          <tr v-if="portsState.loading && portsState.ports.length === 0">
            <td colspan="5" class="px-4 py-6 text-center text-text-muted">
              Scanning listening TCP ports...
            </td>
          </tr>
          <tr v-else-if="filteredPorts.length === 0">
            <td colspan="5" class="px-4 py-6 text-center text-text-muted">
              {{
                portsState.ports.length === 0
                  ? "No listening TCP ports found."
                  : "No ports match your filter."
              }}
            </td>
          </tr>
          <tr
            v-for="entry in filteredPorts"
            :key="rowKey(entry.port, entry.pid, entry.address)"
            class="transition-colors hover:bg-surface-hover/60"
          >
            <td class="px-4 py-2.5 font-mono font-medium text-text-primary">
              <span>:{{ entry.port }}</span>
              <span
                v-if="duplicatePorts.has(entry.port)"
                title="Multiple sockets or PIDs are bound to this port (e.g. IPv4 and IPv6)"
                class="ml-1.5 rounded bg-status-warn/15 px-1.5 py-0.5 font-sans text-[10px] text-status-warn"
              >
                shared
              </span>
            </td>
            <td class="px-4 py-2.5 text-text-primary">{{ entry.processName }}</td>
            <td class="px-4 py-2.5 font-mono text-text-muted">
              {{ entry.pid ?? "—" }}
            </td>
            <td class="px-4 py-2.5 font-mono text-text-muted">{{ entry.address }}</td>
            <td class="px-4 py-2.5">
              <div class="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-base px-2 py-1 text-[11px] text-text-primary transition-colors hover:bg-surface-hover"
                  :title="`Open http://localhost:${entry.port}`"
                  @click="host.ui.openExternal(`http://localhost:${entry.port}`).catch((err) => host.ui.notify({ level: 'error', title: 'Could not open URL', body: err instanceof Error ? err.message : String(err) }))"
                >
                  <ExternalLink class="h-3 w-3" />
                  <span>Open</span>
                </button>
                <ConfirmButton
                  v-if="entry.pid !== null"
                  size="xs"
                  label="Kill"
                  confirm-label="Confirm Kill"
                  :title="`Kill process ${entry.pid}`"
                  @confirm="void handleKill(entry.pid)"
                >
                  <template #icon>
                    <Skull class="h-3 w-3" aria-hidden="true" />
                  </template>
                </ConfirmButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
