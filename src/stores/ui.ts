import { defineStore } from 'pinia'
import { ref } from 'vue'

export type CardCommand = 'title' | 'complete' | 'labels' | 'members' | 'dates'

export interface Toast {
  id: number
  text: string
  color?: 'error' | 'success' | 'info'
  action?: { label: string; handler: () => void }
}

/** Avisos efímeros (snackbar con «Deshacer») y estado de la conexión. */
export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  const online = ref(true)
  const realtime = ref<'connecting' | 'connected' | 'unavailable'>('connecting')
  /** Diálogos globales: crear espacio, crear tablero (en un espacio) y búsqueda. */
  const createWorkspaceOpen = ref(false)
  const createBoardIn = ref<string | null>(null)
  /** Tablero de partida al crear uno (plantilla o «Copiar tablero»). */
  const createBoardFrom = ref<string | null>(null)
  /** Espacio en el que se importa un tablero (de Trello, de Aediles o de un CSV). */
  const importBoardIn = ref<string | null>(null)
  /** Atajos de teclado (docs/personalizacion.md#atajos-de-teclado): su ayuda y «Cambiar de tablero». */
  const shortcutsOpen = ref(false)
  const switcherOpen = ref(false)
  const releaseNotesOpen = ref(false)
  /** Lista en la que se pide escribir una tarjeta nueva (atajo «n»). */
  const composeIn = ref<string | null>(null)
  /** Orden para la tarjeta abierta o enfocada (atajos «e», «c», «l», «m» y «d»). */
  const cardCommand = ref<{ cardId: string; command: CardCommand } | null>(null)
  const searchOpen = ref(false)
  /** Consulta con la que se abre la búsqueda (una búsqueda guardada o un filtro). */
  const searchQuery = ref('')
  let next = 1

  function openSearch(query = ''): void {
    searchQuery.value = query
    searchOpen.value = true
  }

  function notify(text: string, options: Omit<Toast, 'id' | 'text'> = {}): void {
    toasts.value.push({ id: next++, text, ...options })
  }

  function error(text: string): void {
    notify(text, { color: 'error' })
  }

  return {
    toasts, online, realtime, createWorkspaceOpen, createBoardIn, createBoardFrom, importBoardIn, shortcutsOpen, switcherOpen, releaseNotesOpen,
    composeIn, cardCommand, searchOpen, searchQuery, openSearch, notify, error,
  }
})
