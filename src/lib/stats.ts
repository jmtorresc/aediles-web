/**
 * Estadísticas de un tablero (docs/personalizacion.md#estadísticas, GET /boards/{id}/stats) y las
 * cuentas que necesitan sus gráficos: escalas «redondas», marcas de los ejes y barras ordenadas.
 */
export interface BoardStats {
  generated_at: string
  totals: { open: number; completed: number; archived: number; overdue: number; due_week: number; no_due: number; blocked: number }
  lists: { id: string; name: string; open: number; completed: number; overdue: number; avg_days_in_list: number | null }[]
  labels: { id: string; name: string | null; color: string; count: number }[]
  members: { id: string; name: string; count: number }[]
  weekly: { week: string; created: number; completed: number }[]
  /** Campos de número que se suman (docs/personalizacion.md#suma-de-campos): total, por lista y por persona. */
  sums?: FieldSumStats[]
}

export interface FieldSumStats {
  id: string
  name: string
  unit: string | null
  total: number
  lists: { id: string; total: number }[]
  members: { id: string; total: number }[]
}

/** Las filas de una suma por lista en el orden del tablero, con su nombre (las listas sin valores, fuera). */
export function sumRowsByList(sum: FieldSumStats, lists: { id: string; name: string }[]): { id: string; name: string; total: number }[] {
  const totals = new Map(sum.lists.map((l) => [l.id, l.total]))
  return lists.filter((l) => totals.has(l.id)).map((l) => ({ id: l.id, name: l.name, total: totals.get(l.id)! }))
}

/** Máximo «redondo» de un eje (1, 2, 5 × 10ⁿ) que cubre el mayor valor; nunca 0. */
export function niceMax(max: number): number {
  if (!(max > 0)) return 1
  const exponent = 10 ** Math.floor(Math.log10(max))
  const step = [1, 2, 5, 10].find((s) => s * exponent >= max) ?? 10
  return step * exponent
}

/**
 * Marcas enteras del eje desde 0 con un paso «redondo» (1, 2, 5 × 10ⁿ), unas `count` como mucho;
 * la última es el máximo del eje y cubre `max`.
 */
export function ticks(max: number, count = 4): number[] {
  const step = Math.max(1, niceMax(Math.max(0, max) / count))
  const top = Math.max(step, Math.ceil(Math.max(0, max) / step) * step)
  const out: number[] = []
  for (let v = 0; v <= top; v += step) out.push(v)
  return out
}

/** Filas de barras ordenadas de mayor a menor (las del mismo valor, por nombre). */
export function ranked<T extends { count: number }>(rows: T[], name: (row: T) => string): T[] {
  return [...rows].sort((a, b) => b.count - a.count || name(a).localeCompare(name(b)))
}

/** Anchura de una barra en porcentaje de su máximo (una barra con valor nunca desaparece del todo). */
export function barPercent(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0
  return Math.max(2, Math.min(100, (value / max) * 100))
}

/** Puntos de una serie en un plano de `width` × `height` con el eje Y hasta `max`. */
export function seriesPoints(values: number[], width: number, height: number, max: number): { x: number; y: number }[] {
  const n = values.length
  return values.map((v, i) => ({
    x: n <= 1 ? width / 2 : (i / (n - 1)) * width,
    y: height - (Math.max(0, v) / (max || 1)) * height,
  }))
}

/** Trazo SVG de una línea por los puntos. */
export function linePath(points: { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

/** Índice del dato más cercano a una x del plano (para el cursor y el teclado). */
export function nearestIndex(x: number, width: number, n: number): number {
  if (n <= 1) return 0
  return Math.max(0, Math.min(n - 1, Math.round((x / width) * (n - 1))))
}
