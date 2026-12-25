import { defineConfig, devices } from '@playwright/test'
import { SESSION_FILE } from './e2e/session'

/**
 * Pruebas de extremo a extremo contra el entorno de docker compose (API en :8000 y web en
 * :5173 o la imagen de producción). Requieren el usuario de demostración (php artisan db:seed).
 *
 * El proyecto «setup» inicia sesión una vez con contraseña y guarda la sesión del servidor de
 * autorización; las pruebas entran con ella en silencio (sin agotar el límite de intentos).
 */

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // Todas las pruebas usan la misma cuenta y la API limita por usuario (presencia, renovación de
  // tokens, subidas): en paralelo se pisaban y salían 429 en la consola. Una detrás de otra.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.AEDILES_WEB_URL ?? 'http://localhost:5173',
    locale: 'es-ES',
    trace: 'retain-on-failure',
    // Solo para probar en local la pila de producción, cuyo Caddy firma con su propia CA
    // (docs/despliegue.md); nunca contra un despliegue real
    ignoreHTTPSErrors: process.env.AEDILES_E2E_IGNORE_HTTPS_ERRORS === '1',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], storageState: SESSION_FILE }, dependencies: ['setup'] },
  ],
})
