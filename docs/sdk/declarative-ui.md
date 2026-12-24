# Declarative UI

For many workspace tools—status dashboards, quick-action launchers, environment inspectors, or log viewers—you don't need Vue components or a bundler at all. The host shell renders **Home Hub cards** and **full-page views** directly from plain state objects.

## Home Hub Cards (`host.ui.setHomeCard`)

Declare `contributes.homeCard: true` in your manifest, then call `host.ui.setHomeCard(state)` whenever your plugin's state changes (or pass `null` to clear):

```ts
host.ui.setHomeCard({
  badge: { label: "3 running", tone: "ok", mono: true },
  summary: "Local dev environment is healthy.",
  items: [
    { label: "API", value: ":5001", tone: "ok" },
    { label: "Worker", value: "idle", tone: "neutral" },
  ],
  actions: [
    {
      id: "open",
      label: "Open View",
      onClick: () => host.ui.navigate(host.pluginId),
    },
  ],
});
```

See [`HomeCardState`](/api/interfaces/HomeCardState) for the complete schema.

## Declarative Full Views (`host.ui.setView`)

Declare `contributes.sidebar: { label: "My Tool" }` in your manifest and omit `ui.view`. Then push a [`DeclarativeViewState`](/api/interfaces/DeclarativeViewState) to `host.ui.setView(...)`:

```ts
host.ui.setView({
  title: "Environment Check",
  subtitle: `Workspace: ${host.workspace.name}`,
  badge: { label: "Healthy", tone: "ok" },
  searchable: true,
  searchPlaceholder: "Filter checks…",
  actions: [
    {
      id: "rerun",
      label: "Re-run Checks",
      onClick: () => runChecks(host),
    },
  ],
  sections: [
    {
      type: "kv",
      title: "Runtime",
      items: [
        { label: "Platform", value: host.workspace.platform, mono: true },
        { label: "Root", value: host.workspace.path, mono: true },
      ],
    },
    {
      type: "list",
      title: "Tools",
      emptyText: "No tools detected.",
      items: [
        {
          id: "bun",
          title: "Bun",
          subtitle: "Package manager & runtime",
          badge: { label: "1.4.x", tone: "ok", mono: true },
        },
      ],
    },
    {
      type: "table",
      title: "Ports",
      columns: [
        { key: "service", label: "Service" },
        { key: "port", label: "Port", mono: true },
      ],
      rows: [
        { service: "Web", port: 5173 },
        { service: "API", port: 8080 },
      ],
    },
    {
      type: "code",
      title: "Latest Output",
      content: "All checks passed in 140ms.",
      maxHeight: 240,
    },
    {
      type: "text",
      title: "Notes",
      content: "Edit .all-the-things/plugins/env-check/index.js to customize.",
    },
  ],
});
```

### Supported Section Types

| `type` | Interface | Best for |
| --- | --- | --- |
| `"kv"` | [`DeclarativeKeyValueSection`](/api/interfaces/DeclarativeKeyValueSection) | Metadata, paths, status summaries |
| `"list"` | [`DeclarativeListSection`](/api/interfaces/DeclarativeListSection) | Actionable items with badges, subtitles, and row buttons |
| `"table"` | [`DeclarativeTableSection`](/api/interfaces/DeclarativeTableSection) | Structured tabular data with monospace columns |
| `"code"` | [`DeclarativeCodeSection`](/api/interfaces/DeclarativeCodeSection) | Logs, JSON snippets, command output (with optional `maxHeight`) |
| `"text"` | [`DeclarativeTextSection`](/api/interfaces/DeclarativeTextSection) | Prose instructions or descriptions |

### Status Tones

Badges, items, and actions accept a [`StatusTone`](/api/type-aliases/StatusTone): `"ok"`, `"warn"`, `"error"`, or `"neutral"`. These map directly to the active theme's semantic status tokens.
