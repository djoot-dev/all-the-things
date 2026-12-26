# Workspace Configuration

All the Things uses a declarative **workspace-as-code** configuration model. Core config only owns workspace metadata, plugin enablement, and external plugin sources—everything under `plugins.<id>` is owned and validated by that plugin's `configSchema`.

## Config Files

| File | Committed? | Purpose |
| --- | --- | --- |
| `all-the-things.yaml` | Yes | Shared team configuration for the workspace |
| `all-the-things.local.yaml` | No (gitignored) | Personal overrides merged on top of `all-the-things.yaml` (also stores UI plugin toggle overrides) |
| `.env` / `.env.local` | `.env.local` gitignored | Environment variables loaded via `workspace.envFiles` |

::: warning Keep secrets out of YAML
Never commit tokens, API keys, or passwords in `all-the-things.yaml`. Use `.env.local` or OS keychain storage via `host.secrets`.
:::

## Top-Level Schema

```yaml
workspace:
  name: my-project
  envFiles:
    - .env
    - .env.local

enabledPlugins:
  - services
  - terminals
  - scripts
  - ports
  - git
  - docker

disabledPlugins: []

pluginSources:
  - id: team-links
    source: ./tools/team-links
  - id: release-helper
    source: github:my-org/att-release-helper@v1.0.0

pluginRegistries:
  - name: Team Registry
    url: https://example.com/all-the-things/plugins.json

plugins:
  services:
    groups:
      - name: App
        items:
          - id: web
            command: bun
            args: ["run", "dev"]
            cwd: ${workspaceRoot}/apps/web
            port: ${env:WEB_PORT:-5173}
            readyPattern: "Local:"
```

### Fields

- **`workspace.name`** (`string`): Display name shown in the shell and exposed to plugins via `host.workspace.name`.
- **`workspace.envFiles`** (`string[]`): Optional `.env` files loaded in order for `${env:...}` interpolation.
- **`enabledPlugins`** (`string[]`): Explicitly enabled plugin IDs.
- **`disabledPlugins`** (`string[]`): Plugin IDs to disable even if installed.
- **`pluginSources`** (`Array<{ id: string; source: string }>`): Declarative external plugin sources—local paths relative to workspace root, `github:owner/repo[@ref]`, or HTTPS URLs.
- **`pluginRegistries`** (`Array<{ name?: string; url: string }>`): Optional custom or private plugin directory JSON feeds (HTTPS URLs or local `plugins.json` paths).
- **`plugins`** (`Record<string, object>`): Per-plugin configuration keyed by plugin ID.

## Interpolation & Platform Overrides

Configuration values support built-in placeholders:

| Placeholder | Resolves to |
| --- | --- |
| `${workspaceRoot}` | Absolute path to the active workspace |
| `${home}` | Current user's home directory |
| `${platform}` | Active platform: `windows`, `macos`, or `linux` |
| `${env:VAR}` | Value of environment variable `VAR` |
| `${env:VAR:-default}` | Value of `VAR`, or `default` if unset |
| `${secret:KEY}` | OS keychain secret `KEY` (checks shared `workspace` scope, then the current plugin's scope) |
| `${secret:KEY:-default}` | OS keychain secret `KEY`, or `default` if unset |
| `${secret:scope/KEY}` | OS keychain secret `KEY` stored under an explicit plugin scope (e.g. `${secret:services/DB_PASS}`) |

### Keychain Secrets in Services & Scripts

Manage workspace keychain secrets in **Settings → Workspace → Keychain Secrets**. Any `${secret:...}` placeholders referenced in `all-the-things.yaml` are automatically surfaced with a **Stored / Missing** status, and saving or updating a secret reloads workspace config immediately:

```yaml
plugins:
  services:
    groups:
      - name: Backend
        items:
          - id: api
            command: bun
            args: ["run", "dev"]
            env:
              OPENAI_API_KEY: ${secret:OPENAI_API_KEY}
              DATABASE_URL: postgres://dev:${secret:DB_PASS:-local}@localhost:5432/app
  scripts:
    custom:
      - id: seed-db
        name: Seed Database
        command: bun
        args: ["run", "db:seed"]
        env:
          DATABASE_URL: postgres://dev:${secret:DB_PASS:-local}@localhost:5432/app
```

For cross-platform commands, plugins such as `services` and `scripts` support `$platform` overrides inside item definitions:

```yaml
plugins:
  scripts:
    custom:
      - id: open-db
        name: Open Local DB
        command: psql
        args: ["postgres://localhost:5432/app"]
        $platform:
          windows:
            command: psql.exe
```

## Editor Autocomplete (JSON Schema)

The host shell dynamically merges the core workspace schema with every registered plugin's `manifest.configSchema` into a Draft 2020-12 JSON Schema. This gives you validation and autocomplete for both built-in and custom plugins directly in your editor.
