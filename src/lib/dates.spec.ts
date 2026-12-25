import { describe, expect, it } from 'vitest'
import { dueState, fromLocalInputs, toLocalInputs } from './dates'

describe('dueState', () => {
  const now = Date.parse('2026-12-05T10:00:00Z')
  it.each([
    [null, null, 'none'],
    ['2026-12-01T10:00:00Z', '2026-12-01T09:00:00Z', 'done'],
    ['2026-12-05T09:00:00Z', null, 'overdue'],
    ['2026-12-05T20:00:00Z', null, 'soon'],
    ['2026-12-09T10:00:00Z', null, 'later'],
  ])('%s / %s → %s', (due, done, expected) => {
    expect(dueState(due, done, now)).toBe(expected)
  })

  it('convierte ida y vuelta entre ISO y la hora local', () => {
    const iso = fromLocalInputs('2026-12-24', '18:30')!
    expect(toLocalInputs(iso)).toEqual({ date: '2026-12-24', time: '18:30' })
  })
})
