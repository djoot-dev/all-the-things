import { createRouter, createWebHashHistory } from "vue-router";
import HomeHub from "../shell/HomeHub.vue";
import PluginView from "../shell/PluginView.vue";

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", name: "home", component: HomeHub },
    { path: "/p/:pluginId/:subPath*", name: "plugin", component: PluginView },
  ],
});
