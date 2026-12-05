// Composition harness: proves the layer composes in a host, with Theme
// Manager as a peer. Not published.
export default defineNuxtConfig({
  extends: ['..', '@nuxt-layers/theme-manager', '@nuxt-layers/ui'],
  // Nuxt's serial builders add the legacy option after assembling Vite configuration.
  // Vite's mutable config hook runs before resolution and deprecation diagnostics.
  vite: {
    plugins: [{
      name: 'test-host-css-sourcemap-compatibility',
      enforce: 'pre',
      config(config) {
        const legacy = config.css?.devSourcemap
        if (legacy === undefined || !config.css) return
        delete config.css.devSourcemap
        const dev = config.dev ??= {}
        const previous = dev.sourcemap
        dev.sourcemap = typeof previous === 'boolean'
          ? { js: previous, css: previous }
          : { ...previous, css: previous?.css ?? legacy }
      },
    }],
  },
  // This Node-only test host supports BigInt; do not transpile its server to ES2019.
  nitro: { esbuild: { options: { target: 'es2022' } } },
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2026-06-30',
})
