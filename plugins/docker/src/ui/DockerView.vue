<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ConfirmButton, CopyButton, PageHeader } from "@all-the-things/ui";
import {
  Container,
  ExternalLink,
  Layers,
  Play,
  RefreshCw,
  RotateCw,
  ScrollText,
  Search,
  Square,
  Terminal,
  Trash2,
  X,
} from "@lucide/vue";
import {
  activeLogContainerId,
  busyContainerIds,
  closeOutputPane,
  composeBusy,
  composeFile,
  containers,
  errorKind,
  errorMessage,
  isWorkspaceContainer,
  loading,
  openContainerShell,
  openPortUrl,
  outputLines,
  outputMode,
  outputTitle,
  refreshDocker,
  runComposeAction,
  runContainerAction,
  runningCount,
  startPolling,
  stopPolling,
  streamActive,
  streamContainerLogs,
  terminalsAvailable,
  totalCount,
  workspaceProjectName,
  type DockerContainer,
} from "../docker-client";

const searchQuery = ref("");
const scope = ref<"all" | "workspace">("all");
const outputEl = ref<HTMLPreElement | null>(null);

const hasWorkspaceMatches = computed(
  () => Boolean(composeFile.value) || containers.value.some((c) => isWorkspaceContainer(c)),
);

const filteredContainers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return containers.value.filter((c) => {
    if (scope.value === "workspace" && !isWorkspaceContainer(c)) {
      return false;
    }
    if (!q) return true;
    return (
      c.names.toLowerCase().includes(q) ||
      c.image.toLowerCase().includes(q) ||
      (c.composeProject?.toLowerCase().includes(q) ?? false) ||
      (c.composeService?.toLowerCase().includes(q) ?? false)
    );
  });
});

interface ContainerGroup {
  key: string;
  label: string;
  isWorkspace: boolean;
  items: DockerContainer[];
  running: number;
}

const groupedContainers = computed<ContainerGroup[]>(() => {
  const groups = new Map<string, ContainerGroup>();

  for (const container of filteredContainers.value) {
    const project = container.composeProject;
    const key = project ? `project:${project}` : "other";
    const label = project ?? "Other containers";
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        label,
        isWorkspace: false,
        items: [],
        running: 0,
      };
      groups.set(key, group);
    }
    if (isWorkspaceContainer(container)) {
      group.isWorkspace = true;
    }
    if (container.state === "running") {
      group.running++;
    }
    group.items.push(container);
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.isWorkspace !== b.isWorkspace) return a.isWorkspace ? -1 : 1;
    if (a.key === "other") return 1;
    if (b.key === "other") return -1;
    return a.label.localeCompare(b.label);
  });
});

function stateDotClass(state: string): string {
  switch (state) {
    case "running":
      return "bg-status-ok";
    case "restarting":
    case "paused":
      return "bg-status-warn";
    case "dead":
      return "bg-status-error";
    default:
      return "bg-text-muted/50";
  }
}

function stateBadgeClass(state: string): string {
  switch (state) {
    case "running":
      return "text-status-ok bg-status-ok/10 border-status-ok/25";
    case "restarting":
    case "paused":
      return "text-status-warn bg-status-warn/10 border-status-warn/25";
    case "dead":
      return "text-status-error bg-status-error/10 border-status-error/25";
    default:
      return "text-text-muted bg-surface-hover border-border-subtle";
  }
}

async function handleRemoveClick(container: DockerContainer) {
  await runContainerAction(container, "rm");
}

watch(
  () => outputLines.value.length,
  async () => {
    await nextTick();
    if (outputEl.value) {
      outputEl.value.scrollTop = outputEl.value.scrollHeight;
    }
  },
);

function onKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape" && outputMode.value) {
    e.preventDefault();
    closeOutputPane();
  }
}

onMounted(() => {
  window.addEventListener("keydown", onKeyDown);
  void refreshDocker();
  startPolling();
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeyDown);
  stopPolling();
  closeOutputPane();
});
</script>

