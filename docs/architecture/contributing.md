# Contributing

Contributions, bug fixes, and new plugin ideas are welcome.

## Development Workflow

```bash
bun install
bun run tauri:dev      # Full desktop app (Tauri + Vue 3)
bun run dev            # Frontend-only preview
bun run typecheck      # TypeScript 7 + @vue/content-mapper across all workspaces
bun run build          # Production desktop frontend build
bun run docs:dev       # Local VitePress docs server
bun run docs:build     # Regenerate TypeDoc API reference + build VitePress site
```

### Rust Checks

```bash
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
cargo clippy --manifest-path apps/desktop/src-tauri/Cargo.toml -- -D warnings
```

## Architectural Guardrails

Before opening a PR, check that your changes follow the project rules in `AGENTS.md`:

- Keep `apps/desktop/src/` and `apps/desktop/src-tauri/` **domain-agnostic**—new dev-tool integrations belong in plugins, not the core.
- Plugins may only import `@djoot-dev/all-the-things-sdk` and standard UI/utility dependencies—never host internals or other plugins.
- Use semantic CSS tokens (`bg-surface-base`, `text-text-primary`, etc.) rather than hardcoded colors so all five themes stay consistent.
- When changing exported types or functions in `packages/plugin-sdk/src/`, update their TSDoc comments and run `bun run docs:api` to refresh the generated API reference.

## Adding a Built-in Plugin

```bash
bun run new-plugin my-feature
```

Then register `@all-the-things/plugin-my-feature` in `apps/desktop/package.json` and `apps/desktop/src/main.ts`, run `bun install && bun run typecheck`, and document its configuration in [Built-in Plugins](/guide/built-in-plugins).
