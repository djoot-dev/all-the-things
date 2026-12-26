<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Check,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "@lucide/vue";
import type { Capability } from "@djoot-dev/all-the-things-sdk";
import { ConfirmButton } from "@all-the-things/ui";
import { RUNTIME_KEY } from "../core/runtime";
import { loadExternalPlugin, type DiscoveredPlugin } from "../core/external-plugins";
import {
  isNewerVersion,
  type CatalogPluginEntry,
} from "../core/plugin-catalog";
import {
  getPrivilegedCapabilities,
  isExternalPluginTrusted,
  trustExternalPlugin,
} from "../core/plugin-trust";
import { isTauriRuntime } from "../core/updater";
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

const mode = ref<"browse" | "install" | "create">("browse");
const name = ref("");
const id = ref("");
const idTouched = ref(false);
const description = ref("");
const sourceUrl = ref("");
const scope = ref<"workspace" | "user">("user");
const capabilities = ref<Capability[]>(["ui"]);
const includeSidecar = ref(false);
const submitting = ref(false);
const activeCatalogActionId = ref<string | null>(null);
const error = ref<string | null>(null);

const catalogQuery = ref("");
const selectedTag = ref<string | null>(null);
const registriesOpen = ref(false);
const newRegistryName = ref("");
const newRegistryUrl = ref("");

watch(
  () => shell.addPluginModalOpen,
  (open) => {
    if (open && mode.value === "browse") {
      void shell.refreshPluginCatalog();
    }
  },
);

watch(mode, (next) => {
  error.value = null;
  if (next === "browse" && shell.addPluginModalOpen) {
    void shell.refreshPluginCatalog();
  }
});

const effectiveRegistries = computed(() => shell.effectivePluginRegistries());

const availableTags = computed(() => {
  const tags = new Set<string>();
  for (const plugin of shell.catalogPlugins) {
    for (const tag of plugin.tags) {
      if (tag.trim()) tags.add(tag.trim().toLowerCase());
    }
  }
  return Array.from(tags).sort();
});

