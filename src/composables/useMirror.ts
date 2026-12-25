import { computed, ref, watchEffect, type Ref } from 'vue'
import { api, ApiError } from '@/api/http'
import type { Card } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'

/**
 * Original de una tarjeta espejo (docs/personalizacion.md#tarjetas-espejo). La web solo tiene
 * los tableros abiertos, así que la pide con GET /cards/{id} y, si existe, descarga su tablero
 * para tener sus etiquetas, miembros y cambios en tiempo real. Un 404 significa «no disponible»
 * (borrada o sin acceso), sin distinguir entre ambas.
 */
const attempts = ref<Record<string, 'loading' | 'missing'>>({})

async function fetchOriginal(id: string): Promise<void> {
  const replica = useReplicaStore()
  attempts.value[id] = 'loading'
  try {
    const { data } = await api<{ data: Card }>(`/cards/${id}`)
    replica.put(replica.cards, data)
    if (data.board_id) await replica.loadBoard(data.board_id)
    delete attempts.value[id]
  } catch (error) {
    attempts.value[id] = 'missing'
    if (!(error instanceof ApiError)) throw error
  }
}

export type MirrorState = { status: 'none' } | { status: 'loading' } | { status: 'unavailable' } | { status: 'ok'; original: Card }

export function useMirror(card: Ref<Card | null | undefined>) {
  const replica = useReplicaStore()

  watchEffect(() => {
    const id = card.value?.mirror_of_id
    if (id && !replica.cards[id] && !attempts.value[id]) void fetchOriginal(id)
  })

  return computed<MirrorState>(() => {
    const id = card.value?.mirror_of_id
    if (!id) return { status: 'none' }
    const original = replica.cards[id]
    // Archivada o en una bandeja: tampoco se muestra
    if (original && original.board_id && !original.archived_at) return { status: 'ok', original }
    return attempts.value[id] === 'loading' ? { status: 'loading' } : { status: 'unavailable' }
  })
}
