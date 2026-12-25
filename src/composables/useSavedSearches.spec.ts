import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/http', () => ({ api: vi.fn() }))

import { api } from '@/api/http'
import type { Me } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { MAX_SAVED_SEARCHES, useSavedSearches } from './useSavedSearches'

describe('búsquedas guardadas', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useReplicaStore().me = { id: 'yo', saved_searches: [{ id: 's1', name: 'Lo mío', query: 'miembro:yo' }] } as Me
    vi.mocked(api).mockReset()
    // La API devuelve la cuenta con lo que se le ha enviado
    vi.mocked(api).mockImplementation(async (_path, options) => ({ data: { id: 'yo', ...(options as { body: object }).body } }))
  })

  it('añade, cambia el nombre y borra enviando la lista entera', async () => {
    const saved = useSavedSearches()
    await saved.add('  Vence esta semana ', ' vence:semana ')
    let body = vi.mocked(api).mock.lastCall![1] as { method: string; body: { saved_searches: { name: string; query: string }[] } }
    expect(body.method).toBe('PATCH')
    expect(body.body.saved_searches.map((s) => [s.name, s.query])).toEqual([['Lo mío', 'miembro:yo'], ['Vence esta semana', 'vence:semana']])
    expect(saved.list.value).toHaveLength(2)

    await saved.rename('s1', 'Mías')
    await saved.remove(saved.list.value[1]!.id)
    body = vi.mocked(api).mock.lastCall![1] as typeof body
    expect(body.body.saved_searches).toEqual([{ id: 's1', name: 'Mías', query: 'miembro:yo' }])
  })

  it('sabe cuándo se ha llegado al máximo', () => {
    useReplicaStore().me!.saved_searches = Array.from({ length: MAX_SAVED_SEARCHES }, (_, i) => ({ id: `s${i}`, name: 'x', query: 'y' }))
    expect(useSavedSearches().full.value).toBe(true)
  })
})
