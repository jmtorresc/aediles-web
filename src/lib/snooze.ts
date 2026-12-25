/**
 * Posponer el vencimiento y recordatorios personales (docs/personalizacion.md#recordatorios-personales).
 * Todo en la hora local del navegador.
 */

export type SnoozeOption = 'tomorrow' | 'monday' | 'week' | 'day'
export const SNOOZE_OPTIONS: Exclude<SnoozeOption, 'day'>[] = ['tomorrow', 'monday', 'week']

function atTimeOf(day: Date, time: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes(), 0, 0)
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes(), date.getSeconds(), 0)
}

/** El próximo lunes (si hoy es lunes, el de la semana que viene). */
function nextMonday(now: Date): Date {
  const days = ((8 - now.getDay()) % 7) || 7
  return addDays(now, days)
}

/**
 * Vencimiento pospuesto, con la misma hora que tenía:
 *  - `tomorrow`: mañana; `monday`: el próximo lunes (respecto a hoy);
 *  - `week` / `day`: una semana / un día más tarde que el vencimiento, o que hoy si ya pasó.
 */
export function snoozeDue(dueIso: string, option: SnoozeOption, now = new Date()): string {
  const due = new Date(dueIso)
  const todayAtDue = atTimeOf(now, due)
  const from = due.getTime() > now.getTime() ? due : todayAtDue
  switch (option) {
    case 'tomorrow': return addDays(todayAtDue, 1).toISOString()
    case 'monday': return atTimeOf(nextMonday(now), due).toISOString()
    case 'week': return addDays(from, 7).toISOString()
    case 'day': return addDays(from, 1).toISOString()
  }
}

export type ReminderOption = 'evening' | 'tomorrow' | 'monday'

/** Hora de «esta tarde» y hasta cuándo se ofrece (luego ya no tiene sentido). */
const EVENING_HOUR = 18
const EVENING_UNTIL = 17

/** Opciones rápidas del recordatorio personal que tienen sentido ahora, con su fecha. */
export function reminderOptions(now = new Date()): { option: ReminderOption; at: Date }[] {
  const options: { option: ReminderOption; at: Date }[] = []
  if (now.getHours() < EVENING_UNTIL) options.push({ option: 'evening', at: new Date(now.getFullYear(), now.getMonth(), now.getDate(), EVENING_HOUR, 0) })
  const tomorrow = addDays(now, 1)
  options.push({ option: 'tomorrow', at: new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 9, 0) })
  const monday = nextMonday(now)
  options.push({ option: 'monday', at: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 9, 0) })
  return options
}

/** «Posponer un día» desde el aviso de un recordatorio: otra vez dentro de 24 horas. */
export function remindAgain(now = new Date()): string {
  return new Date(now.getTime() + 24 * 3600 * 1000).toISOString()
}
