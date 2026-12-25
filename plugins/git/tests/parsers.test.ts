import { describe, expect, test } from "bun:test";
import {
  parseGitBranches,
  parseGitLog,
  parseGitStashes,
  parseGitStatusV2,
} from "../src/parsers";

describe("parseGitStatusV2", () => {
  test("parses branch metadata, ahead/behind, and file states", () => {
    const raw = [
      "# branch.oid abc123",
      "# branch.head main",
      "# branch.upstream origin/main",
      "# branch.ab +2 -1",
      "1 M. N... 100644 100644 100644 aaa bbb src/staged.ts",
      "1 .M N... 100644 100644 100644 aaa bbb src/unstaged.ts",
      "1 MM N... 100644 100644 100644 aaa bbb src/both.ts",
      "2 R. N... 100644 100644 100644 aaa bbb R100 src/new name.ts\tsrc/old name.ts",
      "u UU N... 100644 100644 100644 100644 aaa bbb ccc src/conflict.ts",
      "? untracked file.txt",
    ].join("\n");

    const summary = parseGitStatusV2(raw);
    expect(summary.branch).toBe("main");
    expect(summary.upstream).toBe("origin/main");
    expect(summary.ahead).toBe(2);
    expect(summary.behind).toBe(1);
    expect(summary.detached).toBe(false);
    expect(summary.files).toHaveLength(6);

    expect(summary.files[0]).toMatchObject({
      path: "src/staged.ts",
      staged: true,
      unstaged: false,
    });
    expect(summary.files[1]).toMatchObject({
      path: "src/unstaged.ts",
      staged: false,
      unstaged: true,
    });
    expect(summary.files[2]).toMatchObject({
      path: "src/both.ts",
      staged: true,
      unstaged: true,
    });
    expect(summary.files[3]).toMatchObject({
      path: "src/new name.ts",
      origPath: "src/old name.ts",
      staged: true,
      unstaged: false,
    });
    expect(summary.files[4]).toMatchObject({
      path: "src/conflict.ts",
      conflicted: true,
    });
    expect(summary.files[5]).toMatchObject({
      path: "untracked file.txt",
      untracked: true,
    });
  });

  test("handles detached HEAD", () => {
    const summary = parseGitStatusV2("# branch.head (detached)\n");
    expect(summary.detached).toBe(true);
    expect(summary.branch).toBe("HEAD");
  });
});

describe("parseGitLog", () => {
  test("parses record-separated commit lines", () => {
    const raw = [
      "abc123456789\x1fabc1234\x1ffeat: initial commit\x1fJane Doe\x1f2 hours ago",
      "def987654321\x1fdef9876\x1ffix: edge case\x1fJohn\x1fyesterday",
    ].join("\n");

    expect(parseGitLog(raw)).toEqual([
      {
        hash: "abc123456789",
        shortHash: "abc1234",
        subject: "feat: initial commit",
        author: "Jane Doe",
        relativeDate: "2 hours ago",
      },
      {
        hash: "def987654321",
        shortHash: "def9876",
        subject: "fix: edge case",
        author: "John",
        relativeDate: "yesterday",
      },
    ]);
  });
});

describe("parseGitBranches and parseGitStashes", () => {
  test("parses branch list and trims blank lines", () => {
    expect(parseGitBranches("  main \n\nfeature/tests\r\n")).toEqual([
      "main",
      "feature/tests",
    ]);
  });

  test("parses stash list", () => {
    expect(parseGitStashes("stash@{0}\x1fWIP on main\nstash@{1}\x1fquick save\n")).toEqual([
      { ref: "stash@{0}", message: "WIP on main" },
      { ref: "stash@{1}", message: "quick save" },
    ]);
  });
});
