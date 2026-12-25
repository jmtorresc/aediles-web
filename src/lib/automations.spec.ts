import { describe, expect, it } from 'vitest'
import { cleanStep, isStepComplete, joinMinutes, newStep, paramsOf, splitMinutes } from './automations'

describe('automatizaciones', () => {
  it('crea pasos con valores de partida y sabe si les falta algo', () => {
    const move = newStep('action', 'move')
    expect(move).toEqual({ type: 'move', list_id: null, position: 'bottom' })
    expect(isStepComplete('action', move)).toBe(false)
    expect(isStepComplete('action', { ...move, list_id: 'l1' })).toBe(true)
    // Los opcionales no hacen falta
    expect(isStepComplete('trigger', newStep('trigger', 'card.moved'))).toBe(true)
    expect(isStepComplete('action', { type: 'comment', text: '  ' })).toBe(false)
  })

  it('en las programadas solo pide el día de la semana o del mes que toca', () => {
    const daily = newStep('trigger', 'schedule')
    expect(paramsOf('trigger', daily).map((p) => p.key)).toEqual(['every', 'time', 'list_id'])
    expect(paramsOf('trigger', { ...daily, every: 'week' }).map((p) => p.key)).toEqual(['every', 'weekday', 'time', 'list_id'])
    expect(paramsOf('trigger', { ...daily, every: 'month' }).map((p) => p.key)).toEqual(['every', 'day', 'time', 'list_id'])
  })

  it('envía solo los parámetros del tipo y sin los opcionales vacíos', () => {
    expect(cleanStep('trigger', { type: 'card.moved', list_id: null, label_id: 'x' })).toEqual({ type: 'card.moved' })
    expect(cleanStep('trigger', { type: 'schedule', every: 'day', time: '09:00', weekday: 3, day: 2, list_id: 'l' }))
      .toEqual({ type: 'schedule', every: 'day', time: '09:00', list_id: 'l' })
    expect(cleanStep('action', { type: 'add_checklist', title: 'T', items: [' a ', '', 'b'] }))
      .toEqual({ type: 'add_checklist', title: 'T', items: ['a', 'b'] })
  })

  it('pasa los minutos a la unidad más cómoda y vuelve', () => {
    expect(splitMinutes(1440)).toEqual({ amount: 1, unit: 'days' })
    expect(splitMinutes(120)).toEqual({ amount: 2, unit: 'hours' })
    expect(splitMinutes(45)).toEqual({ amount: 45, unit: 'minutes' })
    expect(joinMinutes(3, 'hours')).toBe(180)
  })
})

describe('botones', () => {
  it('el de tarjeta no pide lista y el de tablero sí', () => {
    const card = newStep('trigger', 'button')
    expect(card.scope).toBe('card')
    expect(paramsOf('trigger', card).map((p) => p.key)).toEqual(['scope'])
    expect(cleanStep('trigger', { ...card, list_id: 'l1' })).toEqual({ type: 'button', scope: 'card' })

    const board = { ...card, scope: 'board', list_id: null }
    expect(paramsOf('trigger', board).map((p) => p.key)).toEqual(['scope', 'list_id'])
    expect(isStepComplete('trigger', board)).toBe(false)
    expect(cleanStep('trigger', { ...board, list_id: 'l1' })).toEqual({ type: 'button', scope: 'board', list_id: 'l1' })
  })
})
