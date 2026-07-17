// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  css: ["~/assets/css/main.css"],
  modules: ["@nuxt/ui"],

  // Dark-only app: color-mode switching is disabled outright and the dark
  // class is baked into the server-rendered <html>, so Nuxt UI's dark tokens
  // always apply and there is no light theme to maintain.
  ui: {
    colorMode: false,
  },
  app: {
    head: {
      htmlAttrs: { class: "dark" },
    },
  },
});
