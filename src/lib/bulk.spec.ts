import { describe, expect, it } from 'vitest'
import type { Card } from '@/api/types'
import { affected, commonBoard, undoOf } from './bulk'

const card = (overrides: Partial<Card> = {}) => ({
  id: 'a', board_id: 'b1', list_id: 'l1', position: 'a0', label_ids: [], member_ids: [], due_at: null, completed_at: null, archived_at: null, ...overrides,
}) as unknown as Card

describe('acciones en bloque', () => {
  it('solo cuenta las tarjetas que cambian de verdad', () => {
    const cards = [card({ id: '1', label_ids: ['urgente'] }), card({ id: '2' }), card({ id: '3', list_id: 'l2', completed_at: 'x' })]
    expect(affected(cards, { type: 'label', labelId: 'urgente', attached: true }).map((c) => c.id)).toEqual(['2', '3'])
    expect(affected(cards, { type: 'move', listId: 'l2' }).map((c) => c.id)).toEqual(['1', '2'])
    expect(affected(cards, { type: 'complete', completed: true }).map((c) => c.id)).toEqual(['1', '2'])
    expect(affected(cards, { type: 'due', dueAt: null })).toEqual([])
  })

  it('sabe si las tarjetas son de un solo tablero', () => {
    expect(commonBoard([card({ board_id: 'b1' }), card({ board_id: 'b1' })])).toBe('b1')
    expect(commonBoard([card({ board_id: 'b1' }), card({ board_id: 'b2' })])).toBeNull()
    expect(commonBoard([])).toBeNull()
  })

  it('guarda lo necesario para deshacer cada cambio', () => {
    const c = card({ id: 'x', list_id: 'l1', position: 'a5', due_at: '2026-12-20T09:00:00Z', member_ids: ['ana'] })
    expect(undoOf(c, { type: 'move', listId: 'l2' })).toEqual({ type: 'move', cardId: 'x', listId: 'l1', position: 'a5' })
    expect(undoOf(c, { type: 'due', dueAt: null })).toEqual({ type: 'due', cardId: 'x', dueAt: '2026-12-20T09:00:00Z' })
    expect(undoOf(c, { type: 'member', userId: 'ana', attached: false })).toEqual({ type: 'member', cardId: 'x', userId: 'ana', attached: true })
    expect(undoOf(c, { type: 'member', userId: 'ana', attached: true })).toBeNull()
    expect(undoOf(c, { type: 'archive' })).toEqual({ type: 'archive', cardId: 'x' })
  })
})
