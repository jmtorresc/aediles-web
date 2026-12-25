import type { Card, CustomField } from '@/api/types'
import { keyBetween } from '@/sync/fractionalIndex'

/**
 * Acciones de lista (docs/personalizacion.md#acciones-de-lista): ordenar, mover, archivar o
 * copiar todas sus tarjetas con las operaciones de siempre, tarjeta a tarjeta. Aquí, lo que se
 * puede calcular sin la réplica: el orden, las posiciones nuevas (moviendo las menos posibles),
 * el contador de la cabecera con el límite de tarjetas y la suma de los campos de número.
 */

export type SortBy = 'due' | 'name' | 'newest' | 'oldest'
export const SORTS: SortBy[] = ['due', 'name', 'newest', 'oldest']

type Positioned = { id: string; position: string }

/**
 * Las tarjetas ordenadas (copia). `view` da lo que se ve de cada una (la original de una espejo).
 * A igualdad, se queda el orden actual: ordenar dos veces no mueve nada.
 */
export function sortCards<T extends Card>(cards: T[], by: SortBy, locale: string, view: (card: T) => Card = (c) => c): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  const index = new Map(cards.map((c, i) => [c.id, i]))
  const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : Number.NaN)
  const compare = (a: T, b: T): number => {
    const va = view(a)
    const vb = view(b)
    switch (by) {
      case 'due': {
        const da = time(va.due_at)
        const db = time(vb.due_at)
        // Sin vencimiento, al final
        if (Number.isNaN(da) || Number.isNaN(db)) return Number.isNaN(da) === Number.isNaN(db) ? 0 : Number.isNaN(da) ? 1 : -1
        return da - db
      }
      case 'name': return collator.compare(va.title, vb.title)
      case 'newest': return (time(b.created_at) || 0) - (time(a.created_at) || 0)
      case 'oldest': return (time(a.created_at) || 0) - (time(b.created_at) || 0)
    }
  }
  return [...cards].sort((a, b) => compare(a, b) || index.get(a.id)! - index.get(b.id)!)
}

/** Índices (en `values`) de una subsecuencia creciente más larga. */
function longestIncreasing(values: number[]): Set<number> {
  const tails: number[] = []
  const previous: number[] = Array(values.length).fill(-1)
  for (let i = 0; i < values.length; i++) {
    let lo = 0
    let hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (values[tails[mid]!]! < values[i]!) lo = mid + 1
      else hi = mid
    }
    if (lo > 0) previous[i] = tails[lo - 1]!
    tails[lo] = i
  }
  const keep = new Set<number>()
  for (let i = tails.at(-1) ?? -1; i >= 0; i = previous[i]!) keep.add(i)
  return keep
}

/**
 * Posiciones nuevas para dejar `current` (en su orden de ahora) como `sorted`. Se quedan donde
 * están las de la subsecuencia más larga que ya está en orden y solo se mueven las demás, entre
 * sus vecinas: una lista casi ordenada se ordena con pocas operaciones.
 */
export function reorderMoves(current: Positioned[], sorted: Positioned[]): { id: string; position: string }[] {
  const rank = new Map(current.map((c, i) => [c.id, i]))
  const keep = longestIncreasing(sorted.map((c) => rank.get(c.id) ?? 0))
  const moves: { id: string; position: string }[] = []
  let previous: string | null = null
  for (let i = 0; i < sorted.length; i++) {
    const card = sorted[i]!
    if (keep.has(i)) {
      previous = card.position
      continue
    }
    // La siguiente que se queda marca el límite por arriba
    let next: string | null = null
    for (let j = i + 1; j < sorted.length; j++) {
      if (keep.has(j)) {
        next = sorted[j]!.position
        break
      }
    }
    const position: string = safeBetween(previous, next)
    moves.push({ id: card.id, position })
    previous = position
  }
  return moves
}

/** Clave entre dos; si chocan (posiciones repetidas), justo después de la anterior. */
function safeBetween(a: string | null, b: string | null): string {
  try {
    return keyBetween(a, b)
  } catch {
    return keyBetween(a, null)
  }
}

/**
 * Posición al soltar una tarjeta en el índice `index` de las que se ven (`visible`, sin ella). Sin
 * filtro, las que se ven son el principio de la lista: entre sus vecinas. Con filtro, justo
 * después de la visible anterior (o justo antes de la siguiente) en la lista completa (`all`, sin
 * ella): las ocultas conservan su sitio y no se repiten posiciones.
 */
export function dropPosition(all: Positioned[], visible: Positioned[], index: number): string {
  const prev = visible[index - 1]
  const next = visible[index]
  if (prev) {
    const after = all[all.findIndex((c) => c.id === prev.id) + 1]
    return safeBetween(prev.position, after?.position ?? null)
  }
  if (next) {
    const before = all[all.findIndex((c) => c.id === next.id) - 1]
    return safeBetween(before?.position ?? null, next.position)
  }
  return safeBetween(all.at(-1)?.position ?? null, null)
}

/** `n` posiciones seguidas después de `last` (o desde el principio). */
export function positionsAfter(last: string | null, n: number): string[] {
  const out: string[] = []
  let previous = last
  for (let i = 0; i < n; i++) {
    previous = keyBetween(previous, null)
    out.push(previous)
  }
  return out
}

// ---- Contador y límite de tarjetas (WIP) ----------------------------------------------------------

export interface ListCount {
  /** «12», «12 / 15», «3 de 12» o «3 de 12 / 15». */
  text: string
  /** Hay más tarjetas que el límite (solo es un aviso). */
  over: boolean
}

export function listCount(total: number, visible: number | null, limit: number | null | undefined, of: (visible: number, total: number) => string): ListCount {
  const base = visible === null ? String(total) : of(visible, total)
  return { text: limit ? `${base} / ${limit}` : base, over: !!limit && total > limit }
}

// ---- Suma de campos de número ---------------------------------------------------------------------

export interface FieldSum {
  field: CustomField
  total: number
  /** Cuántas tarjetas tienen valor (una lista sin ninguna no enseña «Σ 0 h»). */
  count: number
}

/** Sin decimales de más por la coma flotante (0,1 + 0,2 = 0,3), como la API. */
export function roundSum(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

/**
 * Los campos de número marcados para sumarse, con el total de esas tarjetas. Como en las
 * estadísticas, no cuentan las espejo (su trabajo ya cuenta en la original) ni las plantillas.
 */
export function sumFields(cards: Card[], fields: CustomField[]): FieldSum[] {
  const summed = fields.filter((f) => f.type === 'number' && f.sum_in_lists)
  if (!summed.length) return []
  const counted = cards.filter((c) => !c.mirror_of_id && !c.is_template)
  return summed.map((field) => {
    const values = counted.map((card) => card.custom_fields.find((v) => v.field_id === field.id)?.value)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    return { field, total: roundSum(values.reduce((sum, value) => sum + value, 0)), count: values.length }
  })
}

/** «34 h», o «Puntos: 13» si el campo no tiene unidad. */
export function formatSum(sum: FieldSum, locale: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(sum.total)
  return sum.field.unit ? `${number} ${sum.field.unit}` : `${sum.field.name}: ${number}`
}

/** Siempre con el nombre del campo, para lectores de pantalla y la ayuda: «Horas: 34 h». */
export function describeSum(sum: FieldSum, locale: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(sum.total)
  return `${sum.field.name}: ${number}${sum.field.unit ? ` ${sum.field.unit}` : ''}`
}
