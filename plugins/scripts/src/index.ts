import { definePlugin } from "@djoot-dev/all-the-things-sdk";
import {
  runScript,
  scanScripts,
  setScriptsHost,
  setupScriptWatchers,
  stopAllScripts,
} from "./runner";

export default definePlugin({
  manifest: {
    id: "scripts",
    name: "Scripts",
    version: "0.3.0",
    description: "Discover and run tasks from package.json, Makefile, justfile, or custom config.",
    icon: "play",
    capabilities: ["process", "fs", "events", "storage", "ui", "plugins"],
    contributes: {
      homeCard: true,
      sidebar: { label: "Scripts" },
      commands: [
        { id: "refresh", title: "Scripts: Rescan Workspace" },
        { id: "stop-all", title: "Scripts: Stop All Running Scripts" },
      ],
    },
    configSchema: {
      type: "object",
      properties: {
        custom: {
          type: "array",
          description: "Custom workspace scripts and commands.",
          items: {
            type: "object",
            required: ["id", "command"],
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              description: { type: "string" },
              command: { type: "string" },
              args: { type: "array", items: { type: "string" } },
              cwd: { type: "string" },
              env: { type: "object", additionalProperties: { type: "string" } },
              $platform: { type: "object" },
            },
          },
        },
      },
    },
  },

  activate(host) {
    setScriptsHost(host);
    host.ui.setHomeCard({
      badge: { label: "Scanning…", tone: "neutral" },
      summary: "Discovering workspace scripts and tasks.",
    });

    host.config.onChange(() => {
      void scanScripts();
    });

    host.ui.registerCommand("refresh", async () => {
      await scanScripts();
      host.ui.notify({ level: "info", title: "Rescanned workspace scripts" });
    });

    host.ui.registerCommand("stop-all", async () => {
      await stopAllScripts();
      host.ui.notify({ level: "info", title: "Stopped all running scripts" });
    });

    host.plugins.registerAction("run", async (args) => {
      const id =
        typeof args === "string"
          ? args
          : args && typeof args === "object" && "id" in args
            ? String((args as { id: unknown }).id)
            : "";
      if (!id) throw new Error("Missing script id");
      await runScript(id);
      return { started: true, id };
    });

    void scanScripts().then(() => setupScriptWatchers());
  },

  deactivate() {
    setScriptsHost(undefined);
  },

  ui: {
    view: () => import("./ui/ScriptsView.vue"),
  },
});
