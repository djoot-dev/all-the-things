# Themes & Shortcuts

## Built-in Themes

Theme switching updates a single `data-theme` attribute on `<html>`. Both the host shell, all Vue/declarative plugins, and active `xterm.js` terminal palettes automatically stay in sync.

| Theme ID | Character | Default? |
| --- | --- | --- |
| `sage` | Muted charcoal with soft sage green accent | Yes |
| `obsidian` | Warm dark stone with amber accent | No |
| `phosphor` | Cool dark slate with emerald terminal accent | No |
| `paper` | Warm light parchment with vermilion accent | No |
| `cobalt` | Deep graphite with bright cobalt blue accent | No |

### Semantic Design Tokens

All themes define the same semantic CSS custom properties (mapped to Tailwind CSS v4 utilities):

| CSS Variable | Tailwind Token | Purpose |
| --- | --- | --- |
| `--surface-base` | `bg-surface-base` | Primary canvas background |
| `--surface-elevated` | `bg-surface-elevated` | Cards, panels, modals |
| `--surface-hover` | `bg-surface-hover` | Interactive hover surface |
| `--border-subtle` | `border-border-subtle` | Subtle borders & dividers |
| `--text-primary` | `text-text-primary` | Primary foreground text |
| `--text-muted` | `text-text-muted` | Secondary labels & metadata |
| `--accent` / `--accent-fg` | `bg-accent` / `text-accent` | Active focus & primary actions |
| `--status-ok` | `text-status-ok` | Healthy / ready states |
| `--status-warn` | `text-status-warn` | Warnings / pending states |
| `--status-error` | `text-status-error` | Errors / stopped-with-error states |
| `--term-bg` / `--term-fg` / `--term-cursor` | `bg-term-bg` / `text-term-fg` | Terminal & log viewer surface |

## Command Palette

Every plugin can contribute commands via `manifest.contributes.commands` and bind handlers via `host.ui.registerCommand(id, handler)`. Commands appear in the shell's Command Palette alongside built-in navigation and workspace actions.

Plugins can also react to theme changes programmatically via `host.ui.getTheme()` and `host.ui.onThemeChange(cb)`.
