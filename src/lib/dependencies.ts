import type { Card } from '@/api/types'

/**
 * Dependencias entre tarjetas (docs/personalizacion.md#dependencias): `blocked_by` trae las que
 * bloquean a una tarjeta, sin títulos (pueden ser de otro tablero), con `done` si ya no cuentan
 * (completadas o archivadas). Una tarjeta está bloqueada si alguna sigue pendiente.
 */
export type BlockerRef = { id: string; done: boolean }

export function blockersOf(card: Pick<Card, 'blocked_by'> | null | undefined): BlockerRef[] {
  return (card?.blocked_by ?? []) as BlockerRef[]
}

export function isBlocked(card: Pick<Card, 'blocked_by'> | null | undefined): boolean {
  return blockersOf(card).some((b) => !b.done)
}

/** Las que una tarjeta bloquea (ids). */
export function dependentsOf(card: Pick<Card, 'blocks'> | null | undefined): string[] {
  return (card?.blocks ?? []) as string[]
}

/** Si una tarjeta resuelve sus bloqueos (completada o archivada). */
export function isDone(card: Pick<Card, 'completed_at' | 'archived_at'>): boolean {
  return !!card.completed_at || !!card.archived_at
}

/**
 * Candidatas para bloquear a una tarjeta: de un tablero, no ella misma, ni espejos, ni las que ya
 * la bloquean, ni las que dependen de ella (se formaría un ciclo directo; la API rechaza el resto).
 */
export function canBlock(card: Card, candidate: Card): boolean {
  if (candidate.id === card.id || !candidate.board_id || candidate.mirror_of_id || candidate.inbox) return false
  if (blockersOf(card).some((b) => b.id === candidate.id)) return false
  return !dependentsOf(card).includes(candidate.id)
}
