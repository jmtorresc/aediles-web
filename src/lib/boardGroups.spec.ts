import { describe, expect, it } from 'vitest'
import { normalize, regularBoards, switchableBoards, templateBoards } from './boardGroups'

const board = (id: string, name: string, extra: Partial<{ workspace_id: string; is_template: boolean; closed_at: string | null; starred: boolean }> = {}) =>
  ({ id, name, workspace_id: 'w1', is_template: false, closed_at: null, starred: false, ...extra })

const boards = [
  board('b1', 'Ventas'),
  board('t1', 'Plantilla de viaje', { is_template: true }),
  board('b2', 'Álbum'),
  board('c1', 'Cerrado', { closed_at: '2026-12-01T00:00:00Z' }),
  board('t2', 'Kanban base', { is_template: true }),
  board('o1', 'Otro espacio', { workspace_id: 'w2' }),
  board('t3', 'Plantilla ajena', { workspace_id: 'w2', is_template: true }),
]

describe('tableros y plantillas por separado', () => {
  it('los tableros de un espacio no incluyen las plantillas ni los cerrados', () => {
    expect(regularBoards(boards, 'w1').map((b) => b.id)).toEqual(['b2', 'b1'])
  })

  it('las plantillas van aparte, por espacio o todas', () => {
    expect(templateBoards(boards, 'w1').map((b) => b.id)).toEqual(['t2', 't1'])
    expect(templateBoards(boards).map((b) => b.id)).toEqual(['t2', 't3', 't1'])
  })

  it('«Cambiar de tablero» ofrece los tableros sin plantillas, los destacados primero', () => {
    const list = switchableBoards([...boards, board('s1', 'Zeta destacado', { starred: true })])
    expect(list.map((b) => b.id)).toEqual(['s1', 'b2', 'o1', 'b1'])
  })

  it('filtra por nombre sin tener en cuenta mayúsculas ni tildes', () => {
    expect(switchableBoards(boards, 'ALBUM').map((b) => b.id)).toEqual(['b2'])
    expect(switchableBoards(boards, 'plantilla')).toEqual([])
    expect(normalize('  Árbol ')).toBe('arbol')
  })
})
