import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build:single` makes one self-contained HTML file you can open by double-clicking
// (no install/offline support). The normal build is the full installable app.
export default defineConfig(({ mode }) => ({
  base: './',
  build: mode === 'single' ? { outDir: 'dist-single', assetsInlineLimit: 100000000 } : undefined,
  plugins: [
    react(),
    mode === 'single' ? viteSingleFile() : VitePWA({
      // v0.200: the app registers the service worker itself (lib/appUpdate.ts), checks for a new version
      // every minute, and offers a one-tap reload when one has arrived.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon-v2-32.png', 'favicon-v2-64.png', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'],
      manifest: {
        name: 'SRO Trip planner',
        short_name: 'SRO Planner',
        description: 'Plan and run whitewater trips with Split Rock Outdoors',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '.',
        icons: [{ src: 'app-icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }, { src: 'app-icon-maskable-v3.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      },
      workbox: {
        // v0.202.1: a new version takes over by itself as soon as it has downloaded. Waiting for the page
        // to say "go ahead" (v0.200) left phones and browsers that still had a page from before v0.200
        // open stuck on that old version, because the old page never says it.
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
        // The seasonal flow charts (v0.80) are pages of their own, shown in a frame: never swap them for the app.
        navigateFallbackDenylist: [/\/flow\//, /\/privacy\//],
        // The black-and-white emoji font (about 1 MB) is cached so icons stay monochrome offline.
        globPatterns: ['**/*.{js,mjs,css,html,woff2,png,svg,jpg}'],
        // The PDF reader (v0.83) is about 1.5 MB with its worker; it has to be kept for offline use.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // Map tiles: cache-first so maps work on the river after pre-downloading.
            urlPattern: ({ url }) => /tile\.openstreetmap\.org|arcgisonline\.com|tile\.opentopomap\.org/.test(url.host),
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 20000, maxAgeSeconds: 60 * 60 * 24 * 90 } },
          },
          {
            // Topo map (v0.94): the small "which map build" file is checked online first...
            urlPattern: ({ url }) => url.host === 'tiles.openfreemap.org' && url.pathname === '/planet',
            handler: 'NetworkFirst',
            options: { cacheName: 'topo-index', networkTimeoutSeconds: 4, cacheableResponse: { statuses: [200] } },
          },
          {
            // ...and its map pieces, lettering and elevation are kept once fetched.
            urlPattern: ({ url }) => url.host === 'tiles.openfreemap.org' || url.host === 'elevation-tiles-prod.s3.amazonaws.com',
            handler: 'CacheFirst',
            options: { cacheName: 'topo-tiles', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 25000, maxAgeSeconds: 60 * 60 * 24 * 120 } },
          },
          {
            // Photos and map pictures kept in the shared Google Drive: once seen, they stay on the device.
            urlPattern: ({ url }) => url.host === 'lh3.googleusercontent.com',
            handler: 'CacheFirst',
            options: { cacheName: 'drive-images', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 120 } },
          },
          {
            // Google Fonts (v0.127): the font list checks for updates, the font files are kept.
            urlPattern: ({ url }) => url.host === 'fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'font-css' },
          },
          {
            urlPattern: ({ url }) => url.host === 'fonts.gstatic.com',
            handler: 'CacheFirst',
            options: { cacheName: 'font-files', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            urlPattern: ({ url }) => /api\.weather\.gc\.ca|api\.open-meteo\.com|cwfis\.cfs\.nrcan\.gc\.ca/.test(url.host),
            handler: 'NetworkFirst',
            options: { cacheName: 'conditions', networkTimeoutSeconds: 8 },
          },
        ],
      },
    }),
  ],
}));
