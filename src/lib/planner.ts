/*
 * Cálculos del Planificador en hora local (docs/planificador.md). Sumar días con setDate
 * mantiene la medianoche aunque haya cambio de horario.
 */

interface Dated {
  due_at?: string | null
  start_at?: string | null
  completed_at?: string | null
}

/** Medianoche local del día de `date`. */
export function startOfDay(date: Date): Date {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

/** Clave `AAAA-MM-DD` del día local. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Instante con el que cuenta una tarjeta: su vencimiento o, si no tiene, su inicio. */
export function plannerDate(card: Dated): Date | null {
  const iso = card.due_at ?? card.start_at
  return iso ? new Date(iso) : null
}

/** Sin completar y con el vencimiento antes de `since`. */
export function isOverdue(card: Dated, since: Date): boolean {
  return !card.completed_at && !!card.due_at && new Date(card.due_at).getTime() < since.getTime()
}

/** Si la hora es significativa (no la medianoche de una fecha sin hora). */
export function hasTime(date: Date): boolean {
  return date.getHours() !== 0 || date.getMinutes() !== 0
}

/** Agrupa las tarjetas por su día local, en el orden en que llegan. */
export function groupByDay<T extends Dated>(cards: T[]): Map<string, T[]> {
  const days = new Map<string, T[]>()
  for (const card of cards) {
    const date = plannerDate(card)
    if (!date) continue
    const key = dayKey(date)
    days.set(key, [...(days.get(key) ?? []), card])
  }
  return days
}

/** Primer día de la semana del idioma (1 = lunes … 7 = domingo), como en Intl.Locale. */
export function firstDayOfWeek(locale: string): number {
  try {
    const intl = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const info = intl.getWeekInfo?.() ?? intl.weekInfo
    if (info?.firstDay) return info.firstDay
  } catch {
    // Idioma no válido: se usa la regla de abajo
  }
  return /^en(-us)?$/i.test(locale) ? 7 : 1
}

/** Días de la cuadrícula de un mes: semanas completas desde el primer día de la semana. */
export function monthGrid(year: number, month: number, firstDay: number): Date[] {
  const weekStart = firstDay % 7 // en Date, 0 es domingo
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  const start = addDays(first, -((first.getDay() - weekStart + 7) % 7))
  const end = addDays(last, (weekStart + 6 - last.getDay() + 7) % 7)
  const days: Date[] = []
  for (let day = start; day.getTime() <= end.getTime(); day = addDays(day, 1)) days.push(day)
  return days
}
