<script setup lang="ts">
import { withBase } from "vitepress";
import { onMounted, ref } from "vue";
import AppPreview from "./AppPreview.vue";

const releasesUrl = "https://github.com/djoot-dev/all-the-things/releases/latest";
const repoUrl = "https://github.com/djoot-dev/all-the-things";

const detectedOs = ref("Desktop");

onMounted(() => {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) detectedOs.value = "macOS";
  else if (ua.includes("win")) detectedOs.value = "Windows";
  else if (ua.includes("linux")) detectedOs.value = "Linux";
});

const plugins = [
  {
    name: "Services",
    desc: "Run grouped dev servers and launchSettings.json profiles with inline logs and restart controls.",
    badge: "Built-in",
  },
  {
    name: "Terminals",
    desc: "Real PTY shells powered by portable-pty and xterm.js with search, clickable links, and scrollback.",
    badge: "Built-in",
  },
  {
    name: "Scripts",
    desc: "Find and run tasks from package.json, Makefile, justfile, or custom YAML entries.",
    badge: "Built-in",
  },
  {
    name: "Ports",
    desc: "See which local TCP ports are open, check the owning PID, and stop stuck processes.",
    badge: "Built-in",
  },
  {
    name: "Git",
    desc: "View status, switch branches, stage files, and inspect diffs without leaving the app.",
    badge: "Built-in",
  },
  {
    name: "Docker",
    desc: "Start and stop containers or Compose stacks, read logs, and open container shells.",
    badge: "Built-in",
  },
];

const pillars = [
  {
    title: "Plugin-First",
    detail:
      "All 6 built-in tools use the same @djoot-dev/all-the-things-sdk package as external plugins. Errors stay isolated to the plugin that threw them.",
  },
  {
    title: "Local Workspace Plugins",
    detail:
      "Put a manifest.json and index.js in .all-the-things/plugins/ to add cards, commands, or views with hot reload and no build step.",
  },
  {
    title: "Cross-Platform Process Cleanup",
    detail:
      "The Rust backend uses Windows Job Objects and Unix process groups so spawned servers and sidecars actually stop when you close them.",
  },
  {
    title: "Permission Prompts",
    detail:
      "External plugins ask before using process, pty, sidecar, fs, net, or secrets APIs, keyed by plugin path and capability hash.",
  },
];

const platforms = [
  {
    name: "macOS",
    arch: "Apple Silicon (arm64)",
    note: "Native PTY support and login shell PATH loading.",
    href: releasesUrl,
  },
  {
    name: "Windows",
    arch: "x64 Installer",
    note: "ConPTY terminals and Job Object process cleanup.",
    href: releasesUrl,
  },
  {
    name: "Linux",
    arch: "AppImage / deb",
    note: "WebKitGTK runtime and Unix process groups.",
    href: releasesUrl,
  },
];
</script>

