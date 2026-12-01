import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { previewHeaders } from './scripts/headers.mjs';

// Versions in these paths are the ones scripts/copy-assets.mjs writes. A bump changes both or neither.
const ZXING_WASM = 'zxing/3.1.8/zxing_reader.wasm';
const MEDIAPIPE_PATH = '/mediapipe/1.2.3/';
const MODELS_PATH = '/models/';

const INK = '#0B0F12';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // generateSW with a plain registerSW.js: an external script, so script-src 'self' holds
      // and src/main.tsx needs no registration code.
      registerType: 'autoUpdate',
      injectRegister: 'script',
      manifest: {
        name: 'tawfiq',
        short_name: 'tawfiq',
        description: 'Point the camera, get one sourced verdict, stop second-guessing.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: INK,
        background_color: INK,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // Explicit list so a new file type is never precached by accident. woff2 is already
        // compressed and the two families total about 210 KB; the one WASM is the barcode fallback.
        // The plugin adds the manifest and its icons itself.
        globPatterns: ['**/*.{js,css,html,woff2}', 'favicon.svg', ZXING_WASM],
        // 14.7 MB WASM twice and the 5.8 MB model are fetched on first prayer use, not at install.
        globIgnores: ['**/mediapipe/**', '**/models/**'],
        navigateFallback: 'index.html',
        // The Worker owns /api/. The service worker never answers or stores it.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith(MEDIAPIPE_PATH),
            handler: 'CacheFirst',
            options: { cacheName: 'tawfiq-mediapipe-1.2.3', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith(MODELS_PATH),
            handler: 'CacheFirst',
            options: { cacheName: 'tawfiq-models', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  server: { host: true, port: 5173 },
  // `vite preview` ignores Cloudflare's _headers file, so it serves the same policy itself.
  preview: { headers: { ...previewHeaders } },
  build: {
    target: 'es2022',
    sourcemap: true,
    // scripts/size.mjs walks this to find the initial import graph.
    manifest: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}', 'worker/**/*.ts'],
      // Fixtures and sample tables are data that tests read, not behaviour.
      exclude: ['**/*.test.ts', '**/*.d.ts', 'src/contract/samples*.ts', 'src/**/fixtures.ts', 'src/**/__smoke__/**'],
    },
  },
});
