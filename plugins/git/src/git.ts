import { reactive } from "vue";
import type { HostAPI } from "@djoot-dev/all-the-things-sdk";
import {
  parseGitBranches,
  parseGitLog,
  parseGitStashes,
  parseGitStatusV2,
  type GitCommit,
  type GitStash,
  type GitStatusSummary,
} from "./parsers";

export const gitState = reactive({
  isRepo: true,
  loaded: false,
  loading: false,
  busy: false,
  error: "" as string,
  status: {
    branch: "",
    ahead: 0,
    behind: 0,
    detached: false,
    files: [],
  } as GitStatusSummary,
  branches: [] as string[],
  commits: [] as GitCommit[],
  stashes: [] as GitStash[],
  selectedDiff: null as { path: string; staged: boolean; content: string } | null,
});

let hostRef: HostAPI | undefined;

export function setGitHost(host: HostAPI | undefined): void {
  hostRef = host;
}

interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

async function runGit(args: string[], timeoutMs = 15000): Promise<CommandResult> {
  const host = hostRef;
  if (!host) throw new Error("Git plugin host not ready.");

  const handle = await host.process.spawn({
    command: "git",
    args,
    cwd: host.workspace.path,
    label: `git:${args[0] ?? "cmd"}`,
  });

  let stdout = "";
  let stderr = "";
  return new Promise<CommandResult>((resolve) => {
    let settled = false;
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubOut();
      unsubErr();
      unsubExit();
      resolve({ code, stdout, stderr });
    };

    const unsubOut = handle.onStdout((chunk) => {
      stdout += chunk;
    });
    const unsubErr = handle.onStderr((chunk) => {
      stderr += chunk;
    });
    const unsubExit = handle.onExit((code) => {
      finish(code);
    });

    const timer = setTimeout(() => {
      void handle.kill();
      finish(null);
    }, timeoutMs);
  });
}

function updateHomeCard(): void {
  const host = hostRef;
  if (!host) return;

  if (!gitState.isRepo) {
    host.ui.setHomeCard({
      badge: { label: "No repo", tone: "neutral" },
      summary: "This workspace is not a Git repository.",
    });
    return;
  }

  const stagedCount = gitState.status.files.filter((f) => f.staged).length;
  const unstagedCount = gitState.status.files.filter((f) => f.unstaged).length;
  const untrackedCount = gitState.status.files.filter((f) => f.untracked).length;
  const totalChanges = gitState.status.files.length;

  const badgeTone = totalChanges > 0 ? "warn" : "ok";
  const branchLabel = gitState.status.detached
    ? "detached HEAD"
    : gitState.status.branch || "unknown";

  const items = [
    {
      label: "Working tree",
      value: totalChanges === 0 ? "clean" : `${totalChanges} changed`,
      tone: (totalChanges === 0 ? "ok" : "warn") as "ok" | "warn",
    },
    ...(stagedCount > 0
      ? [{ label: "Staged", value: String(stagedCount), tone: "ok" as const }]
      : []),
    ...(unstagedCount + untrackedCount > 0
      ? [
          {
            label: "Unstaged / untracked",
            value: String(unstagedCount + untrackedCount),
            tone: "neutral" as const,
          },
        ]
      : []),
    ...(gitState.status.ahead > 0 || gitState.status.behind > 0
      ? [
          {
            label: "Sync",
            value: `↑${gitState.status.ahead} ↓${gitState.status.behind}`,
            tone: "neutral" as const,
          },
        ]
      : []),
  ];

  host.ui.setHomeCard({
    badge: { label: branchLabel, tone: badgeTone, mono: true },
    summary: gitState.commits[0]?.subject ?? "Ready for quick Git actions.",
    items: items.slice(0, 3),
    actions: [
      {
        id: "fetch",
        label: "Fetch",
        onClick: async () => {
          await gitFetch();
        },
      },
      {
        id: "pull",
        label: "Pull",
        onClick: async () => {
          await gitPull();
        },
      },
      { id: "refresh", label: "Refresh", onClick: () => refreshGit() },
    ],
  });
}

