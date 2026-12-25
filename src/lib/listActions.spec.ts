import { describe, expect, it } from 'vitest'
import type { Card, CustomField } from '@/api/types'
import { dropPosition, formatSum, listCount, positionsAfter, reorderMoves, sortCards, sumFields } from './listActions'

const card = (id: string, over: Partial<Card> = {}): Card => ({
  id, board_id: 'b1', list_id: 'l1', inbox: false, title: id, description: null, description_version: 0, number: 1,
  position: 'a0', start_at: null, due_at: null, due_reminder_minutes: null, recurrence: null, completed_at: null, cover: null,
  is_template: false, mirror_of_id: null, archived_at: null, created_by: null, label_ids: [], member_ids: [], custom_fields: [],
  blocked_by: [], blocks: [], badges: { comments: 0, attachments: 0, checklist_items: 0, checklist_items_checked: 0 }, version: 1,
  created_at: '2026-12-01T10:00:00Z', updated_at: '', ...over,
} as Card)

const field = (over: Partial<CustomField> = {}): CustomField => ({
  id: 'hours', board_id: 'b1', name: 'Horas', type: 'number', options: [], show_on_front: false, sum_in_lists: true, unit: 'h', position: 'a0', version: 1, ...over,
})

/** Aplica los movimientos y devuelve los ids en el orden resultante. */
function apply(cards: Card[], moves: { id: string; position: string }[]): string[] {
  const positions = new Map(cards.map((c) => [c.id, c.position]))
  for (const m of moves) positions.set(m.id, m.position)
  return [...positions.entries()].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(([id]) => id)
}

