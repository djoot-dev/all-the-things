import { definePlugin } from "@all-the-things/plugin-sdk";
import { scanPorts, setPortsHost, stopAutoRefresh } from "./scanner";

export default definePlugin({
  manifest: {
    id: "ports",
    name: "Ports & Processes",
    version: "0.1.0",
    description: "Inspect listening local TCP ports, open endpoints, and stop stray processes.",
    icon: "network",
    capabilities: ["process", "net", "events", "ui", "plugins"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Ports", order: 40 },
      statusBar: true,
      commands: [{ id: "refresh", title: "Ports: Refresh Listening Ports" }],
    },
  },

  activate(host) {
    setPortsHost(host);
    host.ui.setHomeCard({
      badge: { label: "Scanning…", tone: "neutral" },
      summary: "Scanning active local TCP ports.",
    });

    host.ui.registerCommand("refresh", async () => {
      await scanPorts();
      host.ui.notify({ level: "info", title: "Refreshed listening ports" });
    });

    host.plugins.registerAction("scan", async () => {
      return scanPorts();
    });

    void scanPorts();
  },

  deactivate() {
    stopAutoRefresh();
    setPortsHost(undefined);
  },

  ui: {
    view: () => import("./ui/PortsView.vue"),
    statusBar: () => import("./ui/StatusBar.vue"),
  },
});
