/**
 * Borradores de comentarios (docs/personalizacion.md#comentarios): lo que se deja a medio
 * escribir en una tarjeta se guarda en este navegador, por cuenta, tarjeta y comentario al que
 * se responde, y se recupera al volver. Nunca se envía al servidor. Se borran al enviarlos, al
 * cerrar la sesión y pasados 30 días; como mucho se guardan los 50 más recientes.
 */
const KEY = 'aediles.commentDrafts'
const MAX = 50
const TTL_MS = 30 * 24 * 3600 * 1000
const MAX_LENGTH = 16384

type Drafts = Record<string, { text: string; at: number }>

function key(userId: string, cardId: string, parentId?: string | null): string {
  return `${userId}|${cardId}|${parentId ?? ''}`
}

function read(): Drafts {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    const value = raw ? (JSON.parse(raw) as unknown) : {}
    if (!value || typeof value !== 'object') return {}
    const now = Date.now()
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, d]) => {
      const draft = d as { text?: unknown; at?: unknown }
      return typeof draft?.text === 'string' && typeof draft.at === 'number' && now - draft.at < TTL_MS
    })) as Drafts
  } catch {
    return {}
  }
}

function write(drafts: Drafts): void {
  try {
    const newest = Object.entries(drafts).sort(([, a], [, b]) => b.at - a.at).slice(0, MAX)
    if (newest.length) localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(newest)))
    else localStorage.removeItem(KEY)
  } catch {
    // Sin almacenamiento: el borrador dura lo que la pestaña
  }
}

export function loadDraft(userId: string | undefined, cardId: string, parentId?: string | null): string {
  if (!userId) return ''
  return read()[key(userId, cardId, parentId)]?.text ?? ''
}

/** Guarda el borrador; vacío, lo quita. */
export function saveDraft(userId: string | undefined, cardId: string, text: string, parentId?: string | null): void {
  if (!userId) return
  const drafts = read()
  const k = key(userId, cardId, parentId)
  if (text.trim()) drafts[k] = { text: text.slice(0, MAX_LENGTH), at: Date.now() }
  else delete drafts[k]
  write(drafts)
}

/** Al cerrar la sesión no quedan borradores en el navegador. */
export function clearDrafts(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nada que borrar
  }
}
