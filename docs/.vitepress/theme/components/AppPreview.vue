<script setup lang="ts">
import { ref } from "vue";

type ThemeId = "sage" | "obsidian" | "phosphor" | "paper" | "cobalt";
type PluginTab = "services" | "terminals" | "scripts" | "ports" | "git" | "docker";

const themes: { id: ThemeId; label: string; swatch: string; bg: string }[] = [
  { id: "sage", label: "Sage", swatch: "#7ea888", bg: "#181a18" },
  { id: "obsidian", label: "Obsidian", swatch: "#e09f24", bg: "#12110f" },
  { id: "phosphor", label: "Phosphor", swatch: "#2bb673", bg: "#111314" },
  { id: "paper", label: "Paper", swatch: "#d94e2a", bg: "#f1eee7" },
  { id: "cobalt", label: "Cobalt", swatch: "#3b82f6", bg: "#101214" },
];

const sidebarItems: { id: PluginTab; label: string; badge?: string }[] = [
  { id: "services", label: "Services", badge: "3/3" },
  { id: "terminals", label: "Terminals", badge: "2" },
  { id: "scripts", label: "Scripts" },
  { id: "ports", label: "Ports", badge: "4" },
  { id: "git", label: "Git", badge: "3" },
  { id: "docker", label: "Docker", badge: "2" },
];

const activeTheme = ref<ThemeId>("sage");
const activeTab = ref<PluginTab>("services");
</script>

