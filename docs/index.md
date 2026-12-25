---
layout: home

hero:
  name: All the Things
  text: Modular Desktop Dev Hub
  tagline: Services, interactive PTY terminals, scripts, ports, Git, Docker, and your own workspace plugins—in one themeable Tauri v2 + Vue 3 hub.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: Plugin SDK
      link: /sdk/overview
    - theme: alt
      text: API Reference
      link: /api/

features:
  - title: Plugin-First Architecture
    details: Every feature—including Services, Terminals, Scripts, Ports, Git, and Docker—is built on the public @djoot-dev/all-the-things-sdk contract.
  - title: Zero-Build Workspace Plugins
    details: Drop a manifest.json and index.js into .all-the-things/plugins/ for instant hot-reloading cards, commands, and full views—no rebuild required.
  - title: Domain-Agnostic Rust Core
    details: Reliable cross-platform process trees (Windows Job Objects, Unix process groups) and real portable-pty terminals with bounded scrollback.
  - title: Workspace-as-Code
    details: Commit all-the-things.yaml with environment interpolation and $platform overrides, plus gitignored all-the-things.local.yaml for personal tweaks.
---
