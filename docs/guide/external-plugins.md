# External Plugins & Trust

You can extend All the Things without forking the repo, installing Rust, or rebuilding the desktop binary.

## Discovery Locations

External plugins are discovered automatically from two locations:

1. **User-global plugins** (available across all workspaces):
   - **macOS:** `~/Library/Application Support/dev.allthethings.app/plugins/<id>/`
   - **Windows:** `%APPDATA%\dev.allthethings.app\plugins\<id>\`
   - **Linux:** `~/.local/share/dev.allthethings.app/plugins/<id>/`
2. **Workspace-local plugins** (committed with or local to a repository):
   - `<workspace>/.all-the-things/plugins/<id>/`

If a workspace plugin and a user-global plugin share the same `id`, the **workspace plugin takes precedence**.

You can also declare external sources in `all-the-things.yaml` via `pluginSources` (local directory paths, `github:owner/repo[@ref]`, or HTTPS URLs), or install them directly from the in-app **Plugin Directory**.

## Plugin Directory & Custom Registries

Open **Add Plugin → Directory** to browse, search, and filter external plugins by tag without editing files by hand.

### Registry Precedence

The directory merges plugins from three sources in order:

1. **Official registry** — `https://raw.githubusercontent.com/djoot-dev/all-the-things-plugins/main/plugins.json`
2. **Workspace registries** — declared under `pluginRegistries` in `all-the-things.yaml`
3. **User registries** — added in the UI and saved locally

When multiple registries list the same plugin `id`, later registries (workspace or user) override earlier entries.

### Publishing a Custom Registry

A registry is a static JSON file served over HTTPS or loaded from a local path:

```json
{
  "schemaVersion": 1,
  "name": "Team Registry",
  "plugins": [
    {
      "id": "team-links",
      "name": "Team Links",
      "version": "1.0.0",
      "description": "Quick links to internal dashboards and docs.",
      "author": "Platform Team",
      "source": "github:my-org/att-team-links@v1.0.0",
      "homepage": "https://github.com/my-org/att-team-links",
      "icon": "Link",
      "tags": ["productivity", "links"],
      "capabilities": ["ui", "events"]
    }
  ]
}
```

## Updating & Uninstalling Plugins

Plugins installed through the app record their source URL and timestamps in `.att-install.json` inside the plugin folder (without keeping a `.git` directory).

- **Updates:** Available catalog updates appear directly in **Add Plugin → Directory** and **Settings → Plugins**. Failed updates roll back automatically so the previously working plugin remains intact.
- **Uninstall:** Removing an external plugin cleans up its active resources, deletes its directory, and revokes its persisted trust entry.
- **Trust re-approval:** If an updated or hot-reloaded plugin requests new privileged capabilities, its capability fingerprint changes and you will be prompted to trust it again before it activates.

## Plugin Folder Structure

Every external plugin folder needs two files:

- `manifest.json` — standard `PluginManifest` metadata (plus an optional `entry` field; defaults to `index.js`)
- `index.js` — an ES module exporting `{ activate(host), deactivate?(), ui? }`

External plugins can import `vue` and `@djoot-dev/all-the-things-sdk` directly—the host rewrites those bare specifiers at load time to share the host's live Vue reactivity and SDK runtime with zero bundling required.

## Trust & Privileged Capabilities

Because workspace repositories can contain `.all-the-things/plugins/`, All the Things enforces an explicit **trust gate** before executing external plugins that request privileged capabilities.

### Capability Tiers

| Tier | Capabilities | Trust prompt required? |
| --- | --- | --- |
| **Safe / UI-only** | `ui`, `events`, `storage`, `plugins` | No — loads immediately |
| **Privileged** | `process`, `pty`, `sidecar`, `fs`, `net`, `secrets` | Yes — requires explicit approval |

### How Trust Works

- Trust is keyed by both **scope + directory path** (`user:<path>` or `workspace:<path>`) and a **capability fingerprint** (sorted set of requested capabilities).
- If an external plugin is edited to request a new privileged capability (for example, adding `process` or `secrets`), its fingerprint changes and the user must approve it again before it activates.
- Any load or runtime error in an external plugin is isolated to an error card on the Home Hub with a **Reload** button—it never crashes the shell or terminates unrelated processes.
