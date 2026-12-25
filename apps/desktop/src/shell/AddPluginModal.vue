<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { X, Puzzle, Download } from "@lucide/vue";
import type { Capability } from "@djoot-dev/all-the-things-sdk";
import { RUNTIME_KEY } from "../core/runtime";
import { loadExternalPlugin, type DiscoveredPlugin } from "../core/external-plugins";
import { isExternalPluginTrusted, trustExternalPlugin } from "../core/plugin-trust";
import { useShellStore } from "../stores/shell";

const ALL_CAPABILITIES: Capability[] = [
  "ui",
  "process",
  "pty",
  "sidecar",
  "fs",
  "net",
  "events",
  "storage",
  "secrets",
  "plugins",
];

const runtime = inject(RUNTIME_KEY)!;
const shell = useShellStore();

const mode = ref<"create" | "install">("create");
const name = ref("");
const id = ref("");
const idTouched = ref(false);
const description = ref("");
const sourceUrl = ref("");
const scope = ref<"workspace" | "user">("user");
const capabilities = ref<Capability[]>(["ui"]);
const includeSidecar = ref(false);
const submitting = ref(false);
const error = ref<string | null>(null);

watch(name, (next) => {
  if (idTouched.value) return;
  id.value = next
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
});

watch(includeSidecar, (enabled) => {
  if (enabled && !capabilities.value.includes("sidecar")) {
    capabilities.value = [...capabilities.value, "sidecar"];
  }
});

const targetPreview = computed(() => {
  const folder = id.value || "<plugin-id>";
  if (scope.value === "user") {
    const base = shell.pluginsDir || "<app-data>/plugins";
    const sep = base.includes("\\") ? "\\" : "/";
    return `${base.replace(/[\\/]+$/, "")}${sep}${folder}`;
  }
  const sep = shell.workspace.path.includes("\\") ? "\\" : "/";
  return `${shell.workspace.path.replace(/[\\/]+$/, "")}${sep}.all-the-things${sep}plugins${sep}${folder}`;
});

const idConflict = computed(() => {
  const trimmed = id.value.trim();
  return Boolean(trimmed && runtime.registry.has(trimmed));
});

const canSubmit = computed(() => {
  if (submitting.value) return false;
  if (mode.value === "install") {
    return Boolean(sourceUrl.value.trim());
  }
  return Boolean(name.value.trim() && id.value.trim() && !idConflict.value);
});

function close() {
  shell.addPluginModalOpen = false;
  mode.value = "create";
  name.value = "";
  id.value = "";
  idTouched.value = false;
  description.value = "";
  sourceUrl.value = "";
  scope.value = "user";
  capabilities.value = ["ui"];
  includeSidecar.value = false;
  error.value = null;
}

function toggleCapability(cap: Capability) {
  if (cap === "ui") return;
  if (capabilities.value.includes(cap)) {
    capabilities.value = capabilities.value.filter((c) => c !== cap);
  } else {
    capabilities.value = [...capabilities.value, cap];
  }
}

async function installFromSource(rawSource?: string) {
  error.value = null;
  const src = (rawSource ?? sourceUrl.value).trim();
  if (!src) {
    error.value = "Please enter a github:owner/repo[@ref] or git URL.";
    return;
  }
  if (!("__TAURI_INTERNALS__" in window)) {
    error.value = "Installing plugins requires the Tauri desktop runtime.";
    return;
  }

  submitting.value = true;
  try {
    const installed = await invoke<DiscoveredPlugin>("plugins_install_from_source", {
      req: {
        source: src,
        scope: scope.value,
        workspacePath: shell.workspace.path,
        overwrite: false,
      },
    });
    shell.missingPluginSources = shell.missingPluginSources.filter((s) => s.id !== installed.id);

    if (!isExternalPluginTrusted(installed)) {
      await runtime.registry.register(
        { manifest: installed.manifest, activate() {} },
        { disabled: true, external: installed },
      );
      shell.pendingTrustPlugins.push({
        discovered: installed,
        onApprove: async () => {
          trustExternalPlugin(installed);
          const loaded = await loadExternalPlugin(installed);
          await runtime.registry.replace(loaded, { external: installed, disabled: false });
        },
        onDecline: () => {
          shell.pushToast("shell", {
            level: "info",
            title: `Installed "${installed.manifest.name}" (disabled)`,
            body: installed.dirPath,
          });
        },
      });
    } else {
      const plugin = await loadExternalPlugin(installed);
      await runtime.registry.register(plugin, { external: installed });
      shell.pushToast("shell", {
        level: "info",
        title: `Installed plugin "${installed.manifest.name}"`,
        body: installed.dirPath,
      });
    }
    close();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    submitting.value = false;
  }
}

