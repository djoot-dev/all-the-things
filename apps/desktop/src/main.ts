import { createApp } from "vue";
import { createPinia } from "pinia";
import "@xterm/xterm/css/xterm.css";
import "./styles/themes.css";

import App from "./App.vue";
import { router } from "./router";
import { createAppRuntime, RUNTIME_KEY } from "./core/runtime";

import servicesPlugin from "@all-the-things/plugin-services";
import terminalsPlugin from "@all-the-things/plugin-terminals";
import scriptProxyPlugin from "@all-the-things/plugin-script-proxy";

async function bootstrap() {
  const app = createApp(App);
  app.use(createPinia());
  app.use(router);

  const runtime = await createAppRuntime([
    servicesPlugin,
    terminalsPlugin,
    scriptProxyPlugin,
  ]);
  app.provide(RUNTIME_KEY, runtime);
  app.mount("#app");
}

void bootstrap();
