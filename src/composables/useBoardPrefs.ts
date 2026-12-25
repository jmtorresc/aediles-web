import { reactive, watch } from 'vue'

/**
 * Preferencias de los tableros en este navegador, como teñir la interfaz (useTint): el filtro de
 * cada tablero y las listas plegadas (docs/personalizacion.md). Solo guardan identificadores y el
 * texto del filtro; nada de las tarjetas. Si no hay almacenamiento, duran lo que la pestaña.
 */
const FILTERS_KEY = 'aediles.boardFilters'
const COLLAPSED_KEY = 'aediles.collapsedLists'
const TEMPLATES_KEY = 'aediles.openTemplateSections'
/** Tope de lo que se guarda: los más recientes. */
const MAX_FILTERS = 100
const MAX_COLLAPSED = 500

function read<T>(key: string, fallback: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Modo privado estricto o almacenamiento lleno: no se recuerda
  }
}

function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
}

function asFilters(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {}
  return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'string' && v.length <= 400)) as Record<string, string>
}

/** Filtro de cada tablero (id → texto) y si su barra está abierta en esta pestaña. */
export const boardFilters = reactive<Record<string, string>>(asFilters(read(FILTERS_KEY, {})))
export const filterBarOpen = reactive<Record<string, boolean>>({})
watch(boardFilters, (filters) => {
  // Solo los no vacíos, y los últimos que se han tocado
  const entries = Object.entries(filters).filter(([, q]) => q.trim() !== '').slice(-MAX_FILTERS)
  write(FILTERS_KEY, Object.fromEntries(entries))
}, { deep: true })

export function setBoardFilter(boardId: string, query: string): void {
  // Se reinserta al final para que cuente como el más reciente
  delete boardFilters[boardId]
  if (query.trim() !== '') boardFilters[boardId] = query
}

/** Listas plegadas (sus ids). */
export const collapsedLists = reactive(new Set<string>(asStrings(read(COLLAPSED_KEY, []))))
watch(collapsedLists, (ids) => write(COLLAPSED_KEY, [...ids].slice(-MAX_COLLAPSED)), { deep: true })

export function setCollapsed(listId: string, collapsed: boolean): void {
  if (collapsed) collapsedLists.add(listId)
  else collapsedLists.delete(listId)
}

/** Al cerrar la sesión no quedan en el navegador: el texto de un filtro nombra personas y etiquetas. */
export function clearBoardPrefs(): void {
  for (const id of Object.keys(boardFilters)) delete boardFilters[id]
  collapsedLists.clear()
  openTemplateSections.clear()
  try {
    for (const key of [FILTERS_KEY, COLLAPSED_KEY, TEMPLATES_KEY]) localStorage.removeItem(key)
  } catch {
    // Nada que borrar
  }
}

/**
 * Secciones «Plantillas» abiertas, por espacio de trabajo (docs/personalizacion.md): plegadas
 * por defecto, se recuerda cuáles se han abierto. La barra lateral y la página de inicio
 * comparten la misma preferencia.
 */
export const openTemplateSections = reactive(new Set<string>(asStrings(read(TEMPLATES_KEY, []))))
watch(openTemplateSections, (ids) => write(TEMPLATES_KEY, [...ids].slice(-MAX_FILTERS)), { deep: true })

export function toggleTemplateSection(workspaceId: string): void {
  if (openTemplateSections.has(workspaceId)) openTemplateSections.delete(workspaceId)
  else openTemplateSections.add(workspaceId)
}