<template>
  <div class="lp-root">
    <!-- Hero -->
    <section class="lp-hero">
      <div class="lp-hero-inner">
        <a :href="releasesUrl" target="_blank" rel="noopener" class="lp-pill-link">
          <span class="lp-pill-dot" />
          <span>v0.3.0 available</span>
          <span class="lp-pill-arrow" aria-hidden="true">→</span>
        </a>

        <h1 class="lp-title">
          One desktop hub for
          <span class="lp-title-accent">all the things</span>
          you run locally.
        </h1>

        <p class="lp-tagline">
          Services, PTY terminals, scripts, ports, Git, Docker, and workspace plugins in a single
          Tauri v2 + Vue 3 desktop app.
        </p>

        <div class="lp-cta-row">
          <a :href="releasesUrl" target="_blank" rel="noopener" class="lp-btn lp-btn-primary">
            Download for {{ detectedOs }}
          </a>
          <a :href="withBase('/guide/getting-started')" class="lp-btn lp-btn-secondary">
            Read the Guide
          </a>
          <a :href="repoUrl" target="_blank" rel="noopener" class="lp-btn lp-btn-ghost">
            GitHub ↗
          </a>
        </div>

        <p class="lp-hero-meta">
          Open source · macOS (arm64), Windows, Linux · Built with Tauri v2, Rust, Vue 3 &amp; TypeScript
        </p>
      </div>
    </section>

    <!-- Interactive App Preview -->
    <section class="lp-section lp-preview-section">
      <AppPreview />
    </section>

    <!-- Pillars -->
    <section class="lp-section">
      <div class="lp-pillars">
        <div v-for="p in pillars" :key="p.title" class="lp-pillar">
          <h3 class="lp-pillar-title">{{ p.title }}</h3>
          <p class="lp-pillar-desc">{{ p.detail }}</p>
        </div>
      </div>
    </section>

    <!-- Built-in Plugins -->
    <section class="lp-section">
      <div class="lp-section-head">
        <span class="lp-eyebrow">Built-in Plugins</span>
        <h2 class="lp-h2">Included plugins</h2>
        <p class="lp-sub">
          Six tools built on the same SDK you use for custom plugins.
        </p>
      </div>

      <div class="lp-grid-3">
        <a
          v-for="plugin in plugins"
          :key="plugin.name"
          :href="withBase('/guide/built-in-plugins')"
          class="lp-card"
        >
          <div class="lp-card-top">
            <h3 class="lp-card-title">{{ plugin.name }}</h3>
            <span class="lp-card-badge">{{ plugin.badge }}</span>
          </div>
          <p class="lp-card-desc">{{ plugin.desc }}</p>
        </a>
      </div>
    </section>

    <!-- Workspace as Code -->
    <section class="lp-section lp-split">
      <div class="lp-split-copy">
        <span class="lp-eyebrow">Configuration</span>
        <h2 class="lp-h2">Shared config with local overrides</h2>
        <p class="lp-sub">
          Check in <code>all-the-things.yaml</code> for the team and put personal tweaks in
          gitignored <code>all-the-things.local.yaml</code>.
        </p>
        <ul class="lp-checklist">
          <li><code>.env</code> loading via <code>workspace.envFiles</code></li>
          <li><code>&#36;&#123;workspaceRoot&#125;</code>, <code>&#36;&#123;home&#125;</code>, and <code>&#36;&#123;env:VAR&#125;</code> interpolation</li>
          <li>Per-OS <code>$platform</code> overrides for cross-platform teams</li>
          <li>Auto-generated <code>.all-the-things/schema.json</code> for editor autocomplete</li>
        </ul>
        <a :href="withBase('/guide/configuration')" class="lp-text-link">
          Explore configuration →
        </a>
      </div>

      <div class="lp-code-card">
        <div class="lp-code-head">all-the-things.yaml</div>
        <slot name="yaml-snippet" />
      </div>
    </section>

    <!-- Plugin SDK -->
    <section class="lp-section lp-split lp-split-reverse">
      <div class="lp-code-card">
        <div class="lp-code-head">plugins/hello-workspace/index.ts</div>
        <slot name="sdk-snippet" />
      </div>

      <div class="lp-split-copy">
        <span class="lp-eyebrow">Plugin SDK</span>
        <h2 class="lp-h2">Write plugins for your repo</h2>
        <p class="lp-sub">
          Add declarative cards with no build step, write Vue 3 views that follow the active theme,
          or attach a JSON-RPC stdio sidecar.
        </p>
        <div class="lp-inline-cmd">
          <code>bun add @djoot-dev/all-the-things-sdk</code>
        </div>
        <div class="lp-link-row">
          <a :href="withBase('/sdk/overview')" class="lp-text-link">Plugin SDK Guide →</a>
          <a :href="withBase('/api/')" class="lp-text-link">API Reference →</a>
        </div>
      </div>
    </section>

    <!-- Downloads -->
    <section id="download" class="lp-section lp-download-section">
      <div class="lp-section-head">
        <span class="lp-eyebrow">Download</span>
        <h2 class="lp-h2">macOS, Windows, and Linux</h2>
        <p class="lp-sub">
          Get the latest build from GitHub Releases, or run it from source.
        </p>
      </div>

      <div class="lp-grid-3">
        <a
          v-for="p in platforms"
          :key="p.name"
          :href="p.href"
          target="_blank"
          rel="noopener"
          class="lp-card lp-download-card"
        >
          <div class="lp-card-top">
            <h3 class="lp-card-title">{{ p.name }}</h3>
            <span class="lp-card-badge">{{ p.arch }}</span>
          </div>
          <p class="lp-card-desc">{{ p.note }}</p>
          <span class="lp-download-cta">Download latest →</span>
        </a>
      </div>

      <div class="lp-source-box">
        <span class="lp-source-label">Or run from source</span>
        <code>git clone https://github.com/djoot-dev/all-the-things.git &amp;&amp; cd all-the-things &amp;&amp; bun install &amp;&amp; bun run tauri:dev</code>
      </div>
    </section>
  </div>
</template>

<style scoped>
.lp-root {
  max-width: 1120px;
  margin: 0 auto;
  padding: 0 24px 88px;
}

.lp-hero {
  padding: 72px 0 44px;
  text-align: center;
}

.lp-hero-inner {
  max-width: 740px;
  margin: 0 auto;
}

.lp-pill-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 14px;
  border-radius: 9999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  margin-bottom: 24px;
  transition: border-color 140ms ease, color 140ms ease;
}

.lp-pill-link:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-text-1);
}

.lp-pill-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--vp-c-brand-1);
}

.lp-title {
  font-size: clamp(2.4rem, 5vw, 3.6rem);
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.03em;
  color: var(--vp-c-text-1);
  margin: 0;
}

