import { shallowRef, triggerRef } from 'vue'
import { apiBlob } from '@/api/http'
import { backgroundImageName, boardBackground, type BackgroundLike } from '@/lib/palette'

/**
 * Imágenes de fondo de los tableros (docs/personalizacion.md#fondos-de-tablero). Se descargan con
 * el token de la API (sin URL firmada) y se muestran como URL `blob:`. El nombre de la imagen
 * cambia con cada imagen, así que se guardan por nombre durante toda la sesión.
 */
export type BackgroundSize = 'full' | 'thumbnail'

interface BoardLike {
  id: string
  background: BackgroundLike | null | undefined
}

/** URL `blob:` por «nombre/tamaño»; null mientras se reintenta tras un fallo. */
const urls = shallowRef(new Map<string, string | null>())
const pending = new Set<string>()
let generation = 0

/** Tras un fallo (sin red, 404 porque ya ha cambiado) se vuelve a intentar al cabo de un minuto. */
const RETRY_MS = 60_000

async function load(boardId: string, name: string, size: BackgroundSize, key: string): Promise<void> {
  const started = generation
  pending.add(key)
  let url: string | null = null
  try {
    const blob = await apiBlob(`/boards/${boardId}/background/${name}`, { query: size === 'thumbnail' ? { size } : {} })
    url = URL.createObjectURL(blob)
  } catch {
    setTimeout(() => {
      if (started !== generation) return
      urls.value.delete(key)
      triggerRef(urls)
    }, RETRY_MS)
  } finally {
    pending.delete(key)
  }
  // Si se ha cerrado la sesión mientras tanto, la imagen ya no es de nadie
  if (started !== generation) {
    if (url) URL.revokeObjectURL(url)
    return
  }
  urls.value.set(key, url)
  triggerRef(urls)
}

/** URL de la imagen de fondo del tablero, si tiene y ya se ha descargado (la pide si hace falta). */
export function boardImageUrl(board: BoardLike, size: BackgroundSize = 'full'): string | null {
  const name = backgroundImageName(board.background)
  if (!name) return null
  const key = `${name}/${size}`
  if (!urls.value.has(key) && !pending.has(key)) void load(board.id, name, size, key)
  return urls.value.get(key) ?? null
}

/**
 * Estilo del fondo de un tablero: la imagen a toda la superficie con su tono medio debajo
 * (mientras se descarga, o si falla) o el color o degradado.
 */
export function boardBackgroundStyle(board: BoardLike, size: BackgroundSize = 'full'): Record<string, string> {
  const color = boardBackground(board.background)
  const url = boardImageUrl(board, size)
  if (!url) return { background: color }
  return { backgroundColor: color, backgroundImage: `url("${url}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
}

/** Al cerrar la sesión se liberan las imágenes descargadas. */
export function clearBoardImages(): void {
  generation += 1
  for (const url of urls.value.values()) if (url) URL.revokeObjectURL(url)
  urls.value = new Map()
  pending.clear()
}
