import { computed } from 'vue'
import { api } from '@/api/http'
import type { Me, SavedSearch } from '@/api/types'
import { uuid7 } from '@/lib/uuid'
import { useReplicaStore } from '@/stores/replica'

/** Como mucho las que admite la API (docs/busqueda.md#búsquedas-guardadas). */
export const MAX_SAVED_SEARCHES = 20

/**
 * Búsquedas guardadas de la cuenta: van con ella (`saved_searches` de /me), así que salen en
 * todos los dispositivos. Cada cambio envía la lista entera.
 */
export function useSavedSearches() {
  const replica = useReplicaStore()
  const list = computed<SavedSearch[]>(() => replica.me?.saved_searches ?? [])

  async function save(next: SavedSearch[]): Promise<void> {
    replica.me = (await api<{ data: Me }>('/me', { method: 'PATCH', body: { saved_searches: next } })).data
  }

  return {
    list,
    full: computed(() => list.value.length >= MAX_SAVED_SEARCHES),
    add: (name: string, query: string) => save([...list.value, { id: uuid7(), name: name.trim().slice(0, 60), query: query.trim().slice(0, 200) }]),
    rename: (id: string, name: string) => save(list.value.map((s) => (s.id === id ? { ...s, name: name.trim().slice(0, 60) } : s))),
    remove: (id: string) => save(list.value.filter((s) => s.id !== id)),
  }
}

/** Ejemplos de filtros de la ayuda, en el idioma de la interfaz (las claves valen en los dos). */
export const SEARCH_FILTERS = ['label', 'member', 'list', 'due', 'is', 'number'] as const