<template>
  <div class="att-preview-wrap">
    <div class="att-theme-bar" role="group" aria-label="Preview app theme">
      <span class="att-theme-bar-label">Theme</span>
      <button
        v-for="t in themes"
        :key="t.id"
        type="button"
        class="att-theme-chip"
        :class="{ active: activeTheme === t.id }"
        :aria-pressed="activeTheme === t.id"
        @click="activeTheme = t.id"
      >
        <span class="att-theme-dot" :style="{ background: t.swatch, boxShadow: `0 0 0 2px ${t.bg}` }" />
        <span>{{ t.label }}</span>
      </button>
    </div>

    <div class="att-window" :data-att-theme="activeTheme">
      <!-- Title bar -->
      <div class="att-titlebar">
        <div class="att-window-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div class="att-titlebar-center">
          <span class="att-workspace-name">acme-platform</span>
          <span class="att-workspace-sep">/</span>
          <span class="att-workspace-branch">main</span>
        </div>
        <div class="att-cmd-hint">⌘K</div>
      </div>

      <!-- Body -->
      <div class="att-body">
        <!-- Sidebar -->
        <aside class="att-sidebar" aria-label="Plugins">
          <div class="att-sidebar-heading">Plugins</div>
          <button
            v-for="item in sidebarItems"
            :key="item.id"
            type="button"
            class="att-nav-item"
            :class="{ active: activeTab === item.id }"
            @click="activeTab = item.id"
          >
            <span class="att-nav-indicator" />
            <span class="att-nav-label">{{ item.label }}</span>
            <span v-if="item.badge" class="att-nav-badge">{{ item.badge }}</span>
          </button>
        </aside>

        <!-- Main pane -->
        <main class="att-main">
          <!-- Services -->
          <div v-if="activeTab === 'services'" class="att-pane">
            <div class="att-pane-header">
              <div>
                <div class="att-pane-title">Services</div>
                <div class="att-pane-sub">3 running · all-the-things.yaml</div>
              </div>
              <span class="att-pill ok">Healthy</span>
            </div>

            <div class="att-list">
              <div class="att-row">
                <span class="att-status-dot ok" />
                <div class="att-row-main">
                  <span class="att-row-name">api-gateway</span>
                  <span class="att-row-meta">dotnet run · :5000</span>
                </div>
                <span class="att-row-tag">Running</span>
              </div>
              <div class="att-row">
                <span class="att-status-dot ok" />
                <div class="att-row-main">
                  <span class="att-row-name">web-app</span>
                  <span class="att-row-meta">bun dev · :5173</span>
                </div>
                <span class="att-row-tag">Running</span>
              </div>
              <div class="att-row">
                <span class="att-status-dot warn" />
                <div class="att-row-main">
                  <span class="att-row-name">worker-jobs</span>
                  <span class="att-row-meta">bun run worker</span>
                </div>
                <span class="att-row-tag">Retrying</span>
              </div>
            </div>

            <div class="att-log-box">
              <div class="att-log-line"><span class="att-log-time">22:04:11</span> <span class="att-log-svc">api</span> Listening on http://localhost:5000</div>
              <div class="att-log-line"><span class="att-log-time">22:04:12</span> <span class="att-log-svc">web</span> VITE v6 ready in 184 ms</div>
              <div class="att-log-line"><span class="att-log-time">22:04:14</span> <span class="att-log-svc ok">api</span> GET /health 200 (2 ms)</div>
            </div>
          </div>

          <!-- Terminals -->
          <div v-else-if="activeTab === 'terminals'" class="att-pane">
            <div class="att-pane-header">
              <div>
                <div class="att-pane-title">Terminals</div>
                <div class="att-pane-sub">portable-pty · xterm.js · bounded scrollback</div>
              </div>
              <span class="att-pill">2 sessions</span>
            </div>
            <div class="att-log-box att-terminal-full">
              <div class="att-log-line"><span class="att-prompt">~/acme-platform</span> <span class="att-muted">$</span> bun test</div>
              <div class="att-log-line att-muted">bun test v1.2.4</div>
              <div class="att-log-line"><span class="att-ok-txt">✓</span> config loader merges local overrides [4ms]</div>
              <div class="att-log-line"><span class="att-ok-txt">✓</span> external plugin trust gate blocks unapproved caps [6ms]</div>
              <div class="att-log-line"><span class="att-ok-txt">✓</span> process tree cleanup tears down children [18ms]</div>
              <div class="att-log-line att-space"><span class="att-prompt">~/acme-platform</span> <span class="att-muted">$</span> <span class="att-cursor" /></div>
            </div>
          </div>

          <!-- Scripts -->
          <div v-else-if="activeTab === 'scripts'" class="att-pane">
            <div class="att-pane-header">
              <div>
                <div class="att-pane-title">Scripts</div>
                <div class="att-pane-sub">package.json · Makefile · justfile · custom</div>
              </div>
              <span class="att-pill">6 tasks</span>
            </div>
            <div class="att-list">
              <div class="att-row">
                <span class="att-row-main">
                  <span class="att-row-name">build</span>
                  <span class="att-row-meta">package.json · bun run build</span>
                </span>
                <span class="att-action-btn">Run</span>
              </div>
              <div class="att-row">
                <span class="att-row-main">
                  <span class="att-row-name">typecheck</span>
                  <span class="att-row-meta">package.json · tsc --noEmit</span>
                </span>
                <span class="att-action-btn">Run</span>
              </div>
              <div class="att-row">
                <span class="att-row-main">
                  <span class="att-row-name">db:migrate</span>
                  <span class="att-row-meta">justfile · migrate latest</span>
                </span>
                <span class="att-action-btn">Run</span>
              </div>
              <div class="att-row">
                <span class="att-row-main">
                  <span class="att-row-name">lint</span>
                  <span class="att-row-meta">Makefile · biome check .</span>
                </span>
                <span class="att-action-btn">Run</span>
              </div>
            </div>
          </div>

          <!-- Ports -->
          <div v-else-if="activeTab === 'ports'" class="att-pane">
            <div class="att-pane-header">
              <div>
                <div class="att-pane-title">Ports</div>
                <div class="att-pane-sub">Listening local TCP sockets</div>
              </div>
              <span class="att-pill">4 active</span>
            </div>
            <div class="att-list">
              <div class="att-row">
                <span class="att-port-num">:5000</span>
                <div class="att-row-main">
                  <span class="att-row-name">dotnet</span>
                  <span class="att-row-meta">PID 48210 · 127.0.0.1</span>
                </div>
                <span class="att-row-tag err">Kill</span>
              </div>
              <div class="att-row">
                <span class="att-port-num">:5173</span>
                <div class="att-row-main">
                  <span class="att-row-name">node (vite)</span>
                  <span class="att-row-meta">PID 48302 · localhost</span>
                </div>
                <span class="att-row-tag err">Kill</span>
              </div>
              <div class="att-row">
                <span class="att-port-num">:5432</span>
                <div class="att-row-main">
                  <span class="att-row-name">postgres</span>
                  <span class="att-row-meta">PID 11092 · 0.0.0.0</span>
                </div>
                <span class="att-row-tag">System</span>
              </div>
              <div class="att-row">
                <span class="att-port-num">:6379</span>
                <div class="att-row-main">
                  <span class="att-row-name">redis-server</span>
                  <span class="att-row-meta">PID 11405 · 127.0.0.1</span>
                </div>
                <span class="att-row-tag">System</span>
              </div>
            </div>
          </div>

          <!-- Git -->
          <div v-else-if="activeTab === 'git'" class="att-pane">
            <div class="att-pane-header">
              <div>
                <div class="att-pane-title">Git</div>
                <div class="att-pane-sub">feat/plugin-trust · 3 changed files</div>
              </div>
              <span class="att-pill ok">↑ 2 ahead</span>
            </div>
            <div class="att-list">
              <div class="att-row">
                <span class="att-git-badge mod">M</span>
                <div class="att-row-main">
                  <span class="att-row-name">apps/desktop/src/core/plugin-trust.ts</span>
                </div>
                <span class="att-row-meta">+24 -6</span>
              </div>
              <div class="att-row">
                <span class="att-git-badge add">A</span>
                <div class="att-row-main">
                  <span class="att-row-name">plugins/docker/src/compose.ts</span>
                </div>
                <span class="att-row-meta">+92</span>
              </div>
              <div class="att-row">
                <span class="att-git-badge mod">M</span>
                <div class="att-row-main">
                  <span class="att-row-name">all-the-things.yaml</span>
                </div>
                <span class="att-row-meta">+8 -2</span>
              </div>
            </div>
            <div class="att-log-box">
              <div class="att-log-line"><span class="att-diff-add">+ const fingerprint = hashCapabilities(manifest.capabilities);</span></div>
              <div class="att-log-line"><span class="att-diff-rem">- const approved = store.get(manifest.id);</span></div>
              <div class="att-log-line"><span class="att-diff-add">+ const approved = store.get(`${manifest.id}:${fingerprint}`);</span></div>
            </div>
          </div>

          <!-- Docker -->
          <div v-else-if="activeTab === 'docker'" class="att-pane">
            <div class="att-pane-header">
              <div>
                <div class="att-pane-title">Docker</div>
                <div class="att-pane-sub">Compose stack · docker-compose.yml</div>
              </div>
              <span class="att-pill ok">2 up</span>
            </div>
            <div class="att-list">
              <div class="att-row">
                <span class="att-status-dot ok" />
                <div class="att-row-main">
                  <span class="att-row-name">acme-postgres-1</span>
                  <span class="att-row-meta">postgres:16-alpine · 5432→5432</span>
                </div>
                <span class="att-row-tag">Logs · Shell</span>
              </div>
              <div class="att-row">
                <span class="att-status-dot ok" />
                <div class="att-row-main">
                  <span class="att-row-name">acme-redis-1</span>
                  <span class="att-row-meta">redis:7-alpine · 6379→6379</span>
                </div>
                <span class="att-row-tag">Logs · Shell</span>
              </div>
            </div>
          </div>
        </main>
      </div>

      <!-- Status bar -->
      <div class="att-statusbar">
        <span><span class="att-status-dot ok inline" /> 3 services</span>
        <span>6 plugins active</span>
        <span class="att-statusbar-right">v0.3.0 · {{ activeTheme }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.att-preview-wrap {
  width: 100%;
  max-width: 980px;
  margin: 0 auto;
}

.att-theme-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 16px;
}

