import { useI18n } from 'vue-i18n'
import type { BoardList, Card } from '@/api/types'
import { COPY_KEEP, positionBetween, useActions } from '@/composables/useActions'
import { positionsAfter, reorderMoves, sortCards, type SortBy } from '@/lib/listActions'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Acciones de lista (docs/personalizacion.md#acciones-de-lista): todo con las operaciones de
 * siempre (`card.move`, `card.archive`, `list.create` + `card.copy`), que la cola manda en lotes.
 * Ordenar y archivar todas se pueden deshacer; mover todas, también si no cambian de tablero.
 */
export function useListActions() {
  const replica = useReplicaStore()
  const actions = useActions()
  const ui = useUiStore()
  const { t, locale } = useI18n()

  /** Lo que se ve de una tarjeta: la original de una espejo, si está cargada. */
  const view = (card: Card): Card => (card.mirror_of_id ? replica.cards[card.mirror_of_id] ?? card : card)

  function sortList(list: BoardList, by: SortBy): void {
    const current = replica.cardsOfList(list.id)
    const moves = reorderMoves(current, sortCards(current, by, locale.value, view))
    if (!moves.length) {
      ui.notify(t('listActions.alreadySorted'))
      return
    }
    const before = new Map(current.map((c) => [c.id, c.position]))
    for (const move of moves) {
      const card = replica.cards[move.id]
      if (card) actions.moveCard(card, { listId: list.id, position: move.position })
    }
    ui.notify(t('listActions.sorted', { name: list.name }), {
      color: 'success',
      action: {
        label: t('common.undo'),
        handler: () => {
          for (const move of moves) {
            const card = replica.cards[move.id]
            const position = before.get(move.id)
            // Solo si sigue en la lista y donde la dejó la ordenación
            if (card && position && card.list_id === list.id && card.position === move.position) actions.moveCard(card, { listId: list.id, position })
          }
        },
      },
    })
  }

  function moveAllCards(list: BoardList, targetListId: string): void {
    const target = replica.lists[targetListId]
    const cards = replica.cardsOfList(list.id)
    if (!target || targetListId === list.id || !cards.length) return
    const positions = positionsAfter(replica.cardsOfList(targetListId).at(-1)?.position ?? null, cards.length)
    const before = cards.map((c) => ({ id: c.id, position: c.position }))
    cards.forEach((card, i) => actions.moveCard(card, { listId: targetListId, position: positions[i]! }))
    const sameBoard = target.board_id === list.board_id
    ui.notify(t('listActions.moved', { n: cards.length, name: target.name }, cards.length), {
      color: 'success',
      // De vuelta a otro tablero se perderían las etiquetas y los campos: solo dentro del mismo
      action: sameBoard
        ? {
            label: t('common.undo'),
            handler: () => {
              for (const { id, position } of before) {
                const card = replica.cards[id]
                if (card && card.list_id === targetListId && !replica.lists[list.id]?.archived_at) actions.moveCard(card, { listId: list.id, position })
              }
            },
          }
        : undefined,
    })
  }

  function archiveAllCards(list: BoardList): void {
    const cards = replica.cardsOfList(list.id)
    if (!cards.length) return
    for (const card of cards) actions.archiveCard(card, true)
    ui.notify(t('listActions.archived', { n: cards.length }, cards.length), {
      color: 'success',
      action: {
        label: t('common.undo'),
        handler: () => {
          for (const { id } of cards) {
            const card = replica.cards[id]
            if (card?.archived_at) actions.archiveCard(card, false)
          }
        },
      },
    })
  }

  /**
   * Copia la lista justo a su derecha, con su límite y sus tarjetas (con checklists, etiquetas,
   * personas y campos). Las espejo siguen siendo espejo de la misma original. Devuelve su id.
   */
  function copyList(list: BoardList, name: string): string {
    const siblings = replica.listsOf(list.board_id)
    const next = siblings[siblings.findIndex((l) => l.id === list.id) + 1]
    const id = actions.createList(list.board_id, name, { position: positionBetween(list, next), cardLimit: list.card_limit })
    const cards = replica.cardsOfList(list.id)
    const positions = positionsAfter(null, cards.length)
    cards.forEach((card, i) => {
      if (card.mirror_of_id) actions.mirrorCard(card, id, positions[i])
      else actions.copyCard(card, { listId: id }, card.title, [...COPY_KEEP], positions[i])
    })
    ui.notify(t('listActions.copied', { name }), { color: 'success' })
    return id
  }

  return { sortList, moveAllCards, archiveAllCards, copyList }
}
