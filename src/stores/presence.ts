import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, ApiError } from '@/api/http'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/** Quien ve un tablero (docs/sincronizacion.md#presencia). */
export interface Viewer {
  user_id: string
  name: string
  avatar_url: string | null
  card_id: string | null
  editing: 'title' | 'description' | null
  seen_at: string
}

export interface PresenceEvent {
  board_id: string
  viewers: Viewer[]
}

/** Cada cuánto se avisa si la API no dice otra cosa. */
const DEFAULT_HEARTBEAT = 25
/** Entre dos avisos seguidos (abrir tarjetas, editar), al menos esto: la API limita a 30 por minuto. */
const MIN_SPACING_MS = 2_000
/** Si la API dice que son demasiados (429), se calla este tiempo. */
const BACKOFF_MS = 60_000

/**
 * Presencia en el tablero abierto: mientras se ve, se avisa a la API cada `heartbeat` segundos
 * (con la tarjeta abierta y si se edita su título o su descripción) y la respuesta y el evento
 * `presence` del canal del usuario dicen quién más lo ve. Sin conexión no se avisa ni se muestra.
 */
export const usePresenceStore = defineStore('presence', () => {
  /** Quién más ve cada tablero (sin contarse a uno mismo). */
  const viewers = ref<Record<string, Viewer[]>>({})
  const boardId = ref<string | null>(null)
  const cardId = ref<string | null>(null)
  const editing = ref<Viewer['editing']>(null)
  let heartbeat = DEFAULT_HEARTBEAT
  let timer: ReturnType<typeof setInterval> | undefined
  let nudgeTimer: ReturnType<typeof setTimeout> | undefined
  let lastBeat = 0
  let pausedUntil = 0

  function others(list: Viewer[]): Viewer[] {
    const me = useReplicaStore().me?.id
    return list.filter((v) => v.user_id !== me)
  }

  async function beat(): Promise<void> {
    const id = boardId.value
    if (!id || !useUiStore().online || Date.now() < pausedUntil) return
    lastBeat = Date.now()
    try {
      const response = await api<{ data: Viewer[]; heartbeat?: number }>(`/boards/${id}/presence`, {
        method: 'POST',
        body: { card_id: cardId.value, editing: cardId.value ? editing.value : null },
      })
      if (boardId.value === id) viewers.value[id] = others(response.data)
      if (response.heartbeat && response.heartbeat !== heartbeat) {
        heartbeat = response.heartbeat
        schedule()
      }
    } catch (error) {
      // Sin presencia no pasa nada: se vuelve a intentar en el siguiente aviso (o, si eran
      // demasiados, pasado un minuto)
      if (error instanceof ApiError && error.status === 429) pausedUntil = Date.now() + BACKOFF_MS
    }
  }

  function schedule(): void {
    clearInterval(timer)
    if (boardId.value) timer = setInterval(() => void beat(), heartbeat * 1000)
  }

  /** Se avisa enseguida (con un respiro para juntar cambios seguidos). */
  function nudge(): void {
    clearTimeout(nudgeTimer)
    nudgeTimer = setTimeout(() => void beat(), Math.max(300, lastBeat + MIN_SPACING_MS - Date.now()))
  }

  function enter(id: string): void {
    if (boardId.value === id) return
    leave()
    boardId.value = id
    void beat()
    schedule()
  }

  function leave(): void {
    const id = boardId.value
    clearInterval(timer)
    clearTimeout(nudgeTimer)
    boardId.value = null
    cardId.value = null
    editing.value = null
    if (!id) return
    delete viewers.value[id]
    // Ni de un tablero que ya no existe (se acaba de borrar o de perder el acceso) ni mientras la
    // API pide calma: la presencia caduca sola en el servidor
    if (useUiStore().online && useReplicaStore().boards[id] && Date.now() >= pausedUntil) {
      void api(`/boards/${id}/presence`, { method: 'DELETE' }).catch(() => {})
    }
  }

  function setCard(id: string | null): void {
    if (cardId.value === id) return
    cardId.value = id
    editing.value = null
    if (boardId.value) nudge()
  }

  function setEditing(what: Viewer['editing']): void {
    if (editing.value === what) return
    editing.value = what
    if (boardId.value && cardId.value) nudge()
  }

  function applyEvent(event: PresenceEvent): void {
    if (event.board_id === boardId.value) viewers.value[event.board_id] = others(event.viewers)
  }

  /** Quién más ve el tablero. */
  function viewersOf(id: string): Viewer[] {
    return viewers.value[id] ?? []
  }

  /** Quién edita algo de esa tarjeta ahora. */
  function editorsOf(id: string): Viewer[] {
    return (boardId.value ? viewersOf(boardId.value) : []).filter((v) => v.card_id === id && v.editing !== null)
  }

  function reset(): void {
    leave()
    viewers.value = {}
  }

  return { viewers, boardId, cardId, editing, enter, leave, setCard, setEditing, applyEvent, viewersOf, editorsOf, reset, beat }
})
