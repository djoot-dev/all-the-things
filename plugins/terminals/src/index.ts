import { definePlugin, type HostAPI } from "@all-the-things/plugin-sdk";

let hostRef: HostAPI | undefined;

export function getTerminalsHost(): HostAPI | undefined {
  return hostRef;
}

export default definePlugin({
  manifest: {
    id: "terminals",
    name: "Terminals",
    version: "0.1.0",
    description: "Interactive PTY terminal sessions with theme-synced palettes.",
    icon: "terminal",
    capabilities: ["pty", "ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Terminals", order: 20 },
      commands: [{ id: "new-shell", title: "Terminals: Open New Shell" }],
    },
  },

  activate(host) {
    hostRef = host;
    host.ui.setHomeCard({
      badge: { label: "PTY", tone: "neutral" },
    });
    host.ui.registerCommand("new-shell", () => {
      host.ui.navigate("terminals");
    });
  },

  deactivate() {
    hostRef = undefined;
  },

  ui: {
    homeCard: () => import("./ui/HomeCard.vue"),
    view: () => import("./ui/TerminalsView.vue"),
  },
});