.lp-title-accent {
  color: var(--vp-c-brand-1);
}

.lp-tagline {
  font-size: clamp(1.05rem, 2vw, 1.2rem);
  line-height: 1.6;
  color: var(--vp-c-text-2);
  margin: 22px auto 30px;
  max-width: 610px;
}

.lp-cta-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.lp-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 11px 22px;
  border-radius: 9px;
  font-size: 14.5px;
  font-weight: 600;
  text-decoration: none;
  transition: transform 120ms ease, background 140ms ease, border-color 140ms ease;
}

.lp-btn:hover {
  transform: translateY(-1px);
}

.lp-btn-primary {
  background: var(--vp-c-brand-1);
  color: #111511;
}

.lp-btn-primary:hover {
  background: var(--vp-c-brand-2);
}

.lp-btn-secondary {
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
}

.lp-btn-secondary:hover {
  border-color: var(--vp-c-brand-1);
}

.lp-btn-ghost {
  color: var(--vp-c-text-2);
}

.lp-btn-ghost:hover {
  color: var(--vp-c-text-1);
}

.lp-hero-meta {
  margin-top: 22px;
  font-size: 12.5px;
  color: var(--vp-c-text-3);
}

.lp-section {
  margin-top: 84px;
}

.lp-preview-section {
  margin-top: 24px;
}

.lp-pillars {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
  padding-top: 28px;
  border-top: 1px solid var(--vp-c-divider);
}

.lp-pillar-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  margin: 0 0 6px;
}

.lp-pillar-desc {
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--vp-c-text-2);
  margin: 0;
}

.lp-section-head {
  text-align: center;
  max-width: 620px;
  margin: 0 auto 36px;
}

.lp-eyebrow {
  display: inline-block;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--vp-c-brand-1);
  margin-bottom: 10px;
}

.lp-h2 {
  font-size: clamp(1.65rem, 3vw, 2.15rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
  color: var(--vp-c-text-1);
  margin: 0 0 12px;
  border: none;
  padding: 0;
}

.lp-sub {
  font-size: 15.5px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
  margin: 0;
}

.lp-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.lp-card {
  display: flex;
  flex-direction: column;
  padding: 20px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  text-decoration: none;
  transition: border-color 140ms ease, transform 140ms ease;
}

.lp-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-2px);
}

.lp-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.lp-card-title {
  font-size: 15.5px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  margin: 0;
}

.lp-card-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 9999px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.lp-card-desc {
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--vp-c-text-2);
  margin: 0;
}

.lp-split {
  display: grid;
  grid-template-columns: 1fr 1.05fr;
  gap: 36px;
  align-items: center;
}

.lp-split-copy .lp-h2,
.lp-split-copy .lp-sub {
  text-align: left;
}

.lp-checklist {
  list-style: none;
  padding: 0;
  margin: 20px 0 22px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 14px;
  color: var(--vp-c-text-2);
}

.lp-checklist li::before {
  content: "✓";
  color: var(--vp-c-brand-1);
  font-weight: 700;
  margin-right: 9px;
}

.lp-inline-cmd {
  margin: 20px 0 18px;
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  color: var(--vp-c-text-1);
}

.lp-link-row {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
}

.lp-text-link {
  font-size: 14px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
  text-decoration: none;
}

.lp-text-link:hover {
  text-decoration: underline;
}

.lp-code-card {
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-code-block-bg);
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12);
}

.lp-code-head {
  padding: 9px 14px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
}

.lp-code-card :deep(div[class*="language-"]) {
  margin: 0;
  border-radius: 0;
  background: var(--vp-code-block-bg);
}

.lp-code-card :deep(pre) {
  margin: 0;
  padding: 16px;
}

.lp-code-card :deep(code) {
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
  line-height: 1.65;
}

.lp-code-card :deep(.lang) {
  display: none;
}

.lp-download-card {
  justify-content: space-between;
}

.lp-download-cta {
  margin-top: 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
}

.lp-source-box {
  margin-top: 20px;
  padding: 14px 18px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
}

.lp-source-label {
  font-weight: 600;
  color: var(--vp-c-text-1);
  white-space: nowrap;
}

.lp-source-box code {
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-2);
  word-break: break-word;
}

@media (max-width: 960px) {
  .lp-pillars {
    grid-template-columns: repeat(2, 1fr);
  }

  .lp-grid-3 {
    grid-template-columns: repeat(2, 1fr);
  }

  .lp-split {
    grid-template-columns: 1fr;
  }

  .lp-split-reverse .lp-code-card {
    order: 2;
  }
}

@media (max-width: 640px) {
  .lp-root {
    padding: 0 16px 64px;
  }

  .lp-hero {
    padding: 44px 0 32px;
  }

  .lp-pillars,
  .lp-grid-3 {
    grid-template-columns: 1fr;
  }
}
</style>
