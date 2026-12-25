import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { thirdPartyLicenses } from './build-aux/licenses.ts'

/**
 * En desarrollo sirve /config.js a partir de variables de entorno, igual que hace el
 * contenedor nginx en producción (docker/config.js.template). Así la misma compilación
 * vale para cualquier entorno.
 */
function runtimeConfig(): Plugin {
  return {
    name: 'aediles-runtime-config',
    configureServer(server) {
      server.middlewares.use('/config.js', (_req, res) => {
        const config = {
          apiUrl: process.env.AEDILES_API_URL ?? 'http://localhost:8000',
          clientId: process.env.AEDILES_CLIENT_ID ?? '01a24600-0000-7000-8000-00000000a001',
        }
        res.setHeader('Content-Type', 'text/javascript')
        res.end(`window.__AEDILES_CONFIG__ = ${JSON.stringify(config)};`)
      })
    },
  }
}

/**
 * Con `autoImport`, cada componente de Vuetify se importa la primera vez que aparece en una
 * vista; en desarrollo eso hace que Vite lo optimice sobre la marcha y recargue la página (y
 * una recarga en /auth/callback pierde la sesión recién iniciada). Se preparan todos al arrancar.
 */
const vuetifyComponents = readdirSync(fileURLToPath(new URL('./node_modules/vuetify/lib/components', import.meta.url)), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^V[A-Z]/.test(entry.name))
  .map((entry) => `vuetify/components/${entry.name}`)

/** Versión de la web (package.json), para «Novedades» y «Acerca de». */
const version = (JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')) as { version: string }).version

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true }), runtimeConfig(), thirdPartyLicenses({ update: process.env.AEDILES_LICENSES === 'update' })],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173, strictPort: true },
  optimizeDeps: {
    include: [...vuetifyComponents, 'vuetify/directives', 'laravel-echo', 'pusher-js', 'vue-draggable-plus', 'marked', 'dompurify'],
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts', 'build-aux/**/*.spec.ts'],
    server: { deps: { inline: ['vuetify'] } },
  },
})
