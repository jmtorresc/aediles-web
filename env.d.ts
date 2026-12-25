/// <reference types="vite/client" />

interface AedilesRuntimeConfig {
  /** Origen de la API, p. ej. https://api.aediles.example */
  apiUrl: string
  /** client_id OAuth del cliente web (público, sin secreto) */
  clientId: string
}

interface Window {
  __AEDILES_CONFIG__?: AedilesRuntimeConfig
}

/** Versión de la web, de package.json (vite.config.ts). */
declare const __APP_VERSION__: string
