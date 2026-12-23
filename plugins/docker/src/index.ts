import { definePlugin } from "@all-the-things/plugin-sdk";
import {
  disposeDocker,
  refreshDocker,
  runComposeAction,
  setDockerHost,
} from "./docker-client";

export default definePlugin({
  manifest: {
    id: "docker",
    name: "Docker",
    version: "0.1.0",
    description: "Manage Docker containers, workspace Compose stacks, logs, and container shells.",
    icon: "container",
    capabilities: ["process", "fs", "ui", "plugins"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Docker", order: 25 },
      commands: [
        { id: "refresh", title: "Docker: Refresh Containers" },
        { id: "compose-up", title: "Docker: Compose Up (-d)" },
        { id: "compose-down", title: "Docker: Compose Down" },
      ],
    },
    configSchema: {
      type: "object",
      properties: {
        composeFile: {
          type: "string",
          description: "Optional relative path to a Docker Compose file in the workspace.",
        },
      },
      additionalProperties: true,
    },
  },

  activate(host) {
    setDockerHost(host);
    host.ui.setHomeCard({
      badge: { label: "Checking…", tone: "neutral" },
      summary: "Checking Docker daemon and containers.",
    });

    host.config.onChange(() => {
      void refreshDocker();
    });

    host.ui.registerCommand("refresh", async () => {
      await refreshDocker();
      host.ui.notify({ level: "info", title: "Refreshed Docker containers" });
    });

    host.ui.registerCommand("compose-up", async () => {
      await runComposeAction("up");
    });

    host.ui.registerCommand("compose-down", async () => {
      await runComposeAction("down");
    });

    void refreshDocker();
  },

  deactivate() {
    disposeDocker();
  },

  ui: {
    view: () => import("./ui/DockerView.vue"),
  },
});