<template>
  <div class="flex h-full flex-col bg-surface-base text-text-primary">
    <div class="shrink-0 px-6 pt-6">
      <PageHeader :icon="Container" title="Docker">
        <template v-if="!errorKind" #badge>
          <span
            class="rounded-full border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] font-medium tabular-nums text-text-muted"
          >
            {{ runningCount }}/{{ totalCount }} running
          </span>
        </template>

        <template #actions>
          <div
            v-if="hasWorkspaceMatches"
            class="flex items-center rounded-md border border-border-subtle bg-surface-elevated p-0.5 text-xs"
          >
            <button
              type="button"
              :aria-pressed="scope === 'all'"
              class="rounded px-2 py-1 transition-colors"
              :class="
                scope === 'all'
                  ? 'bg-surface-hover font-medium text-text-primary'
                  : 'text-text-muted hover:text-text-primary'
              "
              @click="scope = 'all'"
            >
              All
            </button>
            <button
              type="button"
              :aria-pressed="scope === 'workspace'"
              class="rounded px-2 py-1 transition-colors"
              :class="
                scope === 'workspace'
                  ? 'bg-surface-hover font-medium text-text-primary'
                  : 'text-text-muted hover:text-text-primary'
              "
              @click="scope = 'workspace'"
            >
              Workspace
            </button>
          </div>

          <label class="relative flex items-center">
            <Search class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-text-muted" />
            <input
              v-model="searchQuery"
              type="text"
              aria-label="Filter containers"
              placeholder="Filter containers…"
              class="h-8 w-36 rounded-md border border-border-subtle bg-surface-elevated pl-8 pr-6 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none sm:w-44"
              @keydown.escape="searchQuery = ''"
            />
            <button
              v-if="searchQuery"
              type="button"
              class="absolute right-1.5 rounded p-0.5 text-text-muted hover:text-text-primary"
              aria-label="Clear container filter"
              @click="searchQuery = ''"
            >
              <X class="h-3 w-3" />
            </button>
          </label>

          <button
            type="button"
            class="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover active:scale-[0.98] disabled:opacity-50"
            :disabled="loading"
            title="Refresh containers"
            @click="refreshDocker()"
          >
            <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
            Refresh
          </button>
        </template>
      </PageHeader>
    </div>

    <!-- Main scrollable body -->
    <div class="min-h-0 flex-1 overflow-y-auto px-6 py-5">
      <!-- Error / daemon offline state -->
      <div
        v-if="errorKind"
        class="mx-auto max-w-lg rounded-lg border border-border-subtle bg-surface-elevated p-5"
      >
        <div class="flex items-start gap-3">
          <Container
            class="mt-0.5 h-5 w-5 shrink-0"
            :class="errorKind === 'error' ? 'text-status-error' : 'text-status-warn'"
          />
          <div class="min-w-0 flex-1">
            <h2 class="text-sm font-semibold">
              {{
                errorKind === "not-installed"
                  ? "Docker CLI not found"
                  : errorKind === "daemon-stopped"
                    ? "Docker daemon is not running"
                    : "Could not query Docker"
              }}
            </h2>
            <p class="mt-1 text-xs leading-relaxed text-text-muted">
              {{
                errorKind === "not-installed"
                  ? "Install Docker Desktop or Docker Engine and make sure the `docker` command is available on PATH."
                  : errorKind === "daemon-stopped"
                    ? "Start Docker Desktop (or the Docker service) and click Retry."
                    : errorMessage
              }}
            </p>
            <p
              v-if="errorKind !== 'error' && errorMessage"
              class="mt-2 rounded border border-border-subtle bg-surface-base p-2 font-mono text-[11px] text-text-muted"
            >
              {{ errorMessage }}
            </p>
            <button
              type="button"
              class="mt-3 inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-hover"
              :disabled="loading"
              @click="refreshDocker()"
            >
              <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
              Retry
            </button>
          </div>
        </div>
      </div>

      <div v-else class="flex flex-col gap-4">
        <!-- Workspace Compose bar -->
        <div
          v-if="composeFile"
          class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <Layers class="h-4 w-4 shrink-0 text-accent" />
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="truncate text-xs font-semibold">Workspace Compose</span>
                <span class="rounded border border-border-subtle bg-surface-base px-1.5 py-0.5 font-mono text-[11px] text-text-muted">
                  {{ composeFile }}
                </span>
              </div>
              <p v-if="workspaceProjectName" class="text-[11px] text-text-muted">
                Project: {{ workspaceProjectName }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex h-7 items-center gap-1.5 rounded-md border border-status-ok/30 bg-status-ok/10 px-2.5 text-xs font-medium text-status-ok transition-colors hover:bg-status-ok/20 disabled:opacity-50"
              :disabled="composeBusy !== null"
              @click="runComposeAction('up')"
            >
              <Play class="h-3 w-3" />
              {{ composeBusy === "up" ? "Starting…" : "Up" }}
            </button>
            <button
              type="button"
              class="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
              :disabled="composeBusy !== null"
              @click="runComposeAction('restart')"
            >
              <RotateCw class="h-3 w-3" :class="{ 'animate-spin': composeBusy === 'restart' }" />
              {{ composeBusy === "restart" ? "Restarting…" : "Restart" }}
            </button>
            <ConfirmButton
              :disabled="composeBusy !== null"
              confirm-label="Confirm Down"
              title="Stop and remove all Compose stack containers and networks"
              aria-label="Bring Compose stack down"
              @confirm="runComposeAction('down')"
            >
              <template #icon>
                <Square class="h-3 w-3" />
              </template>
              <span>{{ composeBusy === "down" ? "Stopping…" : "Down" }}</span>
            </ConfirmButton>
          </div>
        </div>

        <!-- Empty state -->
        <div
          v-if="groupedContainers.length === 0 && !loading"
          class="rounded-lg border border-dashed border-border-subtle bg-surface-elevated/40 px-6 py-10 text-center"
        >
          <Container class="mx-auto h-6 w-6 text-text-muted/60" />
          <p class="mt-2 text-sm font-medium">No containers found</p>
          <p class="mt-1 text-xs text-text-muted">
            {{
              searchQuery || scope === "workspace"
                ? "Try clearing your search or switching back to All."
                : composeFile
                  ? `Click Up above to start ${composeFile}.`
                  : "Start a container or add a compose.yaml to your workspace."
            }}
          </p>
        </div>

        <!-- Container groups -->
        <section
          v-for="group in groupedContainers"
          :key="group.key"
          class="overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated"
        >
          <header
            class="flex items-center justify-between border-b border-border-subtle bg-surface-base/40 px-3.5 py-2"
          >
            <div class="flex items-center gap-2">
              <Layers v-if="group.key !== 'other'" class="h-3.5 w-3.5 text-text-muted" />
              <Container v-else class="h-3.5 w-3.5 text-text-muted" />
              <span class="text-xs font-semibold">{{ group.label }}</span>
              <span
                v-if="group.isWorkspace"
                class="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
              >
                workspace
              </span>
            </div>
            <span class="text-[11px] tabular-nums text-text-muted">
              {{ group.running }}/{{ group.items.length }} running
            </span>
          </header>

          <ul class="divide-y divide-border-subtle">
            <li
              v-for="container in group.items"
              :key="container.id"
              class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-surface-hover/50"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="h-2 w-2 shrink-0 rounded-full"
                    :class="stateDotClass(container.state)"
                  />
                  <span class="truncate text-xs font-semibold">{{ container.names }}</span>
                  <span
                    class="rounded border px-1.5 py-0.5 text-[10px] font-medium capitalize"
                    :class="stateBadgeClass(container.state)"
                  >
                    {{ container.state }}
                  </span>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
                  <span class="truncate font-mono">{{ container.image }}</span>
                  <span>{{ container.status }}</span>
                  <template v-if="container.ports.length > 0">
                    <span class="inline-flex flex-wrap items-center gap-1.5">
                      <template v-for="port in container.ports" :key="port.label">
                        <button
                          v-if="port.url && container.state === 'running'"
                          type="button"
                          class="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-base px-1.5 py-0.5 font-mono text-[10px] text-accent transition-colors hover:bg-surface-hover"
                          :title="`Open ${port.url}`"
                          @click="openPortUrl(port.url)"
                        >
                          {{ port.label }}
                          <ExternalLink class="h-2.5 w-2.5" />
                        </button>
                        <span
                          v-else
                          class="rounded border border-border-subtle bg-surface-base px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
                        >
                          {{ port.label }}
                        </span>
                      </template>
                    </span>
                  </template>
                </div>
              </div>

              <!-- Row actions -->
              <div class="flex shrink-0 items-center gap-1">
                <button
                  v-if="container.state !== 'running'"
                  type="button"
                  class="inline-flex h-7 items-center gap-1 rounded border border-border-subtle bg-surface-base px-2 text-[11px] font-medium text-status-ok transition-colors hover:bg-status-ok/10 disabled:opacity-50"
                  :disabled="busyContainerIds[container.id]"
                  title="Start container"
                  @click="runContainerAction(container, 'start')"
                >
                  <Play class="h-3 w-3" />
                  Start
                </button>
                <button
                  v-else
                  type="button"
                  class="inline-flex h-7 items-center gap-1 rounded border border-border-subtle bg-surface-base px-2 text-[11px] font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                  :disabled="busyContainerIds[container.id]"
                  title="Stop container"
                  @click="runContainerAction(container, 'stop')"
                >
                  <Square class="h-3 w-3" />
                  Stop
                </button>

                <button
                  type="button"
                  class="inline-flex h-7 w-7 items-center justify-center rounded border border-border-subtle bg-surface-base text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
                  :disabled="busyContainerIds[container.id]"
                  title="Restart container"
                  :aria-label="`Restart ${container.names}`"
                  @click="runContainerAction(container, 'restart')"
                >
                  <RotateCw
                    class="h-3.5 w-3.5"
                    :class="{ 'animate-spin': busyContainerIds[container.id] }"
                    aria-hidden="true"
                  />
                </button>

                <button
                  type="button"
                  class="inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors"
                  :class="
                    activeLogContainerId === container.id && outputMode === 'logs'
                      ? 'border-accent/40 bg-accent/15 text-accent'
                      : 'border-border-subtle bg-surface-base text-text-muted hover:bg-surface-hover hover:text-text-primary'
                  "
                  :title="activeLogContainerId === container.id && outputMode === 'logs' ? 'Close logs' : 'View logs'"
                  @click="
                    activeLogContainerId === container.id && outputMode === 'logs'
                      ? closeOutputPane()
                      : streamContainerLogs(container)
                  "
                >
                  <ScrollText class="h-3 w-3" />
                  Logs
                </button>

                <button
                  v-if="terminalsAvailable && container.state === 'running'"
                  type="button"
                  class="inline-flex h-7 items-center gap-1 rounded border border-border-subtle bg-surface-base px-2 text-[11px] font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
                  title="Open shell in Terminals"
                  @click="openContainerShell(container)"
                >
                  <Terminal class="h-3 w-3" />
                  Shell
                </button>

                <ConfirmButton
                  size="sm"
                  confirm-label="Remove?"
                  :disabled="busyContainerIds[container.id]"
                  title="Remove container"
                  :aria-label="`Remove ${container.names}`"
                  @confirm="void handleRemoveClick(container)"
                >
                  <template #icon>
                    <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                  </template>
                </ConfirmButton>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <!-- Output / logs drawer -->
    <div
      v-if="outputMode"
      class="flex h-60 shrink-0 flex-col border-t border-border-subtle bg-term-bg text-term-fg"
    >
      <div
        class="flex h-8 shrink-0 items-center justify-between border-b border-border-subtle bg-surface-elevated px-3 text-xs text-text-primary"
      >
        <div class="flex min-w-0 items-center gap-2">
          <span
            class="h-1.5 w-1.5 shrink-0 rounded-full"
            :class="streamActive ? 'bg-status-ok animate-pulse' : 'bg-text-muted/50'"
          />
          <span class="truncate font-medium" :title="outputTitle">{{ outputTitle }}</span>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <CopyButton
            :text="outputLines.join('\n')"
            title="Copy output"
          />
          <button
            type="button"
            class="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
            title="Clear output"
            aria-label="Clear output"
            @click="outputLines.length = 0"
          >
            <Trash2 class="h-3 w-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
          <button
            type="button"
            class="inline-flex h-6 w-6 items-center justify-center rounded text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
            title="Close output (Esc)"
            aria-label="Close output drawer"
            @click="closeOutputPane()"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <pre
        ref="outputEl"
        class="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-3 font-mono text-[11px] leading-relaxed"
      >{{ outputLines.length > 0 ? outputLines.join("\n") : "Waiting for output…" }}</pre>
    </div>
  </div>
</template>