.att-theme-bar-label {
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--vp-c-text-3);
  margin-right: 4px;
}

.att-theme-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 9999px;
  font-size: 12.5px;
  font-weight: 500;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease, background 140ms ease;
}

.att-theme-chip:hover {
  color: var(--vp-c-text-1);
  border-color: var(--vp-c-brand-1);
}

.att-theme-chip.active {
  color: var(--vp-c-text-1);
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.att-theme-dot {
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  flex-shrink: 0;
}

/* Exact semantic palettes matching apps/desktop/src/styles/themes.css */
.att-window[data-att-theme="sage"] {
  --s-base: #181a18;
  --s-elevated: #202320;
  --s-hover: #292d29;
  --s-border: #343934;
  --s-text: #e9e7df;
  --s-muted: #959990;
  --s-accent: #7ea888;
  --s-accent-fg: #111511;
  --s-ok: #7ea888;
  --s-warn: #d4a359;
  --s-err: #e06c65;
  --s-term: #121412;
  --s-term-fg: #e9e7df;
}

.att-window[data-att-theme="obsidian"] {
  --s-base: #12110f;
  --s-elevated: #1a1815;
  --s-hover: #25221d;
  --s-border: #302c25;
  --s-text: #ece7dc;
  --s-muted: #968f82;
  --s-accent: #e09f24;
  --s-accent-fg: #16120b;
  --s-ok: #4ade80;
  --s-warn: #f59e0b;
  --s-err: #ef4444;
  --s-term: #0c0b09;
  --s-term-fg: #ece7dc;
}

.att-window[data-att-theme="phosphor"] {
  --s-base: #111314;
  --s-elevated: #181b1c;
  --s-hover: #222628;
  --s-border: #2b3033;
  --s-text: #e6e8e6;
  --s-muted: #8b9396;
  --s-accent: #2bb673;
  --s-accent-fg: #09150f;
  --s-ok: #34d399;
  --s-warn: #e09f24;
  --s-err: #ef4444;
  --s-term: #0c0e0f;
  --s-term-fg: #e6e8e6;
}

.att-window[data-att-theme="paper"] {
  --s-base: #f1eee7;
  --s-elevated: #fbfaf6;
  --s-hover: #e6e2d8;
  --s-border: #d4cfc3;
  --s-text: #1a1917;
  --s-muted: #666159;
  --s-accent: #d94e2a;
  --s-accent-fg: #ffffff;
  --s-ok: #1e8a52;
  --s-warn: #b87612;
  --s-err: #c8332b;
  --s-term: #1c1b18;
  --s-term-fg: #f1eee7;
}

.att-window[data-att-theme="cobalt"] {
  --s-base: #101214;
  --s-elevated: #171a1e;
  --s-hover: #20242a;
  --s-border: #2a3038;
  --s-text: #e7eaee;
  --s-muted: #89929e;
  --s-accent: #3b82f6;
  --s-accent-fg: #ffffff;
  --s-ok: #22c55e;
  --s-warn: #eab308;
  --s-err: #ef4444;
  --s-term: #0b0d0f;
  --s-term-fg: #e7eaee;
}

.att-window {
  border-radius: 14px;
  border: 1px solid var(--s-border);
  background: var(--s-base);
  color: var(--s-text);
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.28), 0 4px 14px rgba(0, 0, 0, 0.14);
  transition: background 180ms ease, color 180ms ease, border-color 180ms ease;
  font-family: var(--vp-font-family-base);
}

