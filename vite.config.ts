import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,webmanifest,woff2}'],
        // El código base queda precargado; los módulos pesados (reconocimiento, PDF, Word)
        // se guardan en caché la primera vez que se usan para que la carga inicial sea ligera.
        globIgnores: [
          '**/MathPanel-*.js',
          '**/pdf-*.js',
          '**/pdf.worker.min-*.js',
          '**/pdf.worker.min-*.mjs',
          '**/jspdf.es.min-*.js',
          '**/mammoth.browser-*.js',
          '**/html2canvas-*.js',
          '**/index.es-*.js',
          '**/purify.es-*.js',
          '**/importDocument-*.js',
          '**/exportPdf-*.js',
          '**/slicedToArray-*.js',
          '**/defineProperty-*.js',
        ],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/.+\.(?:js|mjs)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mathteacher-assets',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
        maximumFileSizeToCacheInBytes: 5000000,
      },
      manifest: {
        name: 'MathTeacher AI – Pizarra matemática',
        short_name: 'MathTeacher',
        description: 'Pizarra digital para clases de matemáticas.',
        theme_color: '#496ce9',
        background_color: '#f5f7fc',
        display: 'standalone',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
})
