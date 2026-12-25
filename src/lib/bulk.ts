import type { Card } from '@/api/types'

/**
 * Acciones en bloque de la vista de tabla (docs/personalizacion.md#vista-de-tabla). Cada una se
 * hace con las operaciones de siempre, tarjeta a tarjeta; aquí solo se decide a cuáles afecta (las
 * que cambian de verdad) y cómo se deshace cada cambio.
 */
export type BulkAction =
  | { type: 'move'; listId: string }
  | { type: 'label'; labelId: string; attached: boolean }
  | { type: 'member'; userId: string; attached: boolean }
  | { type: 'due'; dueAt: string | null }
  | { type: 'complete'; completed: boolean }
  | { type: 'archive' }

/** Si la acción cambia algo en la tarjeta. */
export function changes(card: Card, action: BulkAction): boolean {
  switch (action.type) {
    case 'move': return card.list_id !== action.listId
    case 'label': return card.label_ids.includes(action.labelId) !== action.attached
    case 'member': return card.member_ids.includes(action.userId) !== action.attached
    case 'due': return (card.due_at ?? null) !== action.dueAt
    case 'complete': return !!card.completed_at !== action.completed
    case 'archive': return !card.archived_at
  }
}

export function affected(cards: Card[], action: BulkAction): Card[] {
  return cards.filter((c) => changes(c, action))
}

/** El tablero común de las tarjetas, o null si son de varios (etiquetas, listas y personas son de cada tablero). */
export function commonBoard(cards: Card[]): string | null {
  const ids = new Set(cards.map((c) => c.board_id))
  return ids.size === 1 ? ([...ids][0] ?? null) : null
}

/** Lo contrario de una acción sobre una tarjeta, con su estado anterior (para «Deshacer»). */
export type Undo =
  | { type: 'move'; cardId: string; listId: string; position: string }
  | { type: 'label'; cardId: string; labelId: string; attached: boolean }
  | { type: 'member'; cardId: string; userId: string; attached: boolean }
  | { type: 'due'; cardId: string; dueAt: string | null }
  | { type: 'complete'; cardId: string; completed: boolean }
  | { type: 'archive'; cardId: string }

export function undoOf(card: Card, action: BulkAction): Undo | null {
  if (!changes(card, action)) return null
  switch (action.type) {
    case 'move': return card.list_id ? { type: 'move', cardId: card.id, listId: card.list_id, position: card.position } : null
    case 'label': return { type: 'label', cardId: card.id, labelId: action.labelId, attached: !action.attached }
    case 'member': return { type: 'member', cardId: card.id, userId: action.userId, attached: !action.attached }
    case 'due': return { type: 'due', cardId: card.id, dueAt: card.due_at ?? null }
    case 'complete': return { type: 'complete', cardId: card.id, completed: !!card.completed_at }
    case 'archive': return { type: 'archive', cardId: card.id }
  }
}
