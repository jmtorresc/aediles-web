import { describe, expect, it } from 'vitest'
import { reminderOptions, remindAgain, snoozeDue } from './snooze'

// Jueves 14 de enero de 2027, 11:20 (hora local)
const now = new Date(2027, 0, 14, 11, 20)
const local = (iso: string) => {
  const d = new Date(iso)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]
}

describe('snoozeDue', () => {
  const due = new Date(2027, 0, 15, 17, 30).toISOString()
  const overdue = new Date(2027, 0, 10, 8, 0).toISOString()

  it('pospone a mañana o al lunes conservando la hora del vencimiento', () => {
    expect(local(snoozeDue(due, 'tomorrow', now))).toEqual([2027, 1, 15, 17, 30])
    expect(local(snoozeDue(due, 'monday', now))).toEqual([2027, 1, 18, 17, 30])
    expect(local(snoozeDue(overdue, 'tomorrow', now))).toEqual([2027, 1, 15, 8, 0])
  })

  it('una semana o un día más tarde que el vencimiento, o que hoy si ya pasó', () => {
    expect(local(snoozeDue(due, 'week', now))).toEqual([2027, 1, 22, 17, 30])
    expect(local(snoozeDue(due, 'day', now))).toEqual([2027, 1, 16, 17, 30])
    expect(local(snoozeDue(overdue, 'week', now))).toEqual([2027, 1, 21, 8, 0])
    expect(local(snoozeDue(overdue, 'day', now))).toEqual([2027, 1, 15, 8, 0])
  })

  it('un lunes pospone al lunes siguiente', () => {
    const monday = new Date(2027, 0, 18, 10, 0)
    expect(local(snoozeDue(due, 'monday', monday))).toEqual([2027, 1, 25, 17, 30])
  })
})

describe('reminderOptions', () => {
  it('esta tarde, mañana a las 9 y el lunes a las 9', () => {
    expect(reminderOptions(now).map((o) => [o.option, o.at.getDate(), o.at.getHours()])).toEqual([
      ['evening', 14, 18], ['tomorrow', 15, 9], ['monday', 18, 9],
    ])
  })

  it('a última hora ya no ofrece «esta tarde»', () => {
    expect(reminderOptions(new Date(2027, 0, 14, 19, 0)).map((o) => o.option)).toEqual(['tomorrow', 'monday'])
  })

  it('volver a recordarlo es dentro de un día', () => {
    expect(new Date(remindAgain(now)).getTime() - now.getTime()).toBe(24 * 3600 * 1000)
  })
})
