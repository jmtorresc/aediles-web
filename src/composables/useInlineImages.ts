import { shallowRef, triggerRef } from 'vue'
import { apiBlob } from '@/api/http'

/**
 * Imágenes adjuntas mostradas dentro del texto de una tarjeta (docs/personalizacion.md#imágenes-en-el-texto):
 * su miniatura se pide con el token (`GET /cards/{id}/images/{adjunto}`) y se muestra como URL
 * `blob:`, como las portadas. El contenido de un adjunto no cambia: se guardan por su id toda la
 * sesión. Tras un fallo se reintenta al minuto.
 */
const urls = shallowRef(new Map<string, string | null>())
const pending = new Set<string>()
let generation = 0

async function load(cardId: string, attachmentId: string): Promise<void> {
  const started = generation
  pending.add(attachmentId)
  let url: string | null = null
  try {
    url = URL.createObjectURL(await apiBlob(`/cards/${cardId}/images/${attachmentId}`))
  } catch {
    setTimeout(() => {
      if (started !== generation) return
      urls.value.delete(attachmentId)
      triggerRef(urls)
    }, 60_000)
  } finally {
    pending.delete(attachmentId)
  }
  if (started !== generation) {
    if (url) URL.revokeObjectURL(url)
    return
  }
  urls.value.set(attachmentId, url)
  triggerRef(urls)
}

/** URL de la imagen si ya se ha descargado (la pide si hace falta). */
export function inlineImageUrl(cardId: string, attachmentId: string): string | null {
  if (!urls.value.has(attachmentId) && !pending.has(attachmentId)) void load(cardId, attachmentId)
  return urls.value.get(attachmentId) ?? null
}

/** Al cerrar la sesión se liberan las imágenes descargadas. */
export function clearInlineImages(): void {
  generation += 1
  for (const url of urls.value.values()) if (url) URL.revokeObjectURL(url)
  urls.value = new Map()
  pending.clear()
}
