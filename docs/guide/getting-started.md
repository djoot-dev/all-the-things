# Getting Started

**All the Things** is a modular, cross-platform desktop dev hub built with **Tauri v2**, **Vue 3**, and **TypeScript**. Instead of juggling separate terminal tabs for services, scripts, interactive shells, Docker stacks, and Git, it brings them into a single workspace-driven hub.

## Prerequisites

To build and run from source, install:

- **Bun** (package manager & script runner)
- **Node.js** 22+
- **Rust** (stable toolchain)
- Platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/) (Xcode Command Line Tools on macOS, WebView2/MSVC on Windows, WebKitGTK + libappindicator on Linux)

## Running Locally

```bash
git clone https://github.com/djoot-dev/all-the-things.git
cd all-the-things
bun install
bun run tauri:dev
```

### Useful Workspace Commands

| Command | Description |
| --- | --- |
| `bun run tauri:dev` | Run the full Tauri desktop app in development mode |
| `bun run dev` | Run the Vue 3 frontend shell only (fast UI preview) |
| `bun run test` | Build the SDK and run the Bun test suite |
| `bun run typecheck` | Typecheck all workspaces (`@all-the-things/*`) |
| `bun run build` | Build the SDK and desktop frontend bundle |
| `bun run new-plugin <name>` | Scaffold a new built-in or workspace plugin |
| `bun run docs:dev` | Start the local VitePress documentation server |

## Opening a Workspace

On first launch, the onboarding wizard helps you pick a workspace folder and configure defaults. You can also switch or open folders at any time:

1. Open a folder from the workspace switcher.
2. Add an `all-the-things.yaml` at the root of your repository to declare enabled plugins, services, custom scripts, or Compose files.
3. Keep personal overrides in `all-the-things.local.yaml` (gitignored) and secrets in `.env.local` or **Settings → Workspace → Keychain Secrets**.
4. Browse and install community or team plugins from **Add Plugin → Directory**.

## Next Steps

- Configure your repository in [Workspace Configuration](/guide/configuration)
- Explore the [Built-in Plugins](/guide/built-in-plugins)
- Build your first custom tool with the [Plugin SDK](/sdk/overview)
