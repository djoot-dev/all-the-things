import { definePlugin } from "@all-the-things/plugin-sdk";
import {
  getServicesHost,
  loadServices,
  setServicesHost,
  stopAllServices,
} from "./service-runner";

export { getServicesHost };

export default definePlugin({
  manifest: {
    id: "services",
    name: "Services",
    version: "0.1.0",
    description: "Manage grouped long-running processes and startup profiles.",
    icon: "boxes",
    capabilities: ["process", "pty", "fs", "net", "events", "ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Services", order: 10 },
      commands: [{ id: "stop-all", title: "Services: Stop All Running Services" }],
    },
  },

  activate(host) {
    setServicesHost(host);
    host.ui.setHomeCard({
      badge: { label: "Ready", tone: "neutral" },
      summary: "Configure grouped services and startup profiles in all-the-things.yaml.",
    });
    host.config.onChange(() => {
      void loadServices(true);
    });
    host.ui.registerCommand("stop-all", async () => {
      await stopAllServices();
      host.ui.notify({ level: "info", title: "Stopped all managed services" });
    });
    void loadServices();
  },

  deactivate() {
    setServicesHost(undefined);
  },

  ui: {
    view: () => import("./ui/ServicesView.vue"),
  },
});
