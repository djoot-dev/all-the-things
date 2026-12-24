<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  Archive,
  ArrowDown,
  CloudDownload,
  GitBranch,
  GitCommitHorizontal,
  Minus,
  Plus,
  RotateCw,
  Undo2,
  X,
} from "@lucide/vue";
import {
  clearDiff,
  gitCheckoutBranch,
  gitCommit,
  gitDiscardFile,
  gitFetch,
  gitPull,
  gitStageAll,
  gitStageFile,
  gitStashPop,
  gitStashPush,
  gitState,
  gitUnstageAll,
  gitUnstageFile,
  loadDiff,
  refreshGit,
} from "../git";

const commitMessage = ref("");
const confirmDiscardPath = ref<string | null>(null);

const stagedFiles = computed(() => gitState.status.files.filter((f) => f.staged));
const unstagedFiles = computed(() =>
  gitState.status.files.filter((f) => f.unstaged || f.untracked || f.conflicted),
);

async function handleCommit(): Promise<void> {
  const msg = commitMessage.value.trim();
  if (!msg || stagedFiles.value.length === 0) return;
  const ok = await gitCommit(msg);
  if (ok) commitMessage.value = "";
}

async function handleBranchChange(event: Event): Promise<void> {
  const target = event.target as HTMLSelectElement;
  const branch = target.value;
  if (!branch || branch === gitState.status.branch) return;
  await gitCheckoutBranch(branch);
}

async function handleDiscard(path: string, untracked: boolean): Promise<void> {
  if (confirmDiscardPath.value !== path) {
    confirmDiscardPath.value = path;
    return;
  }
  confirmDiscardPath.value = null;
  await gitDiscardFile(path, untracked);
}

function diffLineClass(line: string): string {
  if (line.startsWith("+") && !line.startsWith("+++")) return "text-status-ok";
  if (line.startsWith("-") && !line.startsWith("---")) return "text-status-error";
  if (line.startsWith("@@")) return "text-accent";
  return "text-term-fg";
}

onMounted(() => {
  void refreshGit();
});
</script>