describe('ordenar una lista', () => {
  const list = [
    card('c', { title: 'Cartel', due_at: '2026-12-20T09:00:00Z', created_at: '2026-12-03T10:00:00Z', position: 'a0' }),
    card('a', { title: 'árbol 10', due_at: null, created_at: '2026-12-01T10:00:00Z', position: 'a1' }),
    card('b', { title: 'Árbol 9', due_at: '2026-12-18T09:00:00Z', created_at: '2026-12-02T10:00:00Z', position: 'a2' }),
    card('d', { title: 'dado', due_at: null, created_at: '2026-12-04T10:00:00Z', position: 'a3' }),
  ]

  it('por vencimiento (sin fecha al final, en su orden), nombre y creación', () => {
    expect(sortCards(list, 'due', 'es').map((c) => c.id)).toEqual(['b', 'c', 'a', 'd'])
    // Sin distinguir tildes ni mayúsculas, y los números como números
    expect(sortCards(list, 'name', 'es').map((c) => c.id)).toEqual(['b', 'a', 'c', 'd'])
    expect(sortCards(list, 'newest', 'es').map((c) => c.id)).toEqual(['d', 'c', 'b', 'a'])
    expect(sortCards(list, 'oldest', 'es').map((c) => c.id)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('ordena una espejo por su original', () => {
    const original = card('o', { title: 'Zeta' })
    const mirror = card('m', { title: '', mirror_of_id: 'o', position: 'a0' })
    const other = card('x', { title: 'Alfa', position: 'a1' })
    expect(sortCards([mirror, other], 'name', 'es', (c) => (c.id === 'm' ? original : c)).map((c) => c.id)).toEqual(['x', 'm'])
  })

  it('mueve solo las que no están ya en orden y el resultado queda ordenado', () => {
    const sorted = sortCards(list, 'oldest', 'es')
    const moves = reorderMoves(list, sorted)
    // a, b y d ya están en orden creciente: solo se mueve «c»
    expect(moves.map((m) => m.id)).toEqual(['c'])
    expect(apply(list, moves)).toEqual(['a', 'b', 'c', 'd'])
    // Ya ordenada: nada que mover
    const again = list.map((c) => ({ ...c, position: moves.find((m) => m.id === c.id)?.position ?? c.position }))
    expect(reorderMoves(sortCards(again, 'oldest', 'es'), sortCards(again, 'oldest', 'es'))).toEqual([])
  })

  it('ordena del revés con posiciones válidas, también con posiciones repetidas', () => {
    const many = Array.from({ length: 30 }, (_, i) => card(`c${i}`, { position: i < 10 ? 'a5' : `a${String.fromCharCode(97 + i)}` }))
    const reversed = [...many].reverse()
    const moves = reorderMoves(many, reversed)
    expect(apply(many, moves)).toEqual(reversed.map((c) => c.id))
  })

  it('da posiciones seguidas al final de una lista', () => {
    const keys = positionsAfter('a5', 3)
    expect(keys).toHaveLength(3)
    expect([...keys].sort()).toEqual(keys)
    expect(keys[0]! > 'a5').toBe(true)
    expect(positionsAfter(null, 2)[0]).toBe('a0')
  })
})

describe('soltar una tarjeta con el filtro puesto', () => {
  const all = [{ id: 'd', position: 'a0' }, { id: 'c', position: 'a1' }, { id: 'b', position: 'a2' }, { id: 'a', position: 'a3' }]
  const visible = [all[1]!, all[3]!] // «c» y «a»; «d» y «b» están ocultas

  it('la pone junto a sus vecinas visibles sin tocar las ocultas ni repetir posiciones', () => {
    // Arriba del todo de lo visible: justo antes de «c» (después de la oculta «d»)
    const top = dropPosition(all, visible, 0)
    expect(top > 'a0' && top < 'a1').toBe(true)
    // Entre «c» y «a»: justo después de «c» (antes de la oculta «b»)
    const middle = dropPosition(all, visible, 1)
    expect(middle > 'a1' && middle < 'a2').toBe(true)
    // Al final de lo visible: después de «a»
    expect(dropPosition(all, visible, 2) > 'a3').toBe(true)
    // Sin nada visible: al final de la lista
    expect(dropPosition(all, [], 0) > 'a3').toBe(true)
  })

  it('sin filtro es lo de siempre: entre sus vecinas', () => {
    const p = dropPosition(all, all, 2)
    expect(p > 'a1' && p < 'a2').toBe(true)
    expect(dropPosition(all, all, 0) < 'a0').toBe(true)
  })
})

describe('contador y límite de tarjetas', () => {
  const of = (n: number, total: number) => `${n} de ${total}`
  it('dice cuántas hay, cuántas se ven con el filtro y si se pasa del límite', () => {
    expect(listCount(12, null, null, of)).toEqual({ text: '12', over: false })
    expect(listCount(12, null, 15, of)).toEqual({ text: '12 / 15', over: false })
    expect(listCount(15, null, 15, of)).toEqual({ text: '15 / 15', over: false })
    expect(listCount(16, null, 15, of)).toEqual({ text: '16 / 15', over: true })
    expect(listCount(12, 3, null, of)).toEqual({ text: '3 de 12', over: false })
    // El aviso cuenta todas las de la lista, no solo las que deja ver el filtro
    expect(listCount(12, 3, 10, of)).toEqual({ text: '3 de 12 / 10', over: true })
  })
})

describe('suma de campos de número', () => {
  it('suma los campos marcados, sin espejo ni plantillas, y sin decimales de más', () => {
    const fields = [field(), field({ id: 'pts', name: 'Puntos', unit: null }), field({ id: 'txt', type: 'text', sum_in_lists: true }), field({ id: 'off', sum_in_lists: false })]
    const cards = [
      card('a', { custom_fields: [{ field_id: 'hours', value: 0.1 }, { field_id: 'pts', value: 3 }] }),
      card('b', { custom_fields: [{ field_id: 'hours', value: 0.2 }, { field_id: 'txt', value: '5' }] }),
      card('m', { mirror_of_id: 'a', custom_fields: [{ field_id: 'hours', value: 10 }] }),
      card('t', { is_template: true, custom_fields: [{ field_id: 'hours', value: 10 }] }),
    ]
    const sums = sumFields(cards, fields)
    expect(sums.map((s) => [s.field.id, s.total, s.count])).toEqual([['hours', 0.3, 2], ['pts', 3, 1]])
    expect(formatSum(sums[0]!, 'es')).toBe('0,3 h')
    expect(formatSum(sums[1]!, 'en')).toBe('Puntos: 3')
    expect(sumFields(cards, [field({ sum_in_lists: false })])).toEqual([])
  })
})
