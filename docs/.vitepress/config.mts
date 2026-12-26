import { defineConfig } from "vitepress";
import typedocSidebar from "../api/typedoc-sidebar.json";

export default defineConfig({
  title: "All the Things",
  description: "Modular, cross-platform desktop dev hub built with Tauri v2, Vue 3, and TypeScript.",
  base: process.env.DOCS_BASE ?? "/all-the-things/",
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/all-the-things/favicon.svg" }],
    ["meta", { name: "theme-color", content: "#181a18" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: "All the Things | Desktop Dev Hub" }],
    [
      "meta",
      {
        property: "og:description",
        content:
          "Services, terminals, scripts, ports, Git, Docker, and workspace plugins in one Tauri v2 + Vue 3 desktop app.",
      },
    ],
  ],

  themeConfig: {
    siteTitle: "All the Things",
    logo: "/logo.svg",
    search: {
      provider: "local",
    },

    nav: [
      { text: "Guide", link: "/guide/getting-started", activeMatch: "^/guide/" },
      { text: "Plugin SDK", link: "/sdk/overview", activeMatch: "^/sdk/" },
      { text: "API Reference", link: "/api/", activeMatch: "^/api/" },
      { text: "Architecture", link: "/architecture/overview", activeMatch: "^/architecture/" },
      { text: "Releases", link: "https://github.com/djoot-dev/all-the-things/releases/latest" },
    ],

    sidebar: {
      "/guide/": [
        {
          text: "User Guide",
          items: [
            { text: "Getting Started", link: "/guide/getting-started" },
            { text: "Workspace Configuration", link: "/guide/configuration" },
            { text: "Built-in Plugins", link: "/guide/built-in-plugins" },
            { text: "External Plugins & Trust", link: "/guide/external-plugins" },
            { text: "Themes & Shortcuts", link: "/guide/themes-and-shortcuts" },
          ],
        },
      ],

      "/sdk/": [
        {
          text: "Plugin SDK Guide",
          items: [
            { text: "Overview", link: "/sdk/overview" },
            { text: "Quick Start", link: "/sdk/getting-started" },
            { text: "Declarative UI", link: "/sdk/declarative-ui" },
            { text: "Vue 3 Plugins & Theming", link: "/sdk/vue-plugins" },
            { text: "Host Capabilities", link: "/sdk/host-capabilities" },
            { text: "Sidecar Backends", link: "/sdk/sidecars" },
            { text: "Testing Plugins", link: "/sdk/testing" },
          ],
        },
        {
          text: "Reference",
          items: [{ text: "SDK API Reference", link: "/api/" }],
        },
      ],

      "/api/": [
        {
          text: "@djoot-dev/all-the-things-sdk",
          items: [{ text: "Overview", link: "/api/" }, ...typedocSidebar],
        },
      ],

      "/architecture/": [
        {
          text: "Architecture & Contributing",
          items: [
            { text: "Architecture Overview", link: "/architecture/overview" },
            { text: "Process & PTY Engine", link: "/architecture/process-and-pty" },
            { text: "Contributing", link: "/architecture/contributing" },
          ],
        },
      ],
    },

    socialLinks: [
      { icon: "github", link: "https://github.com/djoot-dev/all-the-things" },
    ],

    editLink: {
      pattern: "https://github.com/djoot-dev/all-the-things/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },

    footer: {
      message: "Built with Tauri v2, Vue 3, and TypeScript.",
      copyright: "All the Things",
    },
  },
});