async function submit() {
  if (mode.value === "install") {
    await installFromSource();
    return;
  }
  error.value = null;
  if (!name.value.trim() || !id.value.trim()) {
    error.value = "Please enter a plugin name and ID.";
    return;
  }
  if (idConflict.value) {
    error.value = `A plugin with ID "${id.value.trim()}" already exists.`;
    return;
  }
  if (!("__TAURI_INTERNALS__" in window)) {
    error.value = "Creating plugins requires the Tauri desktop runtime.";
    return;
  }

  submitting.value = true;
  try {
    const created = await invoke<DiscoveredPlugin>("plugins_create", {
      req: {
        workspacePath: shell.workspace.path,
        scope: scope.value,
        id: id.value.trim(),
        name: name.value.trim(),
        description: description.value.trim(),
        capabilities: capabilities.value,
        includeSidecar: includeSidecar.value,
      },
    });
    trustExternalPlugin(created);
    const plugin = await loadExternalPlugin(created);
    await runtime.registry.register(plugin, { external: created });
    shell.pushToast("shell", {
      level: "info",
      title: `Created plugin "${created.manifest.name}"`,
      body: created.dirPath,
    });
    close();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    submitting.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape" && shell.addPluginModalOpen) {
    close();
  }
}

onMounted(() => window.addEventListener("keydown", onKeyDown));
onUnmounted(() => window.removeEventListener("keydown", onKeyDown));
</script>

