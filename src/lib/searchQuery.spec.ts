import { describe, expect, it } from 'vitest'
import { matches, parseQuery, type MatchTarget } from './searchQuery'

/** Los mismos casos que la API (Api/tests/Feature/CardNumbersAndSearchTest.php), sobre lo cargado. */
const base: MatchTarget = { title: '', blocked: false, labels: [], members: [], list: null, board: null }
const now = new Date('2026-12-16T10:00:00')
const cards: Record<string, MatchTarget> = {
  demo: {
    ...base, title: 'Preparar la demo', number: 1, due_at: '2026-12-16T12:00:00', list: 'Pendientes', board: 'Lanzamiento',
    labels: [{ name: 'Urgente', color: 'red' }], members: [{ id: 'yo', name: 'Ana García', username: 'ana' }],
  },
  antigua: { ...base, title: 'Demo antigua', number: 2, completed_at: '2026-12-15T09:00:00', due_at: '2026-12-13T09:00:00', list: 'Hecho', board: 'Lanzamiento' },
  factura: { ...base, title: 'Revisar la factura', number: 3, due_at: '2026-12-15T09:00:00', list: 'Pendientes', board: 'Lanzamiento', blocked: true },
  archivada: { ...base, title: 'Archivada', number: 4, archived_at: '2026-12-10T09:00:00', list: 'Pendientes', board: 'Lanzamiento' },
}
const search = (q: string) => Object.entries(cards).filter(([, c]) => matches(parseQuery(q), c, 'yo', now)).map(([k]) => k).sort()

describe('parseQuery', () => {
  it('separa el texto de los filtros, en español o inglés y con comillas', () => {
    const q = parseQuery('demo etiqueta:urgente miembro:@ana lista:"En proceso" vence:hoy es:vencida #42 nota:algo')
    expect(q.words).toEqual(['demo', 'nota algo'])
    expect(q.labels).toEqual(['urgente'])
    expect(q.members).toEqual(['@ana'])
    expect(q.lists).toEqual(['En proceso'])
    expect(q.due).toBe('today')
    expect(q.is).toEqual(['overdue'])
    expect(q.numbers).toEqual([42])
    expect(parseQuery('label:red is:blocked due:mañana').is).toEqual(['blocked'])
    expect(parseQuery('vence:mañana').due).toBe('tomorrow')
  })
})

describe('matches', () => {
  it('filtra como la API', () => {
    expect(search('etiqueta:urgente')).toEqual(['demo'])
    expect(search('label:rojo')).toEqual(['demo'])
    expect(search('miembro:yo')).toEqual(['demo'])
    expect(search('member:@ana')).toEqual(['demo'])
    expect(search('lista:hecho')).toEqual(['antigua'])
    expect(search('demo es:completada')).toEqual(['antigua'])
    expect(search('es:vencida')).toEqual(['factura'])
    expect(search('vence:hoy')).toEqual(['demo'])
    expect(search('es:archivada')).toEqual(['archivada'])
    expect(search('es:bloqueada')).toEqual(['factura'])
    expect(search('#3')).toEqual(['factura'])
    expect(search('tablero:lanz demo')).toEqual(['antigua', 'demo'])
    expect(search('preparar:demo')).toEqual(['demo'])
  })

  it('ignora tildes y mayúsculas y cada palabra cuenta como prefijo', () => {
    expect(search('PREP dem')).toEqual(['demo'])
    expect(search('revisar factúra')).toEqual(['factura'])
  })
})
