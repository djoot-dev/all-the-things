<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useHost } from "@djoot-dev/all-the-things-sdk";
import { ConfirmButton, CopyButton, EmptyState, PageHeader, ThemedSelect } from "@all-the-things/ui";
import {
  Boxes,
  ExternalLink,
  AlertTriangle,
  Play,
  Square,
  RotateCw,
  ScrollText,
  Trash2,
} from "@lucide/vue";
import {
  applyProfile,
  clearLogs,
  loadServices,
  refreshPorts,
  restartService,
  runServiceAction,
  serviceState,
  startGroup,
  startService,
  stopGroup,
  stopService,
  toggleLogs,
  type ManagedServiceItem,
  type ServiceStatus,
} from "../service-runner";

function statusDotClass(status: ServiceStatus): string {
  switch (status) {
    case "running":
      return "bg-status-ok";
    case "starting":
      return "bg-status-warn animate-pulse";
    case "error":
      return "bg-status-error";
    default:
      return "bg-text-muted/40";
  }
}

function statusBadgeClass(status: ServiceStatus): string {
  switch (status) {
    case "running":
      return "bg-status-ok/15 text-status-ok";
    case "starting":
      return "bg-status-warn/15 text-status-warn";
    case "error":
      return "bg-status-error/15 text-status-error";
    default:
      return "border border-border-subtle text-text-muted";
  }
}

function onProfileChange(item: ManagedServiceItem, profile: string) {
  applyProfile(item, profile);
  void refreshPorts(item.ports);
}

const host = useHost();

const totalServices = computed(() =>
  serviceState.groups.reduce((sum, g) => sum + g.items.length, 0),
);
const runningServices = computed(() =>
  serviceState.groups.reduce(
    (sum, g) => sum + g.items.filter((i) => i.status === "running").length,
    0,
  ),
);

async function openExternal(url: string) {
  try {
    await host.ui.openExternal(url);
  } catch (err) {
    host.ui.notify({
      level: "error",
      title: "Could not open URL",
      body: err instanceof Error ? err.message : String(err),
    });
  }
}

function logText(item: ManagedServiceItem): string {
  return item.logs.map((line) => line.text).join("\n");
}

onMounted(() => {
  void loadServices();
});
</script>

