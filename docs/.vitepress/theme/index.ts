import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import ProductLanding from "./components/ProductLanding.vue";
import "./custom.css";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("ProductLanding", ProductLanding);
  },
} satisfies Theme;
