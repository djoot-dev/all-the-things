<script setup lang="ts">
import { computed, ref } from "vue";
import { ShieldAlert, ShieldCheck, X } from "@lucide/vue";
import { PRIVILEGED_CAPABILITIES } from "../core/plugin-trust";
import { useShellStore } from "../stores/shell";

const shell = useShellStore();
const busy = ref(false);

const current = computed(() => shell.pendingTrustPlugins[0] ?? null);

async function approve() {
  const item = current.value;
  if (!item || busy.value) return;
  busy.value = true;
  try {
    await item.onApprove();
  } finally {
    shell.pendingTrustPlugins = shell.pendingTrustPlugins.slice(1);
    busy.value = false;
  }
}

function decline() {
  const item = current.value;
  if (!item || busy.value) return;
  item.onDecline();
  shell.pendingTrustPlugins = shell.pendingTrustPlugins.slice(1);
}
</script>

<template>
  <Teleport to="body">
    <Transition name="att-modal">
      <div
        v-if="current"
        role="dialog"
        aria-modal="true"
        aria-label="Trust External Plugin"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      >
        <div class="att-modal-panel flex w-full max-w-md flex-col gap-4 rounded-xl border border-border-subtle bg-surface-elevated p-5 shadow-2xl">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <ShieldAlert class="h-5 w-5 shrink-0 text-status-warn" aria-hidden="true" />
            <div>
              <h2 class="text-sm font-semibold text-text-primary">
                Trust "{{ current.discovered.manifest.name }}"?
              </h2>
              <p class="text-[11px] text-text-muted">
                {{ current.discovered.scope === "workspace" ? "Workspace plugin" : "User plugin" }}
                · v{{ current.discovered.manifest.version }}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text-primary"
            aria-label="Keep plugin disabled"
            @click="decline"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p class="text-xs leading-relaxed text-text-muted">
          This external plugin requests elevated capabilities. Only approve plugins from repositories
          and authors you trust.
        </p>

        <div class="rounded-lg border border-border-subtle bg-surface-base p-3">
          <div class="text-[11px] font-medium text-text-muted">Requested capabilities</div>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <span
              v-for="cap in current.discovered.manifest.capabilities"
              :key="cap"
              class="rounded-full border px-2.5 py-0.5 font-mono text-[11px]"
              :class="
                PRIVILEGED_CAPABILITIES.has(cap)
                  ? 'border-status-warn/40 bg-status-warn/10 text-status-warn'
                  : 'border-border-subtle bg-surface-elevated text-text-muted'
              "
            >
              {{ cap }}
            </span>
          </div>
          <div class="mt-2.5 truncate font-mono text-[10px] text-text-muted">
            {{ current.discovered.dirPath }}
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            class="rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-muted hover:bg-surface-hover hover:text-text-primary"
            :disabled="busy"
            @click="decline"
          >
            Keep Disabled
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
            :disabled="busy"
            @click="void approve()"
          >
            <ShieldCheck class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ busy ? "Activating..." : "Trust & Activate" }}</span>
          </button>
        </div>
      </div>
    </div>
    </Transition>
  </Teleport>
</template>
