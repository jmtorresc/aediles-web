/** Estado de la fecha de vencimiento de una tarjeta, para colorear su indicador. */
export function dueState(dueAt: string | null | undefined, completedAt: string | null | undefined, now = Date.now()):
  'none' | 'done' | 'overdue' | 'soon' | 'later' {
  if (!dueAt) return 'none'
  if (completedAt) return 'done'
  const due = new Date(dueAt).getTime()
  if (due < now) return 'overdue'
  if (due - now < 24 * 3600 * 1000) return 'soon'
  return 'later'
}

/** Convierte una fecha ISO a los valores de <input type="date"> y <input type="time"> en hora local. */
export function toLocalInputs(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: '', time: '09:00' }
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

export function fromLocalInputs(date: string, time: string): string | null {
  if (!date) return null
  return new Date(`${date}T${time || '09:00'}:00`).toISOString()
}
