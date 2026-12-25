import type { Card, Label } from '@/api/types'
import { isBlocked } from './dependencies'
import { COLOR_NAMES, matches, normalize, parseQuery, type MatchTarget, type SearchQuery } from './searchQuery'

/**
 * Filtro del tablero en la vista de columnas (docs/personalizacion.md#filtrar-el-tablero): la
 * sintaxis de la búsqueda (docs/busqueda.md) aplicada a las tarjetas ya cargadas, sin conexión.
 * Los chips rápidos («Lo mío», «Vencidas», una etiqueta) ponen o quitan su filtro en el texto, así
 * que el campo enseña siempre lo que se está filtrando.
 */

/** Lo que hace falta del entorno para comprobar los filtros de una tarjeta. */
export interface FilterContext {
  label: (id: string) => Pick<Label, 'name' | 'color'> | undefined
  user: (id: string) => { id: string; name: string; username?: string } | undefined
  listName: (id: string | null) => string | null
  boardName: (id: string | null) => string | null
  /** La original de una espejo (si está cargada): se filtra por su contenido, como se pinta. */
  original: (card: Card) => Card | undefined
}

export function cardTarget(card: Card, ctx: FilterContext): MatchTarget {
  const shown = card.mirror_of_id ? ctx.original(card) ?? card : card
  return {
    title: shown.title, description: shown.description, number: shown.number, due_at: shown.due_at, completed_at: shown.completed_at,
    archived_at: card.archived_at, is_template: shown.is_template, blocked: isBlocked(shown),
    labels: shown.label_ids.map((id) => ctx.label(id)).filter((l) => !!l).map((l) => ({ name: l!.name ?? null, color: l!.color })),
    members: shown.member_ids.map((id) => ctx.user(id)).filter((u) => !!u).map((u) => ({ id: u!.id, name: u!.name, username: u!.username })),
    // La lista y el tablero son los de donde está (también en las espejo)
    list: ctx.listName(card.list_id), board: ctx.boardName(card.board_id),
  }
}

/** Comprobador de una consulta, o null si está vacía (no se filtra nada). */
export function cardMatcher(query: string, ctx: FilterContext, me: string | null, now: Date = new Date()): ((card: Card) => boolean) | null {
  if (!query.trim()) return null
  const parsed = parseQuery(query)
  return (card) => matches(parsed, cardTarget(card, ctx), me, now)
}

// ---- Chips rápidos ------------------------------------------------------------------------------

export type QuickFilter = { kind: 'mine' } | { kind: 'overdue' } | { kind: 'label'; label: Pick<Label, 'name' | 'color'> }

/** Nombres de los colores en español (al revés que COLOR_NAMES), para el texto de los chips. */
const SPANISH_COLORS: Record<string, string> = Object.fromEntries(
  Object.entries(COLOR_NAMES).filter(([name, color]) => name !== color).map(([name, color]) => [color, name]),
)

/** Un valor entre comillas si lleva espacios o comillas (las comillas internas no caben). */
function value(text: string): string {
  const clean = text.replace(/"/g, '').trim()
  return /\s/.test(clean) ? `"${clean}"` : clean
}

/** El filtro de un chip escrito en el idioma de la interfaz. */
export function quickToken(filter: QuickFilter, language: string): string {
  const es = language.startsWith('es')
  switch (filter.kind) {
    case 'mine': return es ? 'miembro:yo' : 'member:me'
    case 'overdue': return es ? 'es:vencida' : 'is:overdue'
    case 'label': {
      const name = filter.label.name?.trim()
      const text = name || (es ? SPANISH_COLORS[filter.label.color] ?? filter.label.color : filter.label.color)
      return `${es ? 'etiqueta' : 'label'}:${value(text)}`
    }
  }
}

/** Si un filtro ya analizado es el de un chip (en cualquiera de los dos idiomas). */
function isQuick(q: SearchQuery, filter: QuickFilter): boolean {
  switch (filter.kind) {
    case 'mine': return q.members.some((m) => ['yo', 'me'].includes(normalize(m)))
    case 'overdue': return q.is.includes('overdue') || q.due === 'overdue'
    case 'label': {
      const name = filter.label.name?.trim()
      return q.labels.some((v) => (name ? normalize(v) === normalize(name) : COLOR_NAMES[normalize(v)] === filter.label.color))
    }
  }
}

/** Trozos de la consulta: `clave:"con espacios"`, `"frase"` o palabras sueltas. */
function tokens(query: string): string[] {
  return query.match(/[^\s:"]+:"[^"]*"|"[^"]*"|\S+/gu) ?? []
}

export function isQuickActive(query: string, filter: QuickFilter): boolean {
  return tokens(query).some((token) => isQuick(parseQuery(token), filter))
}

/** Pone el filtro de un chip o, si ya estaba (en cualquier idioma), lo quita. */
export function toggleQuick(query: string, filter: QuickFilter, language: string): string {
  const parts = tokens(query)
  const kept = parts.filter((token) => !isQuick(parseQuery(token), filter))
  if (kept.length !== parts.length) return kept.join(' ')
  return [...parts, quickToken(filter, language)].join(' ')
}