.att-titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: var(--s-elevated);
  border-bottom: 1px solid var(--s-border);
  font-size: 12px;
}

.att-window-dots {
  display: flex;
  gap: 6px;
}

.att-window-dots span {
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  background: var(--s-border);
}

.att-titlebar-center {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--s-muted);
}

.att-workspace-name {
  color: var(--s-text);
  font-weight: 600;
}

.att-workspace-branch {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  color: var(--s-accent);
}

.att-cmd-hint {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px solid var(--s-border);
  color: var(--s-muted);
}

.att-body {
  display: grid;
  grid-template-columns: 184px 1fr;
  min-height: 310px;
}

.att-sidebar {
  background: var(--s-elevated);
  border-right: 1px solid var(--s-border);
  padding: 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.att-sidebar-heading {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--s-muted);
  padding: 4px 10px 8px;
}

.att-nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  font-size: 13px;
  color: var(--s-muted);
  background: transparent;
  border: none;
  cursor: pointer;
  text-align: left;
  transition: background 120ms ease, color 120ms ease;
}

.att-nav-item:hover {
  background: var(--s-hover);
  color: var(--s-text);
}

.att-nav-item.active {
  background: var(--s-hover);
  color: var(--s-text);
  font-weight: 500;
}

.att-nav-indicator {
  width: 3px;
  height: 14px;
  border-radius: 9999px;
  background: transparent;
}

