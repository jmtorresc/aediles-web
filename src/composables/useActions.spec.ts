import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/http', () => ({ api: vi.fn().mockResolvedValue({ results: [] }) }))
vi.mock('@/plugins/i18n', () => ({ i18n: { global: { t: (k: string) => k } } }))

import { api } from '@/api/http'
import type { Card } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useActions } from './useActions'

function card(id: string, overrides: Partial<Card> = {}): Card {
  return {
    id, board_id: 'b1', list_id: 'l1', inbox: false, title: id, position: 'a0', completed_at: null, archived_at: null, recurrence: null,
    label_ids: [], member_ids: [], custom_fields: [], blocked_by: [], blocks: [], version: 1, ...overrides,
  } as unknown as Card
}

describe('dependencias en la cola', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api).mockClear()
  })

  it('bloquea al momento en las dos tarjetas y manda card.block', async () => {
    const replica = useReplicaStore()
    replica.cards.a = card('a')
    replica.cards.b = card('b', { completed_at: '2026-12-16T09:00:00Z' })
    useActions().toggleBlocker(replica.cards.a, 'b', true)

    expect(replica.cards.a.blocked_by).toEqual([{ id: 'b', done: true }])
    expect(replica.cards.b!.blocks).toEqual(['a'])
    await vi.waitFor(() => expect(api).toHaveBeenCalled())
    const body = vi.mocked(api).mock.calls[0]![1] as { body: { ops: { type: string; entity_id: string; data: unknown }[] } }
    expect(body.body.ops[0]).toMatchObject({ type: 'card.block', entity_id: 'a', data: { blocked_by_id: 'b', blocked: true } })

    useActions().toggleBlocker(replica.cards.a!, 'b', false)
    expect(replica.cards.a!.blocked_by).toEqual([])
    expect(replica.cards.b!.blocks).toEqual([])
  })

  it('al completar o archivar la que bloquea, las que dependen de ella lo ven al momento', () => {
    const replica = useReplicaStore()
    replica.cards.a = card('a', { blocked_by: [{ id: 'b', done: false }] })
    replica.cards.b = card('b', { blocks: ['a'] })
    const actions = useActions()

    actions.completeCard(replica.cards.b, true)
    expect(replica.cards.a!.blocked_by).toEqual([{ id: 'b', done: true }])
    actions.completeCard(replica.cards.b!, false)
    expect(replica.cards.a!.blocked_by).toEqual([{ id: 'b', done: false }])
    actions.archiveCard(replica.cards.b!, true)
    expect(replica.cards.a!.blocked_by).toEqual([{ id: 'b', done: true }])
  })
})
