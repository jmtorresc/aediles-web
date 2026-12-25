import { describe, expect, it } from 'vitest'
import type { Card, Label } from '@/api/types'
import { cardMatcher, isQuickActive, quickToken, toggleQuick, type FilterContext } from './boardFilter'

const card = (over: Partial<Card>): Card => ({
  id: 'c1', board_id: 'b1', list_id: 'l1', inbox: false, title: 'Tarjeta', description: null, description_version: 0, number: 1,
  position: 'a0', start_at: null, due_at: null, due_reminder_minutes: null, recurrence: null, completed_at: null, cover: null,
  is_template: false, mirror_of_id: null, archived_at: null, created_by: null, label_ids: [], member_ids: [], custom_fields: [],
  blocked_by: [], blocks: [], badges: { comments: 0, attachments: 0, checklist_items: 0, checklist_items_checked: 0 }, version: 1,
  created_at: '2026-12-01T10:00:00Z', updated_at: '', ...over,
} as Card)

const labels: Record<string, Pick<Label, 'name' | 'color'>> = {
  urgent: { name: 'Muy urgente', color: 'red' },
  green: { name: null, color: 'green' },
}
const cards: Record<string, Card> = {}
const ctx: FilterContext = {
  label: (id) => labels[id],
  user: (id) => ({ me: { id: 'me', name: 'Ana', username: 'ana' }, bob: { id: 'bob', name: 'Bruno' } })[id],
  listName: (id) => (id === 'l1' ? 'Pendiente' : id === 'l2' ? 'Hecho' : null),
  boardName: () => 'Aediles',
  original: (c) => (c.mirror_of_id ? cards[c.mirror_of_id] : undefined),
}
const now = new Date('2026-12-17T12:00:00Z')
const matcher = (query: string) => cardMatcher(query, ctx, 'me', now)!

describe('filtro del tablero', () => {
  it('no filtra nada con la consulta vacía', () => {
    expect(cardMatcher('   ', ctx, 'me', now)).toBeNull()
  })

  it('filtra por texto, persona, etiqueta, vencimiento y lista con la sintaxis de la búsqueda', () => {
    const mine = card({ title: 'Preparar la demo', member_ids: ['me'], label_ids: ['urgent'], due_at: '2026-12-16T09:00:00Z' })
    const other = card({ id: 'c2', title: 'Escribir la documentación', member_ids: ['bob'], label_ids: ['green'], list_id: 'l2' })
    expect(matcher('demo')(mine)).toBe(true)
    expect(matcher('demo')(other)).toBe(false)
    expect(matcher('miembro:yo')(mine)).toBe(true)
    expect(matcher('member:me')(other)).toBe(false)
    expect(matcher('etiqueta:"Muy urgente"')(mine)).toBe(true)
    expect(matcher('etiqueta:verde')(other)).toBe(true)
    expect(matcher('es:vencida')(mine)).toBe(true)
    expect(matcher('es:vencida')(card({ due_at: '2026-12-16T09:00:00Z', completed_at: '2026-12-16T10:00:00Z' }))).toBe(false)
    expect(matcher('lista:hecho')(other)).toBe(true)
    expect(matcher('#1')(mine)).toBe(true)
  })

  it('filtra una espejo por el contenido de su original, pero por la lista donde está', () => {
    cards.orig = card({ id: 'orig', title: 'Original con contenido', member_ids: ['me'], list_id: 'l2' })
    const mirror = card({ id: 'm1', title: '', mirror_of_id: 'orig', list_id: 'l1' })
    expect(matcher('original miembro:yo')(mirror)).toBe(true)
    expect(matcher('lista:pendiente')(mirror)).toBe(true)
    expect(matcher('lista:hecho')(mirror)).toBe(false)
  })
})

describe('chips rápidos del filtro', () => {
  it('escriben su filtro en el idioma de la interfaz', () => {
    expect(quickToken({ kind: 'mine' }, 'es')).toBe('miembro:yo')
    expect(quickToken({ kind: 'overdue' }, 'en')).toBe('is:overdue')
    expect(quickToken({ kind: 'label', label: labels.urgent! }, 'es')).toBe('etiqueta:"Muy urgente"')
    // Sin nombre, por su color
    expect(quickToken({ kind: 'label', label: labels.green! }, 'es')).toBe('etiqueta:verde')
    expect(quickToken({ kind: 'label', label: labels.green! }, 'en')).toBe('label:green')
  })

  it('se ponen y se quitan sin tocar el resto del texto, en cualquier idioma', () => {
    let q = toggleQuick('informe', { kind: 'mine' }, 'es')
    expect(q).toBe('informe miembro:yo')
    expect(isQuickActive(q, { kind: 'mine' })).toBe(true)
    q = toggleQuick(q, { kind: 'label', label: labels.urgent! }, 'es')
    expect(q).toBe('informe miembro:yo etiqueta:"Muy urgente"')
    expect(isQuickActive(q, { kind: 'label', label: labels.urgent! })).toBe(true)
    expect(isQuickActive(q, { kind: 'label', label: labels.green! })).toBe(false)
    q = toggleQuick(q, { kind: 'mine' }, 'es')
    expect(q).toBe('informe etiqueta:"Muy urgente"')
    // Escrito en inglés a mano, el chip lo reconoce y lo quita
    expect(isQuickActive('member:me vence:vencida', { kind: 'overdue' })).toBe(true)
    expect(toggleQuick('member:me is:overdue', { kind: 'overdue' }, 'es')).toBe('member:me')
    expect(toggleQuick('label:green', { kind: 'label', label: labels.green! }, 'es')).toBe('')
  })
})
