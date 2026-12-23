import { definePlugin, type HostAPI } from "@all-the-things/plugin-sdk";

let hostRef: HostAPI | undefined;

export function getScriptProxyHost(): HostAPI | undefined {
  return hostRef;
}

export default definePlugin({
  manifest: {
    id: "script-proxy",
    name: "Script Proxy",
    version: "0.1.0",
    description: "Manage local traffic override rules and an isolated browser launcher.",
    icon: "git-branch",
    capabilities: ["process", "pty", "fs", "net", "events", "ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Proxy", order: 30 },
      commands: [{ id: "check-port", title: "Script Proxy: Check Proxy Port" }],
    },
  },

  activate(host) {
    hostRef = host;
    host.ui.setHomeCard({
      badge: { label: ":8888", tone: "warn", mono: true },
      summary: "Configure override rules and isolated browser flags under plugins.script-proxy.",
    });
    host.ui.registerCommand("check-port", async () => {
      const cfg = await host.config.get<{ port?: number }>();
      const port = cfg?.port ?? 8888;
      const open = await host.net.isPortOpen(port);
      host.ui.notify({
        level: open ? "info" : "warn",
        title: open ? `Proxy port :${port} is active` : `Proxy port :${port} is closed`,
      });
    });
  },

  deactivate() {
    hostRef = undefined;
  },

  ui: {
    view: () => import("./ui/ProxyView.vue"),
  },
});
