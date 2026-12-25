/** Configuración en tiempo de arranque (/config.js), la misma compilación vale para cualquier entorno. */
const runtime = window.__AEDILES_CONFIG__

if (!runtime?.apiUrl || !runtime.clientId) {
  throw new Error('Falta /config.js con apiUrl y clientId')
}

export const config = {
  apiUrl: runtime.apiUrl.replace(/\/$/, ''),
  clientId: runtime.clientId,
  redirectUri: `${window.location.origin}/auth/callback`,
} as const
