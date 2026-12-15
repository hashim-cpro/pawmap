import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,ttf,woff2,png,webmanifest}'],
        // PDF and chart libraries load only for team dashboards; don't make every phone download them.
        globIgnores: ['**/react-pdf*', '**/DashboardPage*', '**/*Report*'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      manifest: {
        name: 'PawMap',
        short_name: 'PawMap',
        description: 'Report street animals, get them help, and see what your report changed.',
        theme_color: '#05616e',
        background_color: '#fff8ef',
        display: 'standalone',
        start_url: '/map',
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('maplibre-gl')) return 'maplibre'
        },
      },
    },
  },
  test: { environment: 'jsdom', globals: true },
})
