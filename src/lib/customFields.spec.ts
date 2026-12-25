import { describe, expect, it } from 'vitest'
import type { CustomField } from '@/api/types'
import { formatValue, frontFields, parseNumber, valueOf } from './customFields'

const field = (over: Partial<CustomField>): CustomField => ({
  id: 'f1', board_id: 'b1', name: 'Campo', type: 'text', options: [], show_on_front: false, sum_in_lists: false, unit: null, position: 'a0', version: 1, ...over,
})

describe('campos personalizados', () => {
  it('lee los números como los escribe cada idioma', () => {
    expect(parseNumber('1.234,5', 'es')).toBe(1234.5)
    expect(parseNumber('12,75', 'es')).toBe(12.75)
    expect(parseNumber('1,234.5', 'en')).toBe(1234.5)
    expect(parseNumber(' -3 ', 'en')).toBe(-3)
    expect(parseNumber('', 'es')).toBeNull()
    expect(parseNumber('12abc', 'es')).toBeNull()
    expect(parseNumber('1e20', 'en')).toBeNull()
  })

  it('presenta cada tipo de valor', () => {
    const date = (d: Date) => d.toISOString().slice(0, 10)
    expect(formatValue(field({ type: 'number' }), 1234.5, 'es', date)).toBe('1234,5')
    expect(formatValue(field({ type: 'number' }), 12345.5, 'en', date)).toBe('12,345.5')
    expect(formatValue(field({ type: 'date' }), '2026-12-20T09:00:00.000000Z', 'es', date)).toBe('2026-12-20')
    expect(formatValue(field({ type: 'checkbox', name: 'Revisado' }), true, 'es', date)).toBe('Revisado')
    expect(formatValue(field({ type: 'list', options: [{ id: 'o1', name: 'Alta', color: 'red' }] }), 'o1', 'es', date)).toBe('Alta')
    expect(formatValue(field({ type: 'list' }), 'borrada', 'es', date)).toBe('')
  })

  it('muestra en el frontal solo los campos marcados que tienen valor, en su orden', () => {
    const fields = [field({ id: 'a', show_on_front: true }), field({ id: 'b' }), field({ id: 'c', show_on_front: true })]
    const card = { custom_fields: [{ field_id: 'c', value: 'C' }, { field_id: 'b', value: 'B' }] }
    expect(frontFields(card, fields).map((f) => f.field.id)).toEqual(['c'])
    expect(valueOf(card, 'b')).toBe('B')
    expect(valueOf(card, 'a')).toBeNull()
  })
})