<template>
  <Teleport to="body">
    <Transition name="att-modal">
      <div
        v-if="shell.addPluginModalOpen"
        role="dialog"
        aria-modal="true"
        aria-label="New Plugin"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        @click.self="close"
      >
        <form
          class="att-modal-panel flex w-full max-w-lg flex-col gap-4 rounded-xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl"
          @submit.prevent="void submit()"
        >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 font-semibold text-text-primary">
            <Puzzle class="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Add Plugin</span>
          </div>
          <button
            type="button"
            class="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text-primary"
            aria-label="Close add plugin modal"
            @click="close"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="grid grid-cols-2 gap-1 rounded-lg border border-border-subtle bg-surface-base p-1 text-xs">
          <button
            type="button"
            class="rounded-md px-3 py-1.5 font-medium transition-colors"
            :class="
              mode === 'create'
                ? 'bg-surface-elevated text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            "
            @click="mode = 'create'; error = null"
          >
            Create New
          </button>
          <button
            type="button"
            class="inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors"
            :class="
              mode === 'install'
                ? 'bg-surface-elevated text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            "
            @click="mode = 'install'; error = null"
          >
            <Download class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Install from GitHub / URL</span>
          </button>
        </div>

        <template v-if="mode === 'install'">
          <label class="flex flex-col gap-1 text-xs">
            <span class="text-text-muted">Repository or Git URL</span>
            <input
              v-model="sourceUrl"
              autofocus
              type="text"
              placeholder="github:owner/att-plugin-example@v1.0.0"
              class="rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
            />
            <span class="text-[11px] text-text-muted">
              Accepts <code class="font-mono">github:owner/repo[@ref]</code> or any HTTPS/SSH git URL with a top-level <code class="font-mono">manifest.json</code>.
            </span>
          </label>

          <div
            v-if="shell.missingPluginSources.length > 0"
            class="flex flex-col gap-1.5 rounded-lg border border-border-subtle bg-surface-base p-3 text-xs"
          >
            <span class="font-medium text-text-muted">Declared in all-the-things.yaml</span>
            <div
              v-for="spec in shell.missingPluginSources"
              :key="spec.id"
              class="flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="truncate font-medium text-text-primary">{{ spec.id }}</div>
                <div class="truncate font-mono text-[11px] text-text-muted">{{ spec.source }}</div>
              </div>
              <button
                type="button"
                class="shrink-0 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1 text-[11px] text-text-primary hover:bg-surface-hover"
                :disabled="submitting"
                @click="void installFromSource(spec.source)"
              >
                Install
              </button>
            </div>
          </div>
        </template>

        <template v-else>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1 text-xs">
            <span class="text-text-muted">Name</span>
            <input
              v-model="name"
              autofocus
              type="text"
              placeholder="Team Links"
              class="rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-sm text-text-primary focus:border-accent focus:outline-none"
            />
          </label>

          <label class="flex flex-col gap-1 text-xs">
            <span class="text-text-muted">ID (kebab-case)</span>
            <input
              v-model="id"
              type="text"
              placeholder="team-links"
              class="rounded-md border bg-surface-base px-2.5 py-1.5 font-mono text-sm text-text-primary focus:outline-none"
              :class="
                idConflict
                  ? 'border-status-error focus:border-status-error'
                  : 'border-border-subtle focus:border-accent'
              "
              @input="idTouched = true"
            />
            <span v-if="idConflict" class="text-[11px] text-status-error">
              Plugin "{{ id.trim() }}" already exists.
            </span>
          </label>
        </div>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-text-muted">Description (optional)</span>
          <input
            v-model="description"
            type="text"
            placeholder="Quick shortcuts and helpers for our repo"
            class="rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-sm text-text-primary focus:border-accent focus:outline-none"
          />
        </label>
        </template>

        <div class="flex flex-col gap-1.5 text-xs">
          <span class="text-text-muted">Location</span>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              :aria-pressed="scope === 'user'"
              class="rounded-md border px-3 py-2 text-left transition-colors"
              :class="
                scope === 'user'
                  ? 'border-accent bg-accent/10 text-text-primary'
                  : 'border-border-subtle bg-surface-base text-text-muted hover:bg-surface-hover'
              "
              @click="scope = 'user'"
            >
              <div class="font-medium">Personal</div>
              <div class="text-[11px] opacity-80">All workspaces</div>
            </button>
            <button
              type="button"
              :aria-pressed="scope === 'workspace'"
              class="rounded-md border px-3 py-2 text-left transition-colors"
              :class="
                scope === 'workspace'
                  ? 'border-accent bg-accent/10 text-text-primary'
                  : 'border-border-subtle bg-surface-base text-text-muted hover:bg-surface-hover'
              "
              @click="scope = 'workspace'"
            >
              <div class="font-medium">Current workspace folder</div>
              <div class="truncate text-[11px] opacity-80">{{ shell.workspace.name }}</div>
            </button>
          </div>
          <code class="truncate font-mono text-[11px] text-text-muted">{{ targetPreview }}</code>
        </div>

        <template v-if="mode === 'create'">
        <div class="flex flex-col gap-1.5 text-xs">
          <span class="text-text-muted">Capabilities</span>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="cap in ALL_CAPABILITIES"
              :key="cap"
              type="button"
              :aria-pressed="capabilities.includes(cap)"
              class="rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors"
              :class="
                capabilities.includes(cap)
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-border-subtle bg-surface-base text-text-muted hover:bg-surface-hover'
              "
              :disabled="cap === 'ui'"
              @click="toggleCapability(cap)"
            >
              {{ cap }}
            </button>
          </div>
        </div>

        <label class="flex cursor-pointer items-center gap-2 text-xs text-text-primary">
          <input v-model="includeSidecar" type="checkbox" class="accent-accent" />
          <span>Include starter JSON-RPC stdio sidecar (<code class="font-mono">sidecar.mjs</code>)</span>
        </label>
        </template>

        <p v-if="error" role="alert" class="rounded-md border border-status-error/40 bg-status-error/10 px-3 py-2 text-xs text-status-error">
          {{ error }}
        </p>

        <div class="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            class="rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-muted hover:bg-surface-hover hover:text-text-primary"
            @click="close"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            :disabled="!canSubmit"
          >
            {{
              submitting
                ? mode === "install"
                  ? "Installing..."
                  : "Creating..."
                : mode === "install"
                  ? "Install Plugin"
                  : "Create Plugin"
            }}
          </button>
        </div>
      </form>
    </div>
    </Transition>
  </Teleport>
</template>
