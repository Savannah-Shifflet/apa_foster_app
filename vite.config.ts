import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.svg', 'apple-touch-icon.svg'],
      devOptions: {
        enabled: true, // Enable PWA in dev so Playwright can test manifest
      },
      manifest: {
        name: 'APA Foster Tracker',
        short_name: 'Foster Tracker',
        description: 'Track neonatal foster kittens for Austin Pets Alive',
        theme_color: '#7c3aed',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
          },
          // Replace with actual PNGs for full iOS PWA support:
          // { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          // { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          // { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app shell (JS, CSS, HTML) for offline shell load
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        runtimeCaching: [
          {
            // Network-first for Supabase API calls — data always fresh when online
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5, // 5 minutes
              },
            },
          },
        ],
      },
    }),
  ],
})
