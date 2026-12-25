import { shallowRef, triggerRef } from 'vue'
import { apiBlob } from '@/api/http'

/**
 * Miniaturas de las portadas con imagen (docs/personalizacion.md#portadas-con-imagen). Se piden
 * con el token de la API (`GET /cards/{id}/cover/{adjunto}`, sin URL firmadas que caduquen) y se
 * muestran como URL `blob:`. El contenido de un adjunto no cambia: se guardan por su id durante
 * toda la sesión. Las espejo piden la de su original (el id de tarjeta que se pasa).
 */

/** URL `blob:` por id de adjunto; null mientras se reintenta tras un fallo. */
const urls = shallowRef(new Map<string, string | null>())
const pending = new Set<string>()
const failures = new Map<string, number>()
let generation = 0

/**
 * Tras un fallo se vuelve a intentar: pronto al principio, porque al elegir otra portada la
 * tarjeta cambia aquí antes de que la operación llegue al servidor (que aún respondería 404), y
 * después cada minuto (sin red, o la portada ya cambió).
 */
const RETRY_MS = [2_000, 5_000, 15_000, 60_000]

async function load(cardId: string, attachmentId: string): Promise<void> {
  const started = generation
  pending.add(attachmentId)
  let url: string | null = null
  try {
    url = URL.createObjectURL(await apiBlob(`/cards/${cardId}/cover/${attachmentId}`))
    failures.delete(attachmentId)
  } catch {
    const failed = failures.get(attachmentId) ?? 0
    failures.set(attachmentId, failed + 1)
    setTimeout(() => {
      if (started !== generation) return
      urls.value.delete(attachmentId)
      triggerRef(urls)
    }, RETRY_MS[Math.min(failed, RETRY_MS.length - 1)])
  } finally {
    pending.delete(attachmentId)
  }
  // Si se ha cerrado la sesión mientras tanto, la imagen ya no es de nadie
  if (started !== generation) {
    if (url) URL.revokeObjectURL(url)
    return
  }
  urls.value.set(attachmentId, url)
  triggerRef(urls)
}

/** URL de la miniatura de la portada, si ya se ha descargado (la pide si hace falta). */
export function coverImageUrl(cardId: string, attachmentId: string): string | null {
  if (!urls.value.has(attachmentId) && !pending.has(attachmentId)) void load(cardId, attachmentId)
  return urls.value.get(attachmentId) ?? null
}

/** Al cerrar la sesión se liberan las imágenes descargadas. */
export function clearCoverImages(): void {
  generation += 1
  for (const url of urls.value.values()) if (url) URL.revokeObjectURL(url)
  urls.value = new Map()
  pending.clear()
  failures.clear()
}
