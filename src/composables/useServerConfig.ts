import { shallowRef } from 'vue'
import { api } from '@/api/http'
import type { ServerConfig } from '@/api/types'

/**
 * Configuración pública del servidor (GET /api/v1/config): si se pueden crear cuentas y su
 * versión. Se pide una vez por carga de la página; si falla, se vuelve a pedir la próxima vez.
 */
const current = shallowRef<ServerConfig | null>(null)
let loading: Promise<ServerConfig | null> | null = null

export function loadServerConfig(): Promise<ServerConfig | null> {
  loading ??= api<ServerConfig>('/config').then(
    (config) => (current.value = config),
    () => {
      loading = null
      return null
    },
  )
  return loading
}

export function useServerConfig() {
  void loadServerConfig()
  return current
}

/** Vuelve a pedirla: los términos de uso han cambiado desde que se cargó la página. */
export function reloadServerConfig(): Promise<ServerConfig | null> {
  loading = null
  return loadServerConfig()
}

/** ¿Ofrecer «Crear una cuenta»? No con el alta cerrada; si no se sabe, sí (decide el servidor). */
export function registrationOpen(config: ServerConfig | null): boolean {
  return config?.registration !== 'closed'
}

/** Para las pruebas. */
export function resetServerConfig(): void {
  current.value = null
  loading = null
}
