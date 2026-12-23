import { createApp } from "vue";
import { createPinia } from "pinia";
import "@xterm/xterm/css/xterm.css";
import "./styles/themes.css";

import App from "./App.vue";
import { router } from "./router";
import { createAppRuntime, RUNTIME_KEY } from "./core/runtime";

import servicesPlugin from "@all-the-things/plugin-services";
import terminalsPlugin from "@all-the-things/plugin-terminals";
import dockerPlugin from "@all-the-things/plugin-docker";
import scriptsPlugin from "@all-the-things/plugin-scripts";
import portsPlugin from "@all-the-things/plugin-ports";
import gitPlugin from "@all-the-things/plugin-git";

async function bootstrap() {
  const app = createApp(App);
  app.use(createPinia());
  app.use(router);

  const runtime = await createAppRuntime([
    servicesPlugin,
    terminalsPlugin,
    dockerPlugin,
    scriptsPlugin,
    portsPlugin,
    gitPlugin,
  ]);
  app.provide(RUNTIME_KEY, runtime);
  app.mount("#app");
}

void bootstrap();
