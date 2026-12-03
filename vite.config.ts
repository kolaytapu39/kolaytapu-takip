import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = process.env.VITE_BASE ?? '/kolaytapu-takip/'

export default defineConfig({
  base,
  build: {
    rollupOptions: {
      output: { manualChunks: { supabase: ['@supabase/supabase-js'] } },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      scope: base,
      // Workbox resolves this precached URL relative to the service worker.
      workbox: { navigateFallback: 'index.html' },
      includeAssets: ['icons/icon-180.png'],
      manifest: {
        id: base,
        name: 'Kolay Tapu Takip',
        short_name: 'KT Takip',
        lang: 'tr',
        start_url: base,
        scope: base,
        display: 'standalone',
        theme_color: '#1A1A1A',
        background_color: '#1A1A1A',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
