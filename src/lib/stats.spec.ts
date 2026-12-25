import { describe, expect, it } from 'vitest'
import { barPercent, linePath, nearestIndex, niceMax, ranked, seriesPoints, ticks } from './stats'

describe('estadísticas', () => {
  it('redondea el máximo de los ejes y da marcas enteras', () => {
    expect([niceMax(0), niceMax(3), niceMax(7), niceMax(12), niceMax(48), niceMax(100)]).toEqual([1, 5, 10, 20, 50, 100])
    expect(ticks(7)).toEqual([0, 2, 4, 6, 8])
    expect(ticks(4)).toEqual([0, 1, 2, 3, 4])
    expect(ticks(0)).toEqual([0, 1])
    expect(ticks(40)).toEqual([0, 10, 20, 30, 40])
    expect(ticks(130)).toEqual([0, 50, 100, 150])
  })

  it('ordena las barras de mayor a menor y las mide sobre el máximo', () => {
    const rows = ranked([{ name: 'b', count: 2 }, { name: 'a', count: 5 }, { name: 'c', count: 2 }], (r) => r.name)
    expect(rows.map((r) => r.name)).toEqual(['a', 'b', 'c'])
    expect([barPercent(5, 5), barPercent(0, 5), barPercent(0.01, 5), barPercent(3, 0)]).toEqual([100, 0, 2, 0])
  })

  it('coloca las series en el plano y encuentra el punto más cercano', () => {
    const points = seriesPoints([0, 5, 10], 200, 100, 10)
    expect(points).toEqual([{ x: 0, y: 100 }, { x: 100, y: 50 }, { x: 200, y: 0 }])
    expect(linePath(points)).toBe('M0.0,100.0 L100.0,50.0 L200.0,0.0')
    expect([nearestIndex(0, 200, 3), nearestIndex(60, 200, 3), nearestIndex(190, 200, 3), nearestIndex(500, 200, 3)]).toEqual([0, 1, 2, 2])
  })
})
