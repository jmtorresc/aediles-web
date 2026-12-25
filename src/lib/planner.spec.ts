import { describe, expect, it } from 'vitest'
import { addDays, dayKey, firstDayOfWeek, groupByDay, isOverdue, monthGrid, plannerDate, startOfDay } from './planner'

describe('planificador', () => {
  it('cuenta cada tarjeta en su vencimiento o, si no tiene, en su inicio', () => {
    expect(plannerDate({ due_at: '2026-12-20T10:00:00Z', start_at: '2026-12-01T10:00:00Z' })?.toISOString()).toBe('2026-12-20T10:00:00.000Z')
    expect(plannerDate({ start_at: '2026-12-01T10:00:00Z' })?.toISOString()).toBe('2026-12-01T10:00:00.000Z')
    expect(plannerDate({})).toBeNull()
  })

  it('agrupa por día local y deja fuera las que no tienen fecha', () => {
    const cards: { id: string; due_at?: string; start_at?: string }[] = [
      { id: 'a', due_at: new Date(2026, 11, 7, 9).toISOString() },
      { id: 'b', start_at: new Date(2026, 11, 7, 23, 30).toISOString() },
      { id: 'c', due_at: new Date(2026, 11, 8, 0, 0).toISOString() },
      { id: 'd' },
    ]
    const days = groupByDay(cards)
    expect([...days.keys()]).toEqual(['2026-12-07', '2026-12-08'])
    expect(days.get('2026-12-07')?.map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('suma días sin perder la medianoche', () => {
    const day = startOfDay(new Date(2026, 2, 28, 15))
    expect(dayKey(addDays(day, 1))).toBe('2026-03-29')
    expect(addDays(day, 2).getHours()).toBe(0)
  })

  it('marca como atrasadas las pendientes que vencieron antes', () => {
    const today = new Date(2026, 11, 10)
    expect(isOverdue({ due_at: new Date(2026, 11, 9).toISOString() }, today)).toBe(true)
    expect(isOverdue({ due_at: new Date(2026, 11, 9).toISOString(), completed_at: '2026-12-09T10:00:00Z' }, today)).toBe(false)
    expect(isOverdue({ start_at: new Date(2026, 11, 1).toISOString() }, today)).toBe(false)
  })

  it('arma la cuadrícula del mes con semanas completas', () => {
    // Diciembre de 2026 empieza en martes y acaba en jueves
    const monday = monthGrid(2026, 11, 1)
    expect(dayKey(monday[0]!)).toBe('2026-11-30')
    expect(dayKey(monday.at(-1)!)).toBe('2027-01-03')
    expect(monday).toHaveLength(35)
    const sunday = monthGrid(2026, 11, 7)
    expect(dayKey(sunday[0]!)).toBe('2026-11-29')
    expect(dayKey(sunday.at(-1)!)).toBe('2027-01-02')
  })

  it('empieza la semana en lunes en español y en domingo en inglés de EE. UU.', () => {
    expect(firstDayOfWeek('es')).toBe(1)
    expect(firstDayOfWeek('en-US')).toBe(7)
  })
})
