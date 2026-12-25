import { ApiError } from '@/api/http'

/** Lo que admite la API (docs/importacion.md, docs/personalizacion.md#fondos-de-tablero). */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024
export const MAX_BACKGROUND_BYTES = 10 * 1024 * 1024

type Translate = (key: string) => string

/**
 * Mensaje para el error de una subida. Un 413 casi siempre lo pone un proxy (nginx corta en 1 MB
 * si no se le dice otra cosa) o el límite de PHP, y su texto («Payload Too Large», «The POST data
 * is too large») no dice nada útil: se explica qué pasa y quién lo arregla.
 */
export function uploadErrorMessage(error: unknown, t: Translate, field?: string): string {
  if (!(error instanceof ApiError)) return t('errors.generic')
  if (error.status === 413) return t('errors.tooLarge')
  return (field ? error.errors[field]?.[0] : undefined) ?? Object.values(error.errors)[0]?.[0] ?? (error.message || t('errors.generic'))
}

/**
 * Comprime con gzip para subirlo (las exportaciones de Trello ocupan unas diez veces menos).
 * Null si el navegador no tiene CompressionStream: entonces se sube tal cual.
 */
export async function gzip(data: Blob): Promise<Blob | null> {
  if (typeof CompressionStream === 'undefined') return null
  const compressed = data.stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(compressed, { headers: { 'Content-Type': 'application/gzip' } }).blob()
}
