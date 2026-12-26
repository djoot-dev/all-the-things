import { definePlugin } from "@djoot-dev/all-the-things-sdk";
import {
  createTerminalTab,
  disposeTerminalTabs,
  setTerminalsHost,
  type CreateTerminalTabOptions,
} from "./state";

export default definePlugin({
  manifest: {
    id: "terminals",
    name: "Terminals",
    version: "0.4.0",
    description: "Interactive PTY terminal sessions with theme-synced palettes.",
    icon: "terminal",
    capabilities: ["pty", "ui", "plugins"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Terminals" },
      commands: [{ id: "new-shell", title: "Terminals: Open New Shell" }],
    },
    configSchema: {
      type: "object",
      properties: {
        defaultShell: {
          type: "string",
          description: "Override the default shell binary (e.g. /bin/zsh or pwsh).",
        },
      },
    },
  },

  activate(host) {
    setTerminalsHost(host);
    host.ui.registerCommand("new-shell", async () => {
      try {
        await createTerminalTab(host, 120, 30);
      } catch (err) {
        host.ui.notify({
          level: "error",
          title: "Could not open new terminal",
          body: err instanceof Error ? err.message : String(err),
        });
      }
      host.ui.navigate("terminals");
    });
    host.plugins.registerAction("open", async (args) => {
      const opts = (args && typeof args === "object" ? args : {}) as CreateTerminalTabOptions;
      const tab = await createTerminalTab(host, opts.cols ?? 120, opts.rows ?? 30, opts);
      host.ui.navigate("terminals");
      return { id: tab.id, title: tab.title };
    });
  },

  deactivate() {
    disposeTerminalTabs();
  },

  ui: {
    homeCard: () => import("./ui/HomeCard.vue"),
    view: () => import("./ui/TerminalsView.vue"),
  },
});
