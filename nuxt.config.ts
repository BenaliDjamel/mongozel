// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  css: ["~/assets/css/main.css"],
  modules: ["@nuxt/ui"],

  // The app is a database GUI whose every page depends on localStorage-held
  // connections, so server rendering could only ever produce skeletons.
  // Running as an SPA removes the whole hydration hazard class; the Nitro
  // API routes are unaffected.
  ssr: false,

  // Components are grouped into feature directories for humans; their names
  // stay flat because the filenames already carry the feature (DocumentCard,
  // AggregationStageCard). Without pathPrefix: false, Nuxt would derive
  // <DocumentsDocumentCard> from the directory. This entry replaces Nuxt's
  // default scan, so any future directory must be listed here too.
  components: [{ path: "~/components", pathPrefix: false }],

  // Dark-only app: color-mode switching is disabled outright and the dark
  // class is baked into the app shell's <html>, so Nuxt UI's dark tokens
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
