import { definePlugin } from "@all-the-things/plugin-sdk";
import { gitFetch, gitPull, refreshGit, setGitHost } from "./git";

export default definePlugin({
  manifest: {
    id: "git",
    name: "Git",
    version: "0.1.0",
    description: "Inspect repository status, switch branches, stage changes, and run quick actions.",
    icon: "git-branch",
    capabilities: ["process", "fs", "events", "ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Git", order: 50 },
      statusBar: true,
      commands: [
        { id: "refresh", title: "Git: Refresh Status" },
        { id: "fetch", title: "Git: Fetch" },
        { id: "pull", title: "Git: Pull" },
      ],
    },
  },

  activate(host) {
    setGitHost(host);
    host.ui.setHomeCard({
      badge: { label: "Checking…", tone: "neutral" },
      summary: "Loading repository status.",
    });

    host.ui.registerCommand("refresh", () => refreshGit());
    host.ui.registerCommand("fetch", async () => {
      await gitFetch();
    });
    host.ui.registerCommand("pull", async () => {
      await gitPull();
    });

    void refreshGit();
  },

  deactivate() {
    setGitHost(undefined);
  },

  ui: {
    view: () => import("./ui/GitView.vue"),
    statusBar: () => import("./ui/StatusBar.vue"),
  },
});
