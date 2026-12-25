import { ref } from 'vue'
import { api, ApiError } from '@/api/http'
import type { Card } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'

/**
 * Tarjetas a las que se refiere otra (dependencias) y que quizá no estén en la réplica: la web
 * solo tiene los tableros abiertos. Se piden una vez con GET /cards/{id}; un 404 significa que no
 * existe o que no se tiene acceso, sin distinguir.
 */
const attempts = ref<Record<string, 'loading' | 'missing'>>({})

export type CardRef = { status: 'ok'; card: Card } | { status: 'loading' } | { status: 'missing' }

async function fetchCard(id: string): Promise<void> {
  const replica = useReplicaStore()
  attempts.value[id] = 'loading'
  try {
    const { data } = await api<{ data: Card }>(`/cards/${id}`)
    replica.put(replica.cards, data)
    delete attempts.value[id]
  } catch (error) {
    attempts.value[id] = 'missing'
    if (!(error instanceof ApiError)) throw error
  }
}

export function useCardRefs() {
  const replica = useReplicaStore()

  /** Estado de una tarjeta referida; la pide si hace falta. */
  function resolve(id: string): CardRef {
    const card = replica.cards[id]
    if (card) return { status: 'ok', card }
    const attempt = attempts.value[id]
    if (!attempt) void fetchCard(id)
    return attempt === 'missing' ? { status: 'missing' } : { status: 'loading' }
  }

  return { resolve }
}