<template>
  <div class="flex h-full flex-col gap-5 overflow-y-auto p-6">
    <PageHeader
      :icon="Boxes"
      title="Services"
      :subtitle="
        totalServices > 0
          ? `${runningServices} of ${totalServices} running across ${serviceState.groups.length} group${serviceState.groups.length === 1 ? '' : 's'}`
          : 'Manage local workspace services and logs'
      "
    >
      <template #actions>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 text-xs text-text-primary transition-colors hover:bg-surface-hover active:scale-[0.98]"
          title="Reload services and refresh ports"
          @click="void loadServices()"
        >
          <RotateCw class="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </template>
    </PageHeader>

    <EmptyState
      v-if="serviceState.groups.length === 0"
      :icon="Boxes"
      title="No services configured yet"
    >
      <template #description>
        Add entries under <code class="font-mono">plugins.services.groups</code> in
        <code class="font-mono">all-the-things.yaml</code>.
      </template>
    </EmptyState>

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div
        v-for="group in serviceState.groups"
        :key="group.name"
        class="rounded-lg border border-border-subtle bg-surface-elevated p-4"
      >
        <div class="flex items-center justify-between gap-4">
          <h2 class="pl-1 text-xs font-semibold tracking-wider text-text-muted uppercase">
            {{ group.name }}
          </h2>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-2 rounded border border-border-subtle bg-surface-base px-2.5 py-1 text-[11px] text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
              @click="void startGroup(group.name)"
            >
              <Play class="h-3 w-3" />
              <span>Start All</span>
            </button>
            <ConfirmButton
              confirm-label="Stop All?"
              :title="`Stop all services in ${group.name}`"
              :aria-label="`Stop all services in ${group.name}`"
              @confirm="void stopGroup(group.name)"
            >
              <template #icon>
                <Square class="h-3 w-3" />
              </template>
              <span>Stop All</span>
            </ConfirmButton>
          </div>
        </div>

        <ul class="mt-3 flex flex-col gap-2">
          <li
            v-for="item in group.items"
            :key="item.config.id"
            class="flex flex-col gap-2 rounded-md border border-border-subtle bg-surface-base px-3 py-2.5 text-xs"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span
                    class="h-2 w-2 shrink-0 rounded-full"
                    :class="statusDotClass(item.status)"
                  />
                  <span class="truncate font-medium text-text-primary">{{ item.config.id }}</span>
                  <span
                    class="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize"
                    :class="statusBadgeClass(item.status)"
                  >
                    {{ item.status }}
                  </span>
                </div>
                <div
                  v-if="item.commandDisplay"
                  class="mt-0.5 truncate pl-4 font-mono text-[11px] text-text-muted"
                >
                  {{ item.commandDisplay }}
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <ThemedSelect
                  v-if="item.resolved && item.resolved.availableProfiles.length > 1"
                  :model-value="item.resolved.profileName"
                  :options="item.resolved.availableProfiles"
                  :disabled="item.status === 'running' || item.status === 'starting'"
                  :aria-label="`Launch profile for ${item.config.id}`"
                  size="sm"
                  class="mr-1"
                  @update:model-value="onProfileChange(item, $event)"
                />

                <button
                  type="button"
                  class="inline-flex h-6 w-6 items-center justify-center rounded border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-status-ok disabled:pointer-events-none disabled:opacity-40"
                  :title="item.configError ? item.configError : 'Start'"
                  :aria-label="`Start ${item.config.id}`"
                  :disabled="item.status === 'running' || item.status === 'starting' || Boolean(item.configError)"
                  @click="void startService(item.config.id)"
                >
                  <Play class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="inline-flex h-6 w-6 items-center justify-center rounded border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-status-error disabled:pointer-events-none disabled:opacity-40"
                  title="Stop"
                  :aria-label="`Stop ${item.config.id}`"
                  :disabled="item.status !== 'running' && item.status !== 'starting'"
                  @click="void stopService(item.config.id)"
                >
                  <Square class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="inline-flex h-6 w-6 items-center justify-center rounded border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:pointer-events-none disabled:opacity-40"
                  title="Restart"
                  :aria-label="`Restart ${item.config.id}`"
                  :disabled="item.status === 'starting'"
                  @click="void restartService(item.config.id)"
                >
                  <RotateCw class="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  class="inline-flex h-6 w-6 items-center justify-center rounded border border-border-subtle bg-surface-elevated transition-colors hover:bg-surface-hover"
                  :class="item.expanded ? 'border-accent/50 text-accent' : 'text-text-muted hover:text-text-primary'"
                  title="Toggle logs"
                  :aria-label="`${item.expanded ? 'Hide' : 'Show'} logs for ${item.config.id}`"
                  :aria-expanded="item.expanded"
                  @click="toggleLogs(item.config.id)"
                >
                  <ScrollText class="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  v-if="item.openUrl"
                  type="button"
                  class="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded border border-border-subtle bg-surface-elevated text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                  :title="item.openUrl"
                  :aria-label="`Open ${item.config.id} in browser (${item.openUrl})`"
                  @click="openExternal(item.openUrl)"
                >
                  <ExternalLink class="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              v-if="item.configError || item.error"
              class="flex items-start gap-1.5 pl-4 text-[11px] text-status-error"
            >
              <AlertTriangle class="mt-0.5 h-3 w-3 shrink-0" />
              <span>{{ item.error ?? item.configError }}</span>
            </div>

            <div v-if="item.ports.length > 0" class="flex flex-wrap items-center gap-1.5 pl-4">
              <button
                v-for="port in item.ports"
                :key="port"
                type="button"
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] transition-colors"
                :class="
                  serviceState.openPorts[port]
                    ? 'bg-status-ok/15 text-status-ok hover:bg-status-ok/25'
                    : 'border border-border-subtle text-text-muted hover:text-text-primary'
                "
                :title="`Open http://localhost:${port}`"
                @click="openExternal(`http://localhost:${port}`)"
              >
                <span
                  class="h-1.5 w-1.5 rounded-full"
                  :class="serviceState.openPorts[port] ? 'bg-status-ok' : 'bg-text-muted/50'"
                />
                :{{ port }}
              </button>
            </div>

            <div
              v-if="item.actions.length > 0"
              class="flex flex-wrap items-center gap-2 pl-4"
            >
              <button
                v-for="action in item.actions"
                :key="action.id"
                type="button"
                class="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:pointer-events-none disabled:opacity-50"
                :class="action.status === 'error' ? 'border-status-error/50 text-status-error' : ''"
                :title="action.error ?? [action.config.command, ...(action.config.args ?? [])].join(' ')"
                :disabled="action.status === 'running'"
                @click="void runServiceAction(item.config.id, action.id)"
              >
                <span
                  v-if="action.status === 'running'"
                  class="h-1.5 w-1.5 animate-pulse rounded-full bg-status-warn"
                />
                <span>{{ action.config.label }}</span>
              </button>
            </div>

            <div
              v-if="item.expanded"
              class="mt-1 overflow-hidden rounded-md border border-border-subtle bg-term-bg"
            >
              <div
                class="flex items-center justify-between border-b border-border-subtle bg-surface-elevated/60 px-2.5 py-1 text-[10px] text-text-muted"
              >
                <span>Logs ({{ item.logs.length }} lines)</span>
                <div class="flex items-center gap-2">
                  <CopyButton
                    :text="logText(item)"
                    title="Copy logs"
                    @error="host.ui.notify({ level: 'error', title: 'Could not copy logs to clipboard' })"
                  />
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded px-2 py-0.5 hover:bg-surface-hover hover:text-status-error"
                    title="Clear logs"
                    @click="clearLogs(item.config.id)"
                  >
                    <Trash2 class="h-2.5 w-2.5" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>
              <div
                class="flex max-h-64 flex-col gap-0.5 overflow-y-auto p-2.5 font-mono text-[11px] leading-relaxed text-term-fg"
              >
                <span v-if="item.logs.length === 0" class="text-text-muted">No output yet.</span>
                <div
                  v-for="(line, idx) in item.logs"
                  :key="idx"
                  class="whitespace-pre-wrap break-words"
                  :class="line.stream === 'stderr' ? 'text-status-error' : ''"
                >{{ line.text }}</div>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
