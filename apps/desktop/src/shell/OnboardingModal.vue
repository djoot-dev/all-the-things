<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileCode,
  FolderOpen,
  Loader2,
  Palette,
  Puzzle,
  Sparkles,
  X,
} from "@lucide/vue";
import { resolvePluginIcon } from "../core/icons";
import { RUNTIME_KEY } from "../core/runtime";
import { APP_THEME_META, type AppTheme, useShellStore } from "../stores/shell";
import AppLogo from "../components/AppLogo.vue";

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();
const route = useRoute();
const router = useRouter();

const STEPS = [
  { id: "workspace", label: "Workspace", icon: FolderOpen },
  { id: "modules", label: "Modules", icon: Puzzle },
  { id: "theme", label: "Theme", icon: Palette },
] as const;

const step = ref(0);
const workspaceName = ref("");
const linkedPath = ref("");
const workspaceError = ref<string | null>(null);
const applyError = ref<string | null>(null);
const selectedPluginIds = ref<Set<string>>(new Set());
const applying = ref(false);

const builtInPlugins = computed(() => {
  const builtInSet = new Set(shell.builtInPluginIds);
  return runtime.registry.list().filter((r) => builtInSet.has(r.manifest.id));
});

const selectedCount = computed(() => selectedPluginIds.value.size);

const isDefaultName = (name: string) => {
  const lower = name.trim().toLowerCase();
  return !lower || lower === "default" || lower === "default-workspace";
};

function resetForm() {
  step.value = 0;
  workspaceName.value = shell.workspace.name;
  linkedPath.value = "";
  workspaceError.value = null;
  applying.value = false;

  if (shell.onboardingIsFirstRun) {
    // New users opt into the built-in plugins they want; the rest stay disabled by default.
    selectedPluginIds.value = new Set();
  } else {
    selectedPluginIds.value = new Set(
      builtInPlugins.value
        .filter((r) => r.status !== "disabled")
        .map((r) => r.manifest.id),
    );
  }
}

watch(
  () => shell.onboardingOpen,
  (open) => {
    if (open) resetForm();
  },
  { immediate: true },
);

function togglePlugin(pluginId: string) {
  const next = new Set(selectedPluginIds.value);
  if (next.has(pluginId)) {
    next.delete(pluginId);
  } else {
    next.add(pluginId);
  }
  selectedPluginIds.value = next;
}

function selectAllPlugins() {
  selectedPluginIds.value = new Set(builtInPlugins.value.map((r) => r.manifest.id));
}

function clearAllPlugins() {
  selectedPluginIds.value = new Set();
}

function selectTheme(next: AppTheme) {
  shell.applyTheme(next);
}

async function pickProjectFolder() {
  workspaceError.value = null;
  if (!("__TAURI_INTERNALS__" in window)) {
    workspaceError.value = "Folder picker requires the Tauri desktop app.";
    return;
  }
  try {
    const selected = await openDialog({
      multiple: false,
      directory: true,
      title: "Select project folder",
    });
    if (typeof selected === "string" && selected) {
      linkedPath.value = selected;
      if (isDefaultName(workspaceName.value)) {
        const parts = selected.split(/[\\/]/).filter(Boolean);
        if (parts.length >= 1) {
          workspaceName.value = parts[parts.length - 1]!;
        }
      }
    }
  } catch (err) {
    workspaceError.value = err instanceof Error ? err.message : String(err);
  }
}

async function pickYamlFile() {
  workspaceError.value = null;
  if (!("__TAURI_INTERNALS__" in window)) {
    workspaceError.value = "File picker requires the Tauri desktop app.";
    return;
  }
  try {
    const selected = await openDialog({
      multiple: false,
      directory: false,
      title: "Select workspace YAML config",
      filters: [{ name: "YAML", extensions: ["yaml", "yml"] }],
    });
    if (typeof selected === "string" && selected) {
      linkedPath.value = selected;
      if (isDefaultName(workspaceName.value)) {
        const parts = selected.split(/[\\/]/).filter(Boolean);
        if (parts.length >= 2) {
          workspaceName.value = parts[parts.length - 2]!;
        }
      }
    }
  } catch (err) {
    workspaceError.value = err instanceof Error ? err.message : String(err);
  }
}

