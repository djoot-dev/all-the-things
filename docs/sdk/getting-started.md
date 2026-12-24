# Quick Start

All the Things includes a generator script (`bun run new-plugin`) to scaffold either a **zero-build external plugin** or an **in-repo built-in plugin**.

## Option 1: Zero-Build Workspace Plugin (Fastest)

Scaffold a plugin inside `<workspace>/.all-the-things/plugins/<name>/`:

```bash
bun run new-plugin my-tool --workspace
```

Or scaffold into any custom external directory:

```bash
bun run new-plugin my-tool --external ./tools
```

This creates two files:

- `manifest.json` — plugin ID, name, icon, capabilities, and UI contributions
- `index.js` — an ES module with a working Home Card, full declarative view, and command

**No build step or app restart required:** save `index.js` or `manifest.json` and All the Things hot-reloads your plugin automatically.

### Minimal External Plugin Example

`manifest.json`:

```json
{
  "id": "team-links",
  "name": "Team Links",
  "version": "0.1.0",
  "icon": "link",
  "capabilities": ["ui"],
  "contributes": {
    "homeCard": true,
    "commands": [{ "id": "open-docs", "title": "Team Links: Open Docs" }]
  }
}
```

`index.js`:

```js
export default {
  activate(host) {
    host.ui.setHomeCard({
      badge: { label: "Team", tone: "neutral" },
      summary: "Quick shortcuts for your repository.",
      actions: [
        {
          id: "open-docs",
          label: "Open Docs",
          onClick: () => host.ui.openExternal("https://example.com/docs"),
        },
      ],
    });

    host.ui.registerCommand("open-docs", () =>
      host.ui.openExternal("https://example.com/docs"),
    );
  },
};
```

## Option 2: In-Repo Built-in Plugin (TypeScript + Vue 3)

If you are contributing a first-party plugin to the monorepo:

```bash
bun run new-plugin my-tool
```

This scaffolds `plugins/my-tool/` with `package.json`, `tsconfig.json`, `src/index.ts`, and `src/ui/MyToolView.vue`.

Then register it:

1. Add `"@all-the-things/plugin-my-tool": "workspace:*"` to `apps/desktop/package.json`.
2. Import and pass it to `createAppRuntime([...])` in `apps/desktop/src/main.ts`.
3. Run:
   ```bash
   bun install && bun run typecheck
   ```

## Icons

Set `manifest.icon` to any [Lucide](https://lucide.dev/icons) icon name in `kebab-case` or `PascalCase` (for example `"git-branch"`, `"container"`, `"boxes"`, or `"terminal"`).