<template>
  <div class="flex h-full flex-col gap-5 overflow-y-auto p-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5">
        <GitBranch class="h-5 w-5 text-accent" />
        <div>
          <h1 class="text-lg font-semibold leading-tight text-text-primary">Git</h1>
          <p v-if="gitState.isRepo" class="text-xs text-text-muted">
            <span class="font-mono">{{ gitState.status.branch || "—" }}</span>
            <template v-if="gitState.status.upstream">
              → <span class="font-mono">{{ gitState.status.upstream }}</span>
            </template>
            <template v-if="gitState.status.ahead > 0 || gitState.status.behind > 0">
              · ↑{{ gitState.status.ahead }} ↓{{ gitState.status.behind }}
            </template>
          </p>
        </div>
      </div>

      <div v-if="gitState.isRepo" class="flex flex-wrap items-center gap-2">
        <select
          v-if="gitState.branches.length > 0"
          :value="gitState.status.branch"
          :disabled="gitState.busy"
          aria-label="Switch branch"
          class="rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
          @change="handleBranchChange"
        >
          <option v-for="branch in gitState.branches" :key="branch" :value="branch">
            {{ branch }}
          </option>
        </select>

        <button
          type="button"
          :disabled="gitState.busy"
          class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
          @click="gitFetch()"
        >
          <CloudDownload class="h-3.5 w-3.5" />
          <span>Fetch</span>
        </button>

        <button
          type="button"
          :disabled="gitState.busy"
          class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
          @click="gitPull()"
        >
          <ArrowDown class="h-3.5 w-3.5" />
          <span>Pull</span>
        </button>

        <button
          type="button"
          :disabled="gitState.busy || gitState.status.files.length === 0"
          class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
          @click="gitStashPush()"
        >
          <Archive class="h-3.5 w-3.5" />
          <span>Stash</span>
        </button>

        <button
          type="button"
          :disabled="gitState.loading"
          class="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-elevated px-2.5 py-1.5 text-xs text-text-primary transition-colors hover:bg-surface-hover"
          @click="refreshGit()"
        >
          <RotateCw class="h-3.5 w-3.5" :class="gitState.loading ? 'animate-spin' : ''" />
          <span>Refresh</span>
        </button>
      </div>
    </div>

    <div
      v-if="gitState.error"
      class="rounded-lg border border-status-error/40 bg-surface-elevated px-4 py-3 font-mono text-xs text-status-error"
    >
      {{ gitState.error }}
    </div>

    <div
      v-if="!gitState.isRepo"
      class="rounded-lg border border-border-subtle bg-surface-elevated p-6 text-center text-xs text-text-muted"
    >
      This workspace is not initialized as a Git repository.
    </div>

    <template v-else>
      <form
        class="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated p-3"
        @submit.prevent="handleCommit()"
      >
        <input
          v-model="commitMessage"
          type="text"
          aria-label="Commit message"
          placeholder="Commit message (stages required)"
          class="flex-1 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="submit"
          :disabled="gitState.busy || stagedFiles.length === 0 || !commitMessage.trim()"
          class="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/25 disabled:opacity-40"
        >
          <GitCommitHorizontal class="h-3.5 w-3.5" />
          <span>Commit ({{ stagedFiles.length }})</span>
        </button>
      </form>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <!-- Staged -->
        <div class="flex flex-col overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated">
          <div class="flex items-center justify-between border-b border-border-subtle px-4 py-2">
            <span class="text-xs font-medium text-text-primary">
              Staged ({{ stagedFiles.length }})
            </span>
            <button
              v-if="stagedFiles.length > 0"
              type="button"
              class="text-[11px] text-text-muted hover:text-text-primary"
              @click="gitUnstageAll()"
            >
              Unstage all
            </button>
          </div>
          <div v-if="stagedFiles.length === 0" class="px-4 py-4 text-xs text-text-muted">
            No staged changes.
          </div>
          <ul v-else class="divide-y divide-border-subtle">
            <li
              v-for="file in stagedFiles"
              :key="`staged:${file.path}`"
              class="flex items-center justify-between gap-2 px-4 py-2 text-xs hover:bg-surface-hover/60"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-2 text-left"
                @click="loadDiff(file.path, true)"
              >
                <span class="w-4 shrink-0 font-mono text-[11px] text-status-ok">
                  {{ file.indexStatus }}
                </span>
                <span class="truncate font-mono text-text-primary">{{ file.path }}</span>
              </button>
              <button
                type="button"
                class="rounded p-1 text-text-muted hover:bg-surface-base hover:text-text-primary"
                title="Unstage"
                :aria-label="`Unstage ${file.path}`"
                @click="gitUnstageFile(file.path)"
              >
                <Minus class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </div>

        <!-- Unstaged / Untracked -->
        <div class="flex flex-col overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated">
          <div class="flex items-center justify-between border-b border-border-subtle px-4 py-2">
            <span class="text-xs font-medium text-text-primary">
              Changes ({{ unstagedFiles.length }})
            </span>
            <button
              v-if="unstagedFiles.length > 0"
              type="button"
              class="text-[11px] text-text-muted hover:text-text-primary"
              @click="gitStageAll()"
            >
              Stage all
            </button>
          </div>
          <div v-if="unstagedFiles.length === 0" class="px-4 py-4 text-xs text-text-muted">
            Working tree clean.
          </div>
          <ul v-else class="divide-y divide-border-subtle">
            <li
              v-for="file in unstagedFiles"
              :key="`unstaged:${file.path}`"
              class="flex items-center justify-between gap-2 px-4 py-2 text-xs hover:bg-surface-hover/60"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-2 text-left"
                @click="!file.untracked && loadDiff(file.path, false)"
              >
                <span
                  class="w-4 shrink-0 font-mono text-[11px]"
                  :class="
                    file.conflicted
                      ? 'text-status-error'
                      : file.untracked
                        ? 'text-accent'
                        : 'text-status-warn'
                  "
                >
                  {{ file.untracked ? "U" : file.worktreeStatus }}
                </span>
                <span class="truncate font-mono text-text-primary">{{ file.path }}</span>
              </button>
              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="rounded px-1.5 py-1 text-[11px] transition-colors"
                  :class="
                    confirmDiscardPath === file.path
                      ? 'bg-status-error/15 text-status-error'
                      : 'text-text-muted hover:bg-surface-base hover:text-status-error'
                  "
                  :title="confirmDiscardPath === file.path ? 'Click again to discard' : 'Discard changes'"
                  :aria-label="confirmDiscardPath === file.path ? `Confirm discard ${file.path}` : `Discard changes in ${file.path}`"
                  @click="handleDiscard(file.path, file.untracked)"
                  @blur="confirmDiscardPath = null"
                >
                  <template v-if="confirmDiscardPath === file.path">Confirm</template>
                  <Undo2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="rounded p-1 text-text-muted hover:bg-surface-base hover:text-text-primary"
                  title="Stage"
                  :aria-label="`Stage ${file.path}`"
                  @click="gitStageFile(file.path)"
                >
                  <Plus class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          </ul>
        </div>
      </div>

      <!-- Diff preview -->
      <div
        v-if="gitState.selectedDiff"
        class="overflow-hidden rounded-lg border border-border-subtle bg-term-bg"
      >
        <div class="flex items-center justify-between border-b border-border-subtle bg-surface-elevated px-4 py-2 text-xs">
          <span class="font-mono text-text-primary">
            {{ gitState.selectedDiff.path }}
            <span class="ml-1.5 text-text-muted">
              ({{ gitState.selectedDiff.staged ? "staged" : "unstaged" }})
            </span>
          </span>
          <button
            type="button"
            class="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text-primary"
            aria-label="Close diff preview"
            @click="clearDiff()"
          >
            <X class="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <pre
          class="max-h-72 overflow-auto p-4 font-mono text-[11px] leading-relaxed whitespace-pre"
        ><span
          v-for="(line, idx) in gitState.selectedDiff.content.split('\n')"
          :key="idx"
          class="block"
          :class="diffLineClass(line)"
        >{{ line }}</span></pre>
      </div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <!-- Recent commits -->
        <div class="overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated lg:col-span-2">
          <div class="border-b border-border-subtle px-4 py-2 text-xs font-medium text-text-primary">
            Recent Commits
          </div>
          <div v-if="gitState.commits.length === 0" class="px-4 py-4 text-xs text-text-muted">
            No commits yet.
          </div>
          <ul v-else class="divide-y divide-border-subtle">
            <li
              v-for="commit in gitState.commits"
              :key="commit.hash"
              class="flex items-center justify-between gap-3 px-4 py-2 text-xs"
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <span class="shrink-0 font-mono text-[11px] text-accent">
                  {{ commit.shortHash }}
                </span>
                <span class="truncate text-text-primary">{{ commit.subject }}</span>
              </div>
              <div class="flex shrink-0 items-center gap-2 text-[11px] text-text-muted">
                <span class="hidden sm:inline">{{ commit.author }}</span>
                <span>{{ commit.relativeDate }}</span>
              </div>
            </li>
          </ul>
        </div>

        <!-- Stashes -->
        <div class="overflow-hidden rounded-lg border border-border-subtle bg-surface-elevated">
          <div class="border-b border-border-subtle px-4 py-2 text-xs font-medium text-text-primary">
            Stashes ({{ gitState.stashes.length }})
          </div>
          <div v-if="gitState.stashes.length === 0" class="px-4 py-4 text-xs text-text-muted">
            No stashes.
          </div>
          <ul v-else class="divide-y divide-border-subtle">
            <li
              v-for="stash in gitState.stashes"
              :key="stash.ref"
              class="flex items-center justify-between gap-2 px-4 py-2 text-xs"
            >
              <div class="min-w-0">
                <div class="font-mono text-[11px] text-accent">{{ stash.ref }}</div>
                <div class="truncate text-text-muted">{{ stash.message }}</div>
              </div>
              <button
                type="button"
                class="shrink-0 rounded border border-border-subtle bg-surface-base px-2 py-1 text-[11px] text-text-primary hover:bg-surface-hover"
                @click="gitStashPop(stash.ref)"
              >
                Pop
              </button>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>
