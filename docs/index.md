---
layout: page
title: All the Things | Desktop Dev Hub
titleTemplate: false
sidebar: false
aside: false
outline: false
pageClass: att-landing-page
footer: true
---

<ProductLanding>
  <template #yaml-snippet>

```yaml
workspace:
  name: acme-platform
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

plugins:
  services:
    groups:
      - name: Core
        services:
          - id: api
            command: dotnet run --project src/Api
            $platform:
              windows:
                command: dotnet run --project src\Api
          - id: web
            command: bun run dev
            cwd: ${workspaceRoot}/apps/web
```

  </template>

  <template #sdk-snippet>

```ts
import { definePlugin } from "@djoot-dev/all-the-things-sdk";

export default definePlugin({
  manifest: {
    id: "hello-workspace",
    name: "Hello Workspace",
    version: "0.1.0",
    capabilities: ["events", "ui"],
  },
  activate(host) {
    host.ui.setHomeCard({
      title: "Team Links",
      badge: { label: "Ready", tone: "ok" },
      items: [{ label: "API Docs", value: "localhost:5000/docs" }],
    });
  },
});
```

  </template>
</ProductLanding>
