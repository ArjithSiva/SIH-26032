import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'generateSW',
      includeAssets: [
        'favicon-32.png',
        'apple-touch-icon-180.png',
        'images/*.jpg',
      ],
      manifest: {
        name: 'HarvQ',
        short_name: 'HarvQ',
        description: 'Smart Procurement Queue Management System for Tamil Nadu DPC farmers.',
        theme_color: '#14532D',
        background_color: '#FAF8F3',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Book Slot',
            short_name: 'Book',
            url: '/farmer/book',
            icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'My Bookings',
            short_name: 'Bookings',
            url: '/farmer/bookings',
            icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Centre Schedules',
            short_name: 'Centres',
            url: '/centres/schedules',
            icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        // Reloads pages still running an older build when a new one activates.
        importScripts: ['sw-force-reload.js'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,webp,woff2}'],
        globIgnores: ['**/AdminAnalytics-*.js', '**/OfficerQRScanner-*.js', '**/locale-*.js', '**/livekit-client*.js'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/uploads\//, /^\/\.well-known\//],
        runtimeCaching: [
          // Cache lazy-loaded non-English locale chunks offline after first selection.
          {
            urlPattern: ({ url, request }) =>
              request.method === 'GET' && /\/assets\/locale-[a-z]+-[^/]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'harvq-locales',
              expiration: {
                maxEntries: 25,
                maxAgeSeconds: 60 * 60 * 24 * 90, // 90 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Never cache auth, OTP, AI, or mutations.
          {
            urlPattern: ({ url, request }) =>
              request.method !== 'GET' ||
              url.pathname.startsWith('/api/auth') ||
              url.pathname.startsWith('/api/ai'),
            handler: 'NetworkOnly',
          },
          // Read-only bookings & schedules (purged on logout/user switch).
          {
            urlPattern: ({ url, request }) =>
              request.method === 'GET' &&
              (url.pathname.startsWith('/api/bookings/farmer/') ||
                url.pathname.startsWith('/api/bookings/token/') ||
                url.pathname.startsWith('/api/centres') ||
                url.pathname.startsWith('/api/admin/crop-rates')),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'harvq-api-read-only',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const match = id.match(/[/\\]src[/\\]locales[/\\]([a-z]+)\.json$/);
          if (match && match[1] !== 'en') {
            return `locale-${match[1]}`;
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