.att-nav-item.active .att-nav-indicator {
  background: var(--s-accent);
}

.att-nav-label {
  flex: 1;
}

.att-nav-badge {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  color: var(--s-muted);
  padding: 1px 6px;
  border-radius: 9999px;
  background: var(--s-base);
}

.att-main {
  padding: 18px 20px;
  min-width: 0;
}

.att-pane-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.att-pane-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--s-text);
  line-height: 1.2;
}

.att-pane-sub {
  font-size: 12px;
  color: var(--s-muted);
  margin-top: 3px;
}

.att-pill {
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 9999px;
  background: var(--s-elevated);
  border: 1px solid var(--s-border);
  color: var(--s-muted);
  white-space: nowrap;
}

.att-pill.ok {
  color: var(--s-ok);
  border-color: color-mix(in srgb, var(--s-ok) 40%, transparent);
  background: color-mix(in srgb, var(--s-ok) 12%, transparent);
}

.att-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}

.att-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 8px;
  border: 1px solid var(--s-border);
  background: var(--s-elevated);
}

.att-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.att-row-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--s-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.att-row-meta {
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  color: var(--s-muted);
}

.att-row-tag {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--s-muted);
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--s-base);
  border: 1px solid var(--s-border);
}

.att-row-tag.err {
  color: var(--s-err);
}

.att-action-btn {
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 6px;
  background: var(--s-accent);
  color: var(--s-accent-fg);
}

.att-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.att-status-dot.inline {
  display: inline-block;
  margin-right: 5px;
}

.att-status-dot.ok {
  background: var(--s-ok);
}

.att-status-dot.warn {
  background: var(--s-warn);
}

.att-port-num {
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--s-accent);
  min-width: 48px;
}

.att-git-badge {
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  font-weight: 700;
  width: 20px;
  height: 20px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.att-git-badge.mod {
  color: var(--s-warn);
  background: color-mix(in srgb, var(--s-warn) 14%, transparent);
}

.att-git-badge.add {
  color: var(--s-ok);
  background: color-mix(in srgb, var(--s-ok) 14%, transparent);
}

.att-log-box {
  background: var(--s-term);
  color: var(--s-term-fg);
  border: 1px solid var(--s-border);
  border-radius: 8px;
  padding: 10px 12px;
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  line-height: 1.65;
  overflow-x: auto;
}

.att-terminal-full {
  min-height: 224px;
}

.att-log-line {
  white-space: nowrap;
}

.att-log-time {
  opacity: 0.45;
  margin-right: 8px;
}

.att-log-svc {
  color: var(--s-accent);
  font-weight: 600;
  margin-right: 8px;
}

.att-log-svc.ok,
.att-ok-txt,
.att-diff-add {
  color: var(--s-ok);
}

.att-diff-rem {
  color: var(--s-err);
}

.att-prompt {
  color: var(--s-accent);
  font-weight: 600;
}

.att-muted {
  opacity: 0.55;
}

.att-space {
  margin-top: 8px;
}

.att-cursor {
  display: inline-block;
  width: 7px;
  height: 13px;
  background: var(--s-accent);
  vertical-align: -2px;
}

.att-statusbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 6px 14px;
  background: var(--s-elevated);
  border-top: 1px solid var(--s-border);
  font-size: 11.5px;
  color: var(--s-muted);
}

.att-statusbar-right {
  margin-left: auto;
  font-family: var(--vp-font-family-mono);
}

@media (max-width: 680px) {
  .att-body {
    grid-template-columns: 1fr;
  }

  .att-sidebar {
    flex-direction: row;
    overflow-x: auto;
    border-right: none;
    border-bottom: 1px solid var(--s-border);
    padding: 8px;
  }

  .att-sidebar-heading,
  .att-nav-indicator,
  .att-nav-badge {
    display: none;
  }

  .att-nav-item {
    white-space: nowrap;
    padding: 6px 10px;
  }

  .att-main {
    padding: 14px;
  }
}
</style>
