# Built-in Plugins

All first-party features ship as plugins using `@djoot-dev/all-the-things-sdk`. Enable or configure them in `all-the-things.yaml`.

## Services (`services`)

Manage grouped long-running processes, `.NET` `launchSettings.json` profiles, inline log streams, readiness detection, and per-service one-off actions.

- **Capabilities:** `process`, `pty`, `fs`, `net`, `events`, `ui`
- **Commands:** `Services: Stop All Running Services`

### Configuration

```yaml
plugins:
  services:
    groups:
      - name: Backend
        items:
          - id: api
            launchSettings: ./src/Api/Properties/launchSettings.json
            profile: https
            readyPattern: "Now listening on:"
            actions:
              - label: Migrate DB
                command: dotnet
                args: ["ef", "database", "update"]
      - name: Frontend
        items:
          - id: web
            command: bun
            args: ["run", "dev"]
            cwd: ./apps/web
            port: 5173
            readyPattern: "Local:"
```

## Terminals (`terminals`)

Interactive PTY terminal tabs powered by `portable-pty` and `@xterm/xterm` with theme-synced palettes, fit/search/web-links addons, and preserved scrollback across tab switches.

- **Capabilities:** `pty`, `ui`, `plugins`
- **Commands:** `Terminals: Open New Shell`
- **Cross-plugin action:** `terminals:open` — lets other plugins open a preconfigured shell tab.

### Configuration

```yaml
plugins:
  terminals:
    defaultShell: /bin/zsh   # Optional override (e.g. pwsh, /bin/bash, /bin/zsh)
```

## Scripts (`scripts`)

Automatically discovers runnable tasks from `package.json`, `Makefile`, and `justfile` in your workspace, plus any custom commands you define.

- **Capabilities:** `process`, `fs`, `events`, `storage`, `ui`, `plugins`
- **Commands:** `Scripts: Rescan Workspace`, `Scripts: Stop All Running Scripts`
- **Cross-plugin action:** `scripts:run` — invokes a script by `id`.

### Configuration

```yaml
plugins:
  scripts:
    custom:
      - id: typecheck
        name: Workspace Typecheck
        description: Run TypeScript checks across all packages
        command: bun
        args: ["run", "typecheck"]
```

## Ports & Processes (`ports`)

Inspects listening local TCP ports, displays the owning process, lets you open endpoints in the browser, and stops stray processes cleanly. Contributes a live status bar indicator.

- **Capabilities:** `process`, `net`, `events`, `ui`, `plugins`
- **Commands:** `Ports: Refresh Listening Ports`
- **Cross-plugin action:** `ports:scan` — returns the latest scan result.

## Git (`git`)

Shows repository branch and working-tree status in the status bar and Home Hub, with branch switching, staging, diffs, and quick `fetch` / `pull` actions.

- **Capabilities:** `process`, `fs`, `events`, `ui`
- **Commands:** `Git: Refresh Status`, `Git: Fetch`, `Git: Pull`

## Docker (`docker`)

Manages local Docker containers and workspace Docker Compose stacks, including live logs and opening container shells via the Terminals plugin.

- **Capabilities:** `process`, `fs`, `ui`, `plugins`
- **Commands:** `Docker: Refresh Containers`, `Docker: Compose Up (-d)`, `Docker: Compose Down`

### Configuration

```yaml
plugins:
  docker:
    composeFile: ./docker-compose.yml   # Optional relative path
```