const filteredCatalogPlugins = computed(() => {
  const q = catalogQuery.value.trim().toLowerCase();
  const tag = selectedTag.value;
  return shell.catalogPlugins.filter((plugin) => {
    if (tag && !plugin.tags.some((t) => t.toLowerCase() === tag)) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      plugin.id,
      plugin.name,
      plugin.description,
      plugin.author,
      plugin.registryName,
      ...plugin.tags,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
});

function getCatalogInstallState(entry: CatalogPluginEntry): "not-installed" | "update" | "installed" {
  const existing = runtime.registry.records.get(entry.id);
  if (!existing) return "not-installed";
  if (existing.external?.managed && isNewerVersion(entry.version, existing.manifest.version)) {
    return "update";
  }
  return "installed";
}

function addRegistry() {
  const url = newRegistryUrl.value.trim();
  if (!url) return;
  const added = shell.addUserPluginRegistry(url, newRegistryName.value.trim() || undefined);
  if (!added) {
    error.value = "That registry URL is already configured.";
    return;
  }
  error.value = null;
  newRegistryName.value = "";
  newRegistryUrl.value = "";
  void shell.refreshPluginCatalog(true);
}

function removeRegistry(url: string) {
  shell.removeUserPluginRegistry(url);
  void shell.refreshPluginCatalog(true);
}

async function openHomepage(url: string) {
  try {
    if (isTauriRuntime()) {
      await openUrl(url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  } catch (err) {
    shell.pushToast("shell", {
      level: "error",
      title: "Could not open homepage",
      body: err instanceof Error ? err.message : String(err),
    });
  }
}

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
  mode.value = "browse";
  name.value = "";
  id.value = "";
  idTouched.value = false;
  description.value = "";
  sourceUrl.value = "";
  scope.value = "user";
  capabilities.value = ["ui"];
  includeSidecar.value = false;
  catalogQuery.value = "";
  selectedTag.value = null;
  registriesOpen.value = false;
  newRegistryName.value = "";
  newRegistryUrl.value = "";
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

async function installFromSource(
  rawSource?: string,
  options?: { overwrite?: boolean; closeOnSuccess?: boolean; catalogId?: string; targetScope?: "user" | "workspace" },
) {
  if (submitting.value) return;
  error.value = null;
  const src = (rawSource ?? sourceUrl.value).trim();
  if (!src) {
    error.value = "Please enter a github:owner/repo[@ref] or git URL.";
    return;
  }
  if (!isTauriRuntime()) {
    error.value = "Installing plugins requires the Tauri desktop runtime.";
    return;
  }

  submitting.value = true;
  if (options?.catalogId) activeCatalogActionId.value = options.catalogId;
  try {
    const installed = await invoke<DiscoveredPlugin>("plugins_install_from_source", {
      req: {
        source: src,
        scope: options?.targetScope ?? scope.value,
        workspacePath: shell.workspace.path,
        overwrite: options?.overwrite ?? false,
      },
    });
    shell.missingPluginSources = shell.missingPluginSources.filter((s) => s.id !== installed.id);

    const alreadyRegistered = runtime.registry.has(installed.id);
    if (!isExternalPluginTrusted(installed)) {
      const placeholder = { manifest: installed.manifest, activate() {} };
      if (alreadyRegistered) {
        await runtime.registry.replace(placeholder, { external: installed, disabled: true });
      } else {
        await runtime.registry.register(placeholder, { disabled: true, external: installed });
      }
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
      if (alreadyRegistered) {
        await runtime.registry.replace(plugin, { external: installed });
      } else {
        await runtime.registry.register(plugin, { external: installed });
      }
      shell.pushToast("shell", {
        level: "info",
        title: alreadyRegistered
          ? `Updated plugin "${installed.manifest.name}"`
          : `Installed plugin "${installed.manifest.name}"`,
        body: `v${installed.manifest.version} · ${installed.dirPath}`,
      });
    }
    if (options?.closeOnSuccess !== false) {
      close();
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    submitting.value = false;
    activeCatalogActionId.value = null;
  }
}

async function installOrUpdateFromCatalog(entry: CatalogPluginEntry) {
  const state = getCatalogInstallState(entry);
  if (state === "installed") return;
  const existing = runtime.registry.records.get(entry.id);
  await installFromSource(entry.source, {
    overwrite: state === "update",
    closeOnSuccess: false,
    catalogId: entry.id,
    targetScope: state === "update" ? existing?.external?.scope : scope.value,
  });
}

async function submit() {
  if (submitting.value) return;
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
    if (shell.pendingTrustPlugins.length > 0 || shell.commandPaletteOpen) return;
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
        aria-label="Add Plugin"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        @click.self="close"
      >
        <form
          class="att-modal-panel flex max-h-[88vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl"
          @submit.prevent="mode !== 'browse' && void submit()"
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

        <div
          role="tablist"
          aria-label="Add plugin mode"
          class="grid grid-cols-3 gap-1 rounded-lg border border-border-subtle bg-surface-base p-1 text-xs"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'browse'"
            class="inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors"
            :class="
              mode === 'browse'
                ? 'bg-surface-elevated text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            "
            @click="mode = 'browse'"
          >
            <Globe class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Browse Directory</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'install'"
            class="inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors"
            :class="
              mode === 'install'
                ? 'bg-surface-elevated text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            "
            @click="mode = 'install'"
          >
            <Download class="h-3.5 w-3.5" aria-hidden="true" />
            <span>GitHub / URL</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'create'"
            class="inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors"
            :class="
              mode === 'create'
                ? 'bg-surface-elevated text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            "
            @click="mode = 'create'"
          >
            <Plus class="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Local</span>
          </button>
        </div>

        <template v-if="mode === 'browse'">
          <div class="flex flex-wrap items-center gap-2">
            <div class="relative min-w-[200px] flex-1">
              <Search
                class="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                aria-hidden="true"
              />
              <input
                v-model="catalogQuery"
                type="search"
                aria-label="Search plugins, tags, authors"
                placeholder="Search plugins, tags, authors..."
                class="w-full rounded-md border border-border-subtle bg-surface-base py-1.5 pl-8 pr-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Install target scope"
              title="Choose whether catalog installs go into Personal or Workspace plugins"
              class="inline-flex rounded-md border border-border-subtle bg-surface-base p-0.5 text-[11px]"
            >
              <button
                type="button"
                :aria-pressed="scope === 'user'"
                title="Install into personal user plugins folder"
                class="rounded px-2 py-1 font-medium transition-colors"
                :class="
                  scope === 'user'
                    ? 'bg-surface-elevated text-text-primary shadow-xs'
                    : 'text-text-muted hover:text-text-primary'
                "
                @click="scope = 'user'"
              >
                Personal
              </button>
              <button
                type="button"
                :aria-pressed="scope === 'workspace'"
                title="Install into current workspace .all-the-things/plugins folder"
                class="rounded px-2 py-1 font-medium transition-colors"
                :class="
                  scope === 'workspace'
                    ? 'bg-surface-elevated text-text-primary shadow-xs'
                    : 'text-text-muted hover:text-text-primary'
                "
                @click="scope = 'workspace'"
              >
                Workspace
              </button>
            </div>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-base px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary"
              :class="registriesOpen ? 'border-accent/60 text-text-primary' : ''"
              @click="registriesOpen = !registriesOpen"
            >
              <span>Registries</span>
              <span class="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px]">
                {{ effectiveRegistries.length }}
              </span>
            </button>

            <button
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-md border border-border-subtle bg-surface-base text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary disabled:opacity-40"
              :disabled="shell.catalogLoading"
              title="Refresh plugin catalog"
              aria-label="Refresh plugin catalog"
              @click="void shell.refreshPluginCatalog(true)"
            >
              <RefreshCw
                class="h-3.5 w-3.5"
                :class="shell.catalogLoading ? 'animate-spin' : ''"
                aria-hidden="true"
              />
            </button>
          </div>

          <div
            v-if="registriesOpen"
            class="flex flex-col gap-2.5 rounded-lg border border-border-subtle bg-surface-base p-3 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-text-primary">Configured Plugin Registries</span>
              <span class="text-[11px] text-text-muted">
                Also configurable via <code class="font-mono">pluginRegistries</code> in YAML
              </span>
            </div>

            <div class="space-y-1.5">
              <div
                v-for="reg in effectiveRegistries"
                :key="reg.url"
                class="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="font-medium text-text-primary">{{ reg.name || "Custom Registry" }}</span>
                    <span class="rounded bg-surface-base px-1.5 py-0.5 text-[10px] capitalize text-text-muted">
                      {{ reg.origin }}
                    </span>
                  </div>
                  <div class="truncate font-mono text-[11px] text-text-muted" :title="reg.url">{{ reg.url }}</div>
                </div>
                <ConfirmButton
                  v-if="reg.origin === 'user'"
                  size="xs"
                  confirm-label="Remove?"
                  title="Remove registry"
                  :aria-label="`Remove registry ${reg.name || reg.url}`"
                  @confirm="removeRegistry(reg.url)"
                >
                  <template #icon>
                    <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                  </template>
                </ConfirmButton>
              </div>
            </div>

            <div class="flex flex-col gap-1.5 pt-1 sm:flex-row">
              <input
                v-model="newRegistryName"
                type="text"
                aria-label="Registry name (optional)"
                placeholder="Name (optional)"
                class="w-full rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none sm:w-36"
                @keydown.enter.prevent="addRegistry"
              />
              <input
                v-model="newRegistryUrl"
                type="text"
                aria-label="Registry URL or local path"
                placeholder="https://.../plugins.json or local path"
                class="min-w-0 flex-1 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
                @keydown.enter.prevent="addRegistry"
              />
              <button
                type="button"
                class="shrink-0 rounded-md border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-surface-hover disabled:opacity-40"
                :disabled="!newRegistryUrl.trim()"
                @click="addRegistry"
              >
                Add
              </button>
            </div>
          </div>

          <div v-if="availableTags.length > 0" class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              :aria-pressed="selectedTag === null"
              class="rounded-full border px-2.5 py-0.5 text-[11px] transition-colors"
              :class="
                selectedTag === null
                  ? 'border-accent bg-accent/15 font-medium text-accent'
                  : 'border-border-subtle bg-surface-base text-text-muted hover:bg-surface-hover'
              "
              @click="selectedTag = null"
            >
              All
            </button>
            <button
              v-for="tag in availableTags"
              :key="tag"
              type="button"
              :aria-pressed="selectedTag === tag"
              class="rounded-full border px-2.5 py-0.5 text-[11px] transition-colors"
              :class="
                selectedTag === tag
                  ? 'border-accent bg-accent/15 font-medium text-accent'
                  : 'border-border-subtle bg-surface-base text-text-muted hover:bg-surface-hover'
              "
              @click="selectedTag = selectedTag === tag ? null : tag"
            >
              {{ tag }}
            </button>
          </div>

          <div
            v-if="shell.catalogErrors.length > 0 && shell.catalogPlugins.length > 0"
            class="rounded-md border border-status-warn/40 bg-status-warn/10 px-3 py-2 text-[11px] text-status-warn"
          >
            Some registries could not be reached:
            {{ shell.catalogErrors.map((e) => `${e.registryName} (${e.message})`).join(", ") }}
          </div>

          <div class="max-h-[46vh] space-y-2 overflow-y-auto pr-0.5">
            <div
              v-if="shell.catalogLoading && shell.catalogPlugins.length === 0"
              class="flex flex-col items-center justify-center gap-2 py-12 text-xs text-text-muted"
            >
              <Loader2 class="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
              <span>Loading plugin directory...</span>
            </div>

            <div
              v-else-if="filteredCatalogPlugins.length === 0"
              class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border-subtle bg-surface-base px-6 py-10 text-center text-xs"
            >
              <Globe class="h-6 w-6 text-text-muted/60" aria-hidden="true" />
              <div class="font-medium text-text-primary">
                {{
                  shell.catalogPlugins.length === 0
                    ? "No directory plugins available yet"
                    : "No plugins match your filter"
                }}
              </div>
              <p class="max-w-md text-[11px] text-text-muted">
                <template v-if="shell.catalogPlugins.length === 0">
                  {{
                    shell.catalogErrors.length > 0
                      ? `Could not reach ${shell.catalogErrors[0].registryName}: ${shell.catalogErrors[0].message}.`
                      : "The configured registries returned no entries."
                  }}
                  You can add a private registry JSON feed, install directly from GitHub/URL, or scaffold a local plugin.
                </template>
                <template v-else>
                  Try clearing your search query or selected tag.
                </template>
              </p>
              <div v-if="shell.catalogPlugins.length === 0" class="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1 text-[11px] font-medium text-text-primary hover:bg-surface-hover"
                  @click="registriesOpen = true"
                >
                  Add Registry
                </button>
                <button
                  type="button"
                  class="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1 text-[11px] font-medium text-text-primary hover:bg-surface-hover"
                  @click="mode = 'install'"
                >
                  Install from URL
                </button>
              </div>
            </div>

            <div
              v-for="entry in filteredCatalogPlugins"
              :key="entry.id"
              class="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-surface-base p-3.5"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-xs font-semibold text-text-primary">{{ entry.name }}</span>
                  <span class="font-mono text-[10px] text-text-muted">v{{ entry.version }}</span>
                  <span
                    v-if="entry.official"
                    class="inline-flex items-center gap-0.5 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-medium text-accent"
                  >
                    <Sparkles class="h-2.5 w-2.5" aria-hidden="true" />
                    Official
                  </span>
                  <span
                    v-else
                    class="rounded border border-border-subtle bg-surface-elevated px-1.5 py-0.5 text-[10px] text-text-muted"
                  >
                    {{ entry.registryName }}
                  </span>
                  <button
                    v-if="entry.homepage"
                    type="button"
                    class="inline-flex h-6 w-6 items-center justify-center rounded text-text-muted hover:bg-surface-hover hover:text-text-primary"
                    title="Open homepage"
                    :aria-label="`Open homepage for ${entry.name}`"
                    @click="void openHomepage(entry.homepage)"
                  >
                    <ExternalLink class="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>

                <p v-if="entry.description" class="mt-1 text-[11px] text-text-muted">
                  {{ entry.description }}
                </p>

                <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span v-if="entry.author" class="text-text-muted">by {{ entry.author }}</span>
                  <span
                    v-for="cap in entry.capabilities"
                    :key="cap"
                    class="rounded px-1.5 py-0.5 font-mono"
                    :class="
                      getPrivilegedCapabilities([cap]).length > 0
                        ? 'bg-status-warn/15 text-status-warn'
                        : 'bg-surface-elevated text-text-muted'
                    "
                  >
                    {{ cap }}
                  </span>
                </div>
              </div>

              <div class="shrink-0">
                <span
                  v-if="getCatalogInstallState(entry) === 'installed'"
                  class="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-[11px] font-medium text-status-ok"
                >
                  <Check class="h-3 w-3" aria-hidden="true" />
                  Installed
                </span>
                <button
                  v-else-if="getCatalogInstallState(entry) === 'update'"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md bg-accent px-2.5 py-1.5 text-[11px] font-medium text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50"
                  :disabled="submitting"
                  @click="void installOrUpdateFromCatalog(entry)"
                >
                  <Loader2
                    v-if="activeCatalogActionId === entry.id"
                    class="h-3 w-3 animate-spin"
                    aria-hidden="true"
                  />
                  <Download v-else class="h-3 w-3" aria-hidden="true" />
                  <span>Update</span>
                </button>
                <button
                  v-else
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-[11px] font-medium text-text-primary transition-colors hover:border-accent/50 hover:bg-surface-hover disabled:opacity-50"
                  :disabled="submitting"
                  @click="void installOrUpdateFromCatalog(entry)"
                >
                  <Loader2
                    v-if="activeCatalogActionId === entry.id"
                    class="h-3 w-3 animate-spin"
                    aria-hidden="true"
                  />
                  <Download v-else class="h-3 w-3" aria-hidden="true" />
                  <span>Install</span>
                </button>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="mode === 'install'">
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

        <div v-if="mode !== 'browse'" class="flex flex-col gap-1.5 text-xs">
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

        <div v-if="mode !== 'browse'" class="flex items-center justify-end gap-2 pt-1">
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
        <div v-else class="flex items-center justify-end pt-1">
          <button
            type="button"
            class="rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-muted hover:bg-surface-hover hover:text-text-primary"
            @click="close"
          >
            Done
          </button>
        </div>
      </form>
    </div>
    </Transition>
  </Teleport>
</template>
