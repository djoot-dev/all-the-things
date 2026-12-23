import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const rawName = process.argv[2]?.trim();
if (!rawName || !/^[a-z][a-z0-9-]*$/.test(rawName)) {
  console.error("Usage: bun run new-plugin <kebab-case-name>");
  process.exit(1);
}

const displayName = rawName
  .split("-")
  .map((part) => part[0]!.toUpperCase() + part.slice(1))
  .join(" ");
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
        "@all-the-things/plugin-sdk": "workspace:*",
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
  `import { definePlugin } from "@all-the-things/plugin-sdk";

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
      sidebar: { label: "${displayName}", order: 100 },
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
import { useHost } from "@all-the-things/plugin-sdk";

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
