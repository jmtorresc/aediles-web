import { describe, expect, it } from 'vitest'
import type { Card } from '@/api/types'
import { canBlock, isBlocked } from './dependencies'

const card = (overrides: Partial<Card> = {}) => ({
  id: 'a', board_id: 'b1', list_id: 'l1', inbox: false, mirror_of_id: null, blocked_by: [], blocks: [], ...overrides,
}) as unknown as Card

describe('dependencias', () => {
  it('está bloqueada si alguna de las que la bloquean sigue pendiente', () => {
    expect(isBlocked(card())).toBe(false)
    expect(isBlocked(card({ blocked_by: [{ id: 'x', done: true }] }))).toBe(false)
    expect(isBlocked(card({ blocked_by: [{ id: 'x', done: true }, { id: 'y', done: false }] }))).toBe(true)
  })

  it('no ofrece como bloqueo la propia tarjeta, espejos, la bandeja, las que ya la bloquean ni las que dependen de ella', () => {
    const me = card({ blocked_by: [{ id: 'ya', done: false }], blocks: ['depende'] })
    expect(canBlock(me, card({ id: 'otra' }))).toBe(true)
    expect(canBlock(me, card({ id: 'a' }))).toBe(false)
    expect(canBlock(me, card({ id: 'ya' }))).toBe(false)
    expect(canBlock(me, card({ id: 'depende' }))).toBe(false)
    expect(canBlock(me, card({ id: 'espejo', mirror_of_id: 'otra' }))).toBe(false)
    expect(canBlock(me, card({ id: 'bandeja', board_id: null, inbox: true }))).toBe(false)
  })
})