async function skip() {
  if (applying.value) return;
  if (shell.onboardingIsFirstRun) {
    applying.value = true;
    try {
      // Persist all built-in plugins as disabled so subsequent launches respect the skipped state.
      await shell.setPluginsEnabled([], [...shell.builtInPluginIds]);
      shell.markOnboardingCompleted();
    } finally {
      applying.value = false;
    }
  } else {
    shell.onboardingOpen = false;
  }
}

async function finish() {
  if (applying.value) return;
  applying.value = true;
  workspaceError.value = null;
  applyError.value = null;

  try {
    const trimmedName = workspaceName.value.trim();
    const trimmedPath = linkedPath.value.trim();
    const workspaceChanged =
      trimmedPath.length > 0 || (trimmedName.length > 0 && trimmedName !== shell.workspace.name);

    if (workspaceChanged && "__TAURI_INTERNALS__" in window) {
      try {
        await shell.createWorkspace(trimmedName || shell.workspace.name, trimmedPath || undefined);
      } catch (err) {
        workspaceError.value = err instanceof Error ? err.message : String(err);
        step.value = 0;
        return;
      }
    }

    const enabledIds: string[] = [];
    const disabledIds: string[] = [];
    for (const id of shell.builtInPluginIds) {
      if (selectedPluginIds.value.has(id)) {
        enabledIds.push(id);
      } else {
        disabledIds.push(id);
      }
    }

    const persisted = await shell.setPluginsEnabled(enabledIds, disabledIds);
    if (!persisted) {
      applyError.value = "Could not save plugin selection. Please try again.";
      return;
    }

    for (const id of enabledIds) {
      const record = runtime.registry.records.get(id);
      if (record && record.status === "disabled") {
        await runtime.registry.activate(id);
      }
    }
    for (const id of disabledIds) {
      const record = runtime.registry.records.get(id);
      if (record && record.status !== "disabled") {
        await runtime.registry.deactivate(id);
      }
    }

    const activePluginMatch = route.path.match(/^\/p\/([^/]+)/);
    if (activePluginMatch && disabledIds.includes(activePluginMatch[1]!)) {
      void router.push("/");
    }

    shell.markOnboardingCompleted();
  } finally {
    applying.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (!shell.onboardingOpen) return;
  if (
    shell.pendingTrustPlugins.length > 0 ||
    shell.commandPaletteOpen ||
    shell.addPluginModalOpen
  ) {
    return;
  }
  if (e.key === "Escape" && !shell.onboardingIsFirstRun) {
    e.preventDefault();
    void skip();
  }
}

onMounted(() => window.addEventListener("keydown", onKeyDown));
onUnmounted(() => window.removeEventListener("keydown", onKeyDown));
</script>

<template>
  <Teleport to="body">
    <Transition name="att-modal">
      <div
        v-if="shell.onboardingOpen"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[3px]"
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to All the Things"
        @click.self="!shell.onboardingIsFirstRun && void skip()"
      >
        <div
          class="att-modal-panel flex max-h-[min(640px,90vh)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-elevated shadow-2xl"
        >
          <!-- Header -->
          <header class="flex items-center justify-between gap-4 border-b border-border-subtle px-6 py-4">
            <div class="flex items-center gap-3">
              <AppLogo class="h-7 w-7 shrink-0" cut-color="var(--surface-elevated)" />
              <div>
                <h1 class="text-sm font-semibold text-text-primary">
                  {{ shell.onboardingIsFirstRun ? "Welcome to All the Things" : "Setup Wizard" }}
                </h1>
                <p class="text-[11px] text-text-muted">
                  Configure your workspace, starter modules, and appearance.
                </p>
              </div>
            </div>

            <button
              v-if="!shell.onboardingIsFirstRun"
              type="button"
              class="rounded-md p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
              aria-label="Close setup wizard"
              @click="void skip()"
            >
              <X class="h-4 w-4" />
            </button>
          </header>

          <!-- Step indicator -->
          <div class="flex items-center gap-2 border-b border-border-subtle/70 bg-surface-base/50 px-6 py-2.5">
            <button
              v-for="(item, idx) in STEPS"
              :key="item.id"
              type="button"
              :aria-current="step === idx ? 'step' : undefined"
              class="flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
              :class="
                step === idx
                  ? 'bg-surface-hover text-text-primary'
                  : idx < step
                    ? 'text-accent hover:bg-surface-hover/50'
                    : 'text-text-muted hover:bg-surface-hover/40 hover:text-text-primary'
              "
              @click="step = idx"
            >
              <span
                class="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold"
                :class="
                  step === idx
                    ? 'bg-accent text-accent-fg'
                    : idx < step
                      ? 'bg-accent/20 text-accent'
                      : 'border border-border-subtle text-text-muted'
                "
              >
                <Check v-if="idx < step" class="h-2.5 w-2.5 stroke-[2.5]" />
                <span v-else>{{ idx + 1 }}</span>
              </span>
              <span>{{ item.label }}</span>
            </button>
          </div>

          <!-- Body -->
          <div class="min-h-0 flex-1 overflow-y-auto p-6">
            <!-- Step 1: Workspace -->
            <div v-if="step === 0" class="space-y-4">
              <div>
                <h2 class="text-sm font-semibold text-text-primary">Set up your workspace</h2>
                <p class="mt-1 text-xs text-text-muted">
                  Give your workspace a name and optionally point it to an existing project folder or
                  <code class="font-mono text-[11px]">all-the-things.yaml</code>.
                </p>
              </div>

              <div class="space-y-3 rounded-lg border border-border-subtle bg-surface-base p-4">
                <div>
                  <label
                    for="onboarding-workspace-name"
                    class="block text-xs font-medium text-text-primary"
                  >
                    Workspace name
                  </label>
                  <input
                    id="onboarding-workspace-name"
                    v-model="workspaceName"
                    type="text"
                    placeholder="My Project"
                    class="mt-1.5 w-full rounded-md border border-border-subtle bg-surface-elevated px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-medium text-text-primary">
                      Project folder or config
                      <span class="font-normal text-text-muted">(optional)</span>
                    </span>
                    <button
                      v-if="linkedPath"
                      type="button"
                      class="text-[11px] font-medium text-text-muted hover:text-text-primary"
                      @click="linkedPath = ''"
                    >
                      Clear
                    </button>
                  </div>

                  <div class="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
                      @click="void pickProjectFolder()"
                    >
                      <FolderOpen class="h-3.5 w-3.5 text-accent" />
                      <span>Choose Folder…</span>
                    </button>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover"
                      @click="void pickYamlFile()"
                    >
                      <FileCode class="h-3.5 w-3.5 text-text-muted" />
                      <span>Choose YAML…</span>
                    </button>
                  </div>

                  <p
                    v-if="linkedPath"
                    class="mt-2 truncate rounded border border-border-subtle bg-surface-elevated px-2.5 py-1.5 font-mono text-[11px] text-text-primary"
                    :title="linkedPath"
                  >
                    {{ linkedPath }}
                  </p>
                  <p
                    v-else
                    class="mt-2 truncate font-mono text-[11px] text-text-muted"
                    :title="shell.workspace.path"
                  >
                    Current: {{ shell.workspace.path }}
                  </p>
                </div>

                <p v-if="workspaceError" role="alert" class="text-xs text-status-error">
                  {{ workspaceError }}
                </p>
              </div>

              <p class="text-[11px] text-text-muted">
                You can add or switch workspaces anytime from the workspace menu in the top bar.
              </p>
            </div>

            <!-- Step 2: Starter Modules -->
            <div v-else-if="step === 1" class="space-y-4">
              <div class="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 class="text-sm font-semibold text-text-primary">Choose your starter modules</h2>
                  <p class="mt-1 text-xs text-text-muted">
                    Pick the built-in modules you want enabled. Unselected modules stay disabled until
                    you turn them on in Settings.
                  </p>
                </div>
                <div class="flex items-center gap-2.5 text-[11px]">
                  <span class="text-text-muted">
                    {{ selectedCount }} of {{ builtInPlugins.length }} selected
                  </span>
                  <button
                    type="button"
                    class="font-medium text-accent hover:underline"
                    @click="selectAllPlugins"
                  >
                    Select all
                  </button>
                  <button
                    v-if="selectedCount > 0"
                    type="button"
                    class="font-medium text-text-muted hover:text-text-primary hover:underline"
                    @click="clearAllPlugins"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  v-for="record in builtInPlugins"
                  :key="record.manifest.id"
                  type="button"
                  :aria-pressed="selectedPluginIds.has(record.manifest.id)"
                  class="flex items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors"
                  :class="
                    selectedPluginIds.has(record.manifest.id)
                      ? 'border-accent bg-accent/8'
                      : 'border-border-subtle bg-surface-base hover:bg-surface-hover/70'
                  "
                  @click="togglePlugin(record.manifest.id)"
                >
                  <div class="flex min-w-0 items-start gap-3">
                    <div
                      class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border"
                      :class="
                        selectedPluginIds.has(record.manifest.id)
                          ? 'border-accent/40 bg-accent/15 text-accent'
                          : 'border-border-subtle bg-surface-elevated text-text-muted'
                      "
                    >
                      <component :is="resolvePluginIcon(record.manifest.icon)" class="h-4 w-4" />
                    </div>
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-text-primary">
                        {{ record.manifest.name }}
                      </div>
                      <div class="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-text-muted">
                        {{ record.manifest.description ?? "Built-in workspace module." }}
                      </div>
                    </div>
                  </div>

                  <span
                    class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                    :class="
                      selectedPluginIds.has(record.manifest.id)
                        ? 'border-accent bg-accent text-accent-fg'
                        : 'border-border-subtle bg-surface-elevated'
                    "
                  >
                    <Check
                      v-if="selectedPluginIds.has(record.manifest.id)"
                      class="h-3 w-3 stroke-[2.5]"
                    />
                  </span>
                </button>
              </div>
            </div>

            <!-- Step 3: Theme -->
            <div v-else class="space-y-4">
              <div>
                <h2 class="text-sm font-semibold text-text-primary">Pick a theme</h2>
                <p class="mt-1 text-xs text-text-muted">
                  Themes apply immediately across the shell, modules, and embedded terminals.
                </p>
              </div>

              <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  v-for="meta in APP_THEME_META"
                  :key="meta.id"
                  type="button"
                  :aria-pressed="shell.theme === meta.id"
                  class="flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors"
                  :class="
                    shell.theme === meta.id
                      ? 'border-accent bg-accent/8'
                      : 'border-border-subtle bg-surface-base hover:bg-surface-hover/70'
                  "
                  @click="selectTheme(meta.id)"
                >
                  <div class="flex items-center gap-3">
                    <div class="flex shrink-0 items-center gap-1">
                      <span
                        class="h-4 w-4 rounded-sm border border-border-subtle"
                        :style="{ backgroundColor: meta.swatches.base }"
                      />
                      <span
                        class="h-4 w-4 rounded-sm border border-border-subtle"
                        :style="{ backgroundColor: meta.swatches.elevated }"
                      />
                      <span
                        class="h-4 w-4 rounded-sm border border-border-subtle"
                        :style="{ backgroundColor: meta.swatches.accent }"
                      />
                      <span
                        class="h-4 w-4 rounded-sm border border-border-subtle"
                        :style="{ backgroundColor: meta.swatches.text }"
                      />
                    </div>
                    <div>
                      <div class="text-xs font-semibold text-text-primary">{{ meta.label }}</div>
                      <div class="text-[11px] text-text-muted">{{ meta.vibe }}</div>
                    </div>
                  </div>
                  <span
                    v-if="shell.theme === meta.id"
                    class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg"
                  >
                    <Check class="h-3 w-3 stroke-[2.5]" />
                  </span>
                </button>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <p
            v-if="applyError"
            role="alert"
            class="border-t border-status-error/30 bg-status-error/10 px-6 py-2 text-xs text-status-error"
          >
            {{ applyError }}
          </p>

          <footer class="flex items-center justify-between gap-3 border-t border-border-subtle px-6 py-3.5">
            <button
              type="button"
              :disabled="applying"
              class="rounded-md px-2.5 py-1.5 text-xs font-medium text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
              @click="void skip()"
            >
              {{ shell.onboardingIsFirstRun ? "Skip for now" : "Cancel" }}
            </button>

            <div class="flex items-center gap-2">
              <button
                v-if="step > 0"
                type="button"
                :disabled="applying"
                class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
                @click="step--"
              >
                <ArrowLeft class="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <button
                v-if="step < STEPS.length - 1"
                type="button"
                :disabled="applying"
                class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50"
                @click="step++"
              >
                <span>Next</span>
                <ArrowRight class="h-3.5 w-3.5" />
              </button>

              <button
                v-else
                type="button"
                :disabled="applying"
                class="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50"
                @click="void finish()"
              >
                <Loader2 v-if="applying" class="h-3.5 w-3.5 animate-spin" />
                <Sparkles v-else class="h-3.5 w-3.5" />
                <span>{{ shell.onboardingIsFirstRun ? "Get Started" : "Apply Changes" }}</span>
              </button>
            </div>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
