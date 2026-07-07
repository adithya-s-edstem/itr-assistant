import { defineConfig, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages base — the PWA scope/start_url must live under this path.
const base = "/itr-assistant/";

export default defineConfig({
  // Format app code with Oxfmt, but leave hand-maintained prose alone:
  // README/CHANGELOG/CLAUDE.md, the .claude/ issue harness, and issue templates.
  fmt: { ignorePatterns: ["**/*.md", "*.md", "dist/**"] },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    // Full type-aware path: `vp check` runs format, lint, and type-check
    // together. `tsc -b --noEmit` (the `typecheck` script) remains the CI
    // gate and matches this, now that the repo is on TypeScript 6.
    options: { typeAware: true, typeCheck: true },
  },
  // Pre-commit git hook: `vp config` installs .vite-hooks/pre-commit (runs
  // `vp staged`), which format-fixes and lints staged app code before it lands.
  // Clone once and run `vp config` to point git's core.hooksPath at .vite-hooks.
  staged: {
    "*.{js,ts,tsx}": "vp check --fix",
  },
  // Served from https://<user>.github.io/itr-assistant/ on GitHub Pages.
  base,
  plugins: lazyPlugins(() => [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Precache the built app shell + assets so it loads with no network
      // after the first visit. Fonts/JS/CSS are all bundled locally already.
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff,woff2}"],
        // The app is a client-only SPA: serve index.html for navigations offline.
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "ITR Assistant — Indian Income Tax",
        short_name: "ITR Assistant",
        description:
          "Offline assistant for preparing Indian income tax returns — computes old vs new regime, picks the ITR form, and generates the e-filing JSON. All data stays on your device.",
        // Relative so the manifest honours the /itr-assistant/ base path.
        start_url: ".",
        scope: ".",
        display: "standalone",
        background_color: "#fcfaf6",
        theme_color: "#10917a",
        lang: "en",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ]),
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
