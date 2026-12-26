import { definePlugin } from "@djoot-dev/all-the-things-sdk";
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
    version: "0.4.0",
    description: "Manage grouped long-running processes and startup profiles.",
    icon: "boxes",
    capabilities: ["process", "pty", "fs", "net", "events", "ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Services" },
      commands: [{ id: "stop-all", title: "Services: Stop All Running Services" }],
    },
    configSchema: {
      type: "object",
      properties: {
        groups: {
          type: "array",
          description: "Named groups of managed local services.",
          items: {
            type: "object",
            required: ["name", "items"],
            properties: {
              name: { type: "string" },
              items: {
                type: "array",
                items: {
                  type: "object",
                  required: ["id"],
                  properties: {
                    id: { type: "string" },
                    command: { type: "string" },
                    args: { type: "array", items: { type: "string" } },
                    cwd: { type: "string" },
                    env: { type: "object", additionalProperties: { type: "string" } },
                    port: {
                      type: ["integer", "string"],
                      description: "Port number or interpolated ${env:...} port string.",
                    },
                    launchSettings: {
                      type: "string",
                      description: "Relative path to a .NET Properties/launchSettings.json file.",
                    },
                    profile: {
                      type: "string",
                      description: "Default launchSettings.json profile name.",
                    },
                    readyPattern: {
                      type: "string",
                      description: "Regex matched against stdout/stderr to mark the service ready.",
                    },
                    actions: {
                      type: "array",
                      description: "Inline one-off action buttons attached to this service.",
                      items: {
                        type: "object",
                        required: ["label", "command"],
                        properties: {
                          id: { type: "string" },
                          label: { type: "string" },
                          command: { type: "string" },
                          args: { type: "array", items: { type: "string" } },
                          cwd: { type: "string" },
                          env: { type: "object", additionalProperties: { type: "string" } },
                        },
                      },
                    },
                    $platform: { type: "object" },
                  },
                },
              },
            },
          },
        },
      },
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
