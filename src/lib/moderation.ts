import { ApiError } from '@/api/http'

/**
 * Mensaje de un fallo al denunciar, bloquear o aceptar los términos: el del servidor si ha
 * respondido (no existe, demasiadas denuncias…) y, si no ha habido respuesta, que hace falta
 * conexión: estas acciones no esperan en la cola.
 */
export function moderationError(error: unknown, t: (key: string) => string): string {
  if (error instanceof ApiError) return error.message || t('errors.generic')
  return t('moderation.offline')
}