export async function refreshGit(): Promise<void> {
  const host = hostRef;
  if (!host || gitState.loading) return;

  gitState.loading = true;
  gitState.error = "";
  try {
    const statusRes = await runGit(["status", "--porcelain=v2", "--branch"]);
    if (statusRes.code !== 0) {
      if (/not a git repository/i.test(statusRes.stderr)) {
        gitState.isRepo = false;
        gitState.loaded = true;
        gitState.status = { branch: "", ahead: 0, behind: 0, detached: false, files: [] };
        gitState.branches = [];
        gitState.commits = [];
        gitState.stashes = [];
        return;
      }
      gitState.error = statusRes.stderr.trim() || `git status exited with ${statusRes.code}`;
      return;
    }

    gitState.isRepo = true;
    gitState.status = parseGitStatusV2(statusRes.stdout);

    const [branchesRes, logRes, stashRes] = await Promise.all([
      runGit(["branch", "--format=%(refname:short)"]),
      runGit(["log", "-n", "15", "--format=%H%x1f%h%x1f%s%x1f%an%x1f%ar"]),
      runGit(["stash", "list", "--format=%gd%x1f%s"]),
    ]);

    gitState.branches = branchesRes.code === 0 ? parseGitBranches(branchesRes.stdout) : [];
    gitState.commits = logRes.code === 0 ? parseGitLog(logRes.stdout) : [];
    gitState.stashes = stashRes.code === 0 ? parseGitStashes(stashRes.stdout) : [];
    host.events.emit("git:updated", gitState.status);
  } catch (err) {
    gitState.error = err instanceof Error ? err.message : String(err);
  } finally {
    gitState.loading = false;
    gitState.loaded = true;
    updateHomeCard();
  }
}

async function runAction(
  label: string,
  args: string[],
  successTitle?: string,
): Promise<boolean> {
  const host = hostRef;
  if (!host || gitState.busy) return false;
  gitState.busy = true;
  gitState.error = "";
  try {
    const res = await runGit(args);
    if (res.code !== 0) {
      const message = res.stderr.trim() || res.stdout.trim() || `${label} failed`;
      gitState.error = message;
      host.ui.notify({ level: "error", title: `${label} failed`, body: message });
      return false;
    }
    if (successTitle) {
      host.ui.notify({ level: "info", title: successTitle });
    }
    await refreshGit();
    return true;
  } finally {
    gitState.busy = false;
  }
}

export const gitFetch = () => runAction("Fetch", ["fetch", "--all", "--prune"], "Fetched remotes");
export const gitPull = () => runAction("Pull", ["pull", "--ff-only"], "Pulled latest changes");
export const gitStageFile = (path: string) => runAction("Stage", ["add", "--", path]);
export const gitUnstageFile = (path: string) =>
  runAction("Unstage", ["restore", "--staged", "--", path]);
export const gitStageAll = () => runAction("Stage All", ["add", "-A"]);
export const gitUnstageAll = () => runAction("Unstage All", ["restore", "--staged", "."]);
export const gitDiscardFile = (path: string, untracked: boolean) =>
  untracked
    ? runAction("Discard", ["clean", "-f", "--", path])
    : runAction("Discard", ["checkout", "--", path]);
export const gitCheckoutBranch = (branch: string) =>
  runAction("Checkout", ["checkout", branch], `Switched to ${branch}`);
export const gitCommit = (message: string) =>
  runAction("Commit", ["commit", "-m", message.trim()], "Created commit");
export const gitStashPush = () =>
  runAction("Stash", ["stash", "push", "--include-untracked"], "Saved changes to stash");
export const gitStashPop = (ref?: string) =>
  runAction("Stash Pop", ref ? ["stash", "pop", ref] : ["stash", "pop"], "Applied stash");

export async function loadDiff(path: string, staged: boolean): Promise<void> {
  const args = staged ? ["diff", "--cached", "--", path] : ["diff", "--", path];
  const res = await runGit(args);
  if (res.code !== 0) {
    const message = res.stderr.trim() || `git diff exited with code ${res.code}`;
    gitState.error = message;
    hostRef?.ui.notify({
      level: "error",
      title: `Could not load diff for ${path}`,
      body: message,
    });
    return;
  }
  gitState.selectedDiff = {
    path,
    staged,
    content: res.stdout.trim() || "(no textual diff)",
  };
}

export function clearDiff(): void {
  gitState.selectedDiff = null;
}
