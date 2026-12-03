import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const BFF = process.env.BFF_ORIGIN ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'fonts/*.woff2'],
      manifest: {
        name: 'HypeStream',
        short_name: 'HypeStream',
        description: 'Your entertainment. One place.',
        theme_color: '#080e0f',
        background_color: '#080e0f',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/image\.tmdb\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-artwork',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 }
            }
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    proxy: { '/api': { target: BFF, changeOrigin: true } },
    // A hosted preview reaches the dev server by hostname, and Vite 5.4 has no
    // CLI flag for the host allowlist. The extra hosts travel in an env var
    // (comma-separated) so no session-specific hostname has to be committed.
    allowedHosts: process.env.PREVIEW_HOST?.split(',').map((host) => host.trim()).filter(Boolean)
  }
});
