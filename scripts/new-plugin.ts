import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const isWorkspace = args.includes("--workspace") || args.includes("-w");
const externalIdx = args.indexOf("--external");
const externalBase = externalIdx !== -1 ? args[externalIdx + 1] : undefined;
const positional = args.filter(
  (a, i) =>
    a !== "--workspace" &&
    a !== "-w" &&
    a !== "--external" &&
    (externalIdx === -1 || i !== externalIdx + 1),
);

const rawName = positional[0]?.trim();
if (!rawName || !/^[a-z][a-z0-9-]*$/.test(rawName)) {
  console.error(
    "Usage: bun run new-plugin <kebab-case-name> [--workspace | --external <dir>]",
  );
  process.exit(1);
}

const displayName = rawName
  .split("-")
  .map((part) => part[0]!.toUpperCase() + part.slice(1))
  .join(" ");

if (isWorkspace || externalBase) {
  const targetDir = externalBase
    ? join(process.cwd(), externalBase, rawName)
    : join(process.cwd(), ".all-the-things", "plugins", rawName);

  if (existsSync(targetDir)) {
    console.error(`Plugin directory already exists: ${targetDir}`);
    process.exit(1);
  }

  mkdirSync(targetDir, { recursive: true });

  writeFileSync(
    join(targetDir, "manifest.json"),
    JSON.stringify(
      {
        id: rawName,
        name: displayName,
        version: "0.1.0",
        description: `Workspace plugin: ${displayName}`,
        icon: "puzzle",
        capabilities: ["ui"],
        contributes: {
          homeCard: true,
          sidebar: { label: displayName },
          commands: [{ id: "hello", title: `${displayName}: Say Hello` }],
        },
      },
      null,
      2,
    ) + "\n",
  );

  writeFileSync(
    join(targetDir, "index.js"),
    `export default {
  activate(host) {
    const render = (clicks = 0) => {
      host.ui.setHomeCard({
        badge: { label: "Ready", tone: "ok" },
        summary: "Zero-build external plugin with hot-reload.",
        actions: [
          {
            id: "open",
            label: "Open",
            onClick: () => host.ui.navigate("${rawName}"),
          },
        ],
      });

      host.ui.setView({
        title: "${displayName}",
        subtitle: \`Workspace: \${host.workspace.name}\`,
        badge: { label: \`\${clicks} clicks\`, tone: "ok", mono: true },
        searchable: true,
        actions: [
          {
            id: "increment",
            label: "Click Me",
            onClick: () => render(clicks + 1),
          },
        ],
        sections: [
          {
            type: "kv",
            title: "Environment",
            items: [
              { label: "Workspace", value: host.workspace.name },
              { label: "Path", value: host.workspace.path, mono: true },
              { label: "Platform", value: host.workspace.platform, mono: true },
            ],
          },
          {
            type: "text",
            title: "Quick Start",
            content: "Edit index.js in this folder and save — All the Things will hot-reload your changes automatically.",
          },
        ],
      });
    };

    render(0);

    host.ui.registerCommand("hello", () => {
      host.ui.notify({ level: "info", title: "Hello from ${displayName}" });
    });
  },
};
`,
  );

  console.log(`Created external plugin at ${targetDir}`);
  console.log("No rebuild required — save index.js or manifest.json to hot-reload in All the Things.");
  process.exit(0);
}

const componentName = `${displayName.replace(/\s+/g, "")}View`;
const pluginDir = join(process.cwd(), "plugins", rawName);

if (existsSync(pluginDir)) {
  console.error(`Plugin directory already exists: plugins/${rawName}`);
  process.exit(1);
}

mkdirSync(join(pluginDir, "src", "ui"), { recursive: true });

writeFileSync(
  join(pluginDir, "package.json"),
  JSON.stringify(
    {
      name: `@all-the-things/plugin-${rawName}`,
      version: "0.1.0",
      private: true,
      type: "module",
      main: "./src/index.ts",
      types: "./src/index.ts",
      exports: {
        ".": "./src/index.ts",
      },
      scripts: {
        typecheck: "tsc --runExternalCode --noEmit",
      },
      dependencies: {
        "@djoot-dev/all-the-things-sdk": "workspace:*",
      },
      peerDependencies: {
        vue: "^3.5.0",
        "@lucide/vue": "^1.96.0",
      },
    },
    null,
    2,
  ) + "\n",
);

writeFileSync(
  join(pluginDir, "tsconfig.json"),
  JSON.stringify(
    {
      extends: "../../tsconfig.base.json",
      compilerOptions: {
        noEmit: true,
        jsx: "preserve",
      },
      contentMappers: [
        {
          package: "@vue/content-mapper",
          extensions: [".vue"],
          options: { target: 3.5 },
        },
      ],
      include: ["src/**/*.ts", "src/**/*.vue"],
    },
    null,
    2,
  ) + "\n",
);

writeFileSync(
  join(pluginDir, "src", "env.d.ts"),
  `declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}
`,
);

writeFileSync(
  join(pluginDir, "src", "index.ts"),
  `import { definePlugin } from "@djoot-dev/all-the-things-sdk";

export default definePlugin({
  manifest: {
    id: "${rawName}",
    name: "${displayName}",
    version: "0.1.0",
    description: "Describe what ${displayName} does.",
    icon: "puzzle",
    capabilities: ["ui"],
    contributes: {
      homeCard: true,
      sidebar: { label: "${displayName}" },
      commands: [{ id: "hello", title: "${displayName}: Say Hello" }],
    },
  },

  activate(host) {
    host.ui.setHomeCard({
      badge: { label: "Ready", tone: "ok" },
      summary: "Edit plugins/${rawName}/src/index.ts to customize this card.",
    });

    host.ui.registerCommand("hello", () => {
      host.ui.notify({ level: "info", title: "Hello from ${displayName}" });
    });
  },

  ui: {
    view: () => import("./ui/${componentName}.vue"),
  },
});
`,
);

writeFileSync(
  join(pluginDir, "src", "ui", `${componentName}.vue`),
  `<script setup lang="ts">
import { Puzzle } from "@lucide/vue";
import { useHost } from "@djoot-dev/all-the-things-sdk";

const host = useHost();

function greet() {
  host.ui.notify({
    level: "info",
    title: "Hello from ${displayName}",
    body: \`Workspace: \${host.workspace.name}\`,
  });
}
</script>

<template>
  <div class="flex h-full flex-col gap-6 p-6">
    <div class="flex items-center gap-2">
      <Puzzle class="h-5 w-5 text-accent" />
      <h1 class="text-lg font-semibold text-text-primary">${displayName}</h1>
    </div>

    <div class="rounded-lg border border-border-subtle bg-surface-elevated p-5">
      <p class="text-sm text-text-muted">
        Scaffolded plugin ready in <code class="font-mono">plugins/${rawName}</code>.
      </p>
      <button
        type="button"
        class="mt-4 rounded-md border border-border-subtle bg-surface-base px-3 py-1.5 text-xs text-text-primary transition-colors hover:bg-surface-hover"
        @click="greet"
      >
        Send Toast Notification
      </button>
    </div>
  </div>
</template>
`,
);

console.log(`Created plugins/${rawName}`);
console.log(`Next steps:`);
console.log(`  1. Add "@all-the-things/plugin-${rawName}": "workspace:*" to apps/desktop/package.json`);
console.log(`  2. Import and pass it to createAppRuntime([...]) in apps/desktop/src/main.ts`);
console.log(`  3. Run bun install && bun run typecheck`);
