export interface GitFileStatus {
  path: string;
  origPath?: string;
  indexStatus: string;
  worktreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
  conflicted: boolean;
}

export interface GitStatusSummary {
  branch: string;
  upstream?: string;
  ahead: number;
  behind: number;
  detached: boolean;
  files: GitFileStatus[];
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  relativeDate: string;
}

export interface GitStash {
  ref: string;
  message: string;
}

/** Parses `git status --porcelain=v2 --branch`. */
export function parseGitStatusV2(output: string): GitStatusSummary {
  let branch = "HEAD";
  let upstream: string | undefined;
  let ahead = 0;
  let behind = 0;
  let detached = false;
  const files: GitFileStatus[] = [];

  for (const line of output.split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith("# branch.head ")) {
      const val = line.slice("# branch.head ".length).trim();
      if (val === "(detached)") {
        detached = true;
        branch = "HEAD";
      } else {
        branch = val;
      }
      continue;
    }
    if (line.startsWith("# branch.upstream ")) {
      upstream = line.slice("# branch.upstream ".length).trim();
      continue;
    }
    if (line.startsWith("# branch.ab ")) {
      const match = /\+(\d+)\s+-(\d+)/.exec(line);
      if (match) {
        ahead = Number.parseInt(match[1]!, 10);
        behind = Number.parseInt(match[2]!, 10);
      }
      continue;
    }
    if (line.startsWith("#")) continue;

    if (line.startsWith("? ")) {
      files.push({
        path: line.slice(2),
        indexStatus: "?",
        worktreeStatus: "?",
        staged: false,
        unstaged: false,
        untracked: true,
        conflicted: false,
      });
      continue;
    }

    if (line.startsWith("u ")) {
      const parts = line.split(" ");
      const path = parts.slice(10).join(" ");
      files.push({
        path,
        indexStatus: "U",
        worktreeStatus: "U",
        staged: false,
        unstaged: false,
        untracked: false,
        conflicted: true,
      });
      continue;
    }

    if (line.startsWith("1 ")) {
      const parts = line.split(" ");
      const xy = parts[1] ?? "..";
      const path = parts.slice(8).join(" ");
      const indexStatus = xy[0] ?? ".";
      const worktreeStatus = xy[1] ?? ".";
      files.push({
        path,
        indexStatus,
        worktreeStatus,
        staged: indexStatus !== ".",
        unstaged: worktreeStatus !== ".",
        untracked: false,
        conflicted: false,
      });
      continue;
    }

    if (line.startsWith("2 ")) {
      const parts = line.split(" ");
      const xy = parts[1] ?? "..";
      const paths = parts.slice(9).join(" ").split("\t");
      const indexStatus = xy[0] ?? ".";
      const worktreeStatus = xy[1] ?? ".";
      files.push({
        path: paths[0] ?? "",
        origPath: paths[1],
        indexStatus,
        worktreeStatus,
        staged: indexStatus !== ".",
        unstaged: worktreeStatus !== ".",
        untracked: false,
        conflicted: false,
      });
    }
  }

  return { branch, upstream, ahead, behind, detached, files };
}

/** Parses `git log --format=%H%x1f%h%x1f%s%x1f%an%x1f%ar`. */
export function parseGitLog(output: string): GitCommit[] {
  const commits: GitCommit[] = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [hash, shortHash, subject, author, relativeDate] = line.split("\x1f");
    if (!hash || !shortHash) continue;
    commits.push({
      hash,
      shortHash,
      subject: subject ?? "",
      author: author ?? "",
      relativeDate: relativeDate ?? "",
    });
  }
  return commits;
}

/** Parses `git branch --format=%(refname:short)`. */
export function parseGitBranches(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Parses `git stash list --format=%gd%x1f%s`. */
export function parseGitStashes(output: string): GitStash[] {
  const stashes: GitStash[] = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [ref, message] = line.split("\x1f");
    if (!ref) continue;
    stashes.push({ ref, message: message ?? "" });
  }
  return stashes;
}
