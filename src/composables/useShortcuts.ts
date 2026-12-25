import { onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Card } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { commandFor, isArrow, isCardCommand, moveInGrid, type Arrow, type CardShortcut } from '@/lib/shortcuts'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/** Superposiciones abiertas (diálogos y menús), sin contar los avisos. */
function openOverlays(): number {
  return document.querySelectorAll('.v-overlay--active:not(.v-snackbar)').length
}

/** Tarjetas del tablero por columnas, como se ven (las listas plegadas no tienen ninguna). */
function tileGrid(): HTMLElement[][] {
  return [...document.querySelectorAll<HTMLElement>('.lanes .lane')]
    .map((lane) => [...lane.querySelectorAll<HTMLElement>('.card-tile[data-card-id]')])
}

/**
 * Atajos de teclado globales (docs/personalizacion.md#atajos-de-teclado). No actúan mientras se
 * escribe en un campo ni con otro diálogo o menú abierto; con una tarjeta abierta solo valen los
 * suyos (y la ayuda).
 */
export function useShortcuts(): void {
  const ui = useUiStore()
  const replica = useReplicaStore()
  const actions = useActions()
  const route = useRoute()
  const router = useRouter()

  const boardId = (): string | null => (typeof route.params.boardId === 'string' ? route.params.boardId : null)
  const openCardId = (): string | null => (typeof route.params.cardId === 'string' ? route.params.cardId : null)
  const onBoardColumns = (): boolean => !!boardId() && !openCardId() && route.query.view !== 'table'
  const focusedTile = (): HTMLElement | null => (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.lanes .card-tile[data-card-id]') ?? null

  function editable(card: Card): boolean {
    const board = card.board_id ? replica.boards[card.board_id] : undefined
    if (!board) return !!card.inbox
    return !board.closed_at && (board.my_role === 'admin' || board.my_role === 'member')
  }

  /** Una espejo se edita en su original (docs/personalizacion.md#tarjetas-espejo). */
  function target(cardId: string): Card | undefined {
    const card = replica.cards[cardId]
    return card?.mirror_of_id ? replica.cards[card.mirror_of_id] ?? card : card
  }

  function move(arrow: Arrow): boolean {
    const grid = tileGrid()
    const tile = focusedTile()
    let from = null
    if (tile) {
      const column = grid.findIndex((tiles) => tiles.includes(tile))
      if (column !== -1) from = { column, row: grid[column]!.indexOf(tile) }
    } else if (document.activeElement && document.activeElement !== document.body) {
      // El foco está en otro control (un botón, un enlace): las flechas son suyas
      return false
    }
    const to = moveInGrid(grid.map((tiles) => tiles.length), from, arrow)
    const next = to ? grid[to.column]?.[to.row] : undefined
    if (!next) return false
    next.focus()
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    return true
  }

  function newCard(): boolean {
    const id = boardId()
    const board = id ? replica.boards[id] : undefined
    if (!board || board.closed_at || !(board.my_role === 'admin' || board.my_role === 'member')) return false
    // La lista con el foco o, si no, la primera del tablero
    const lane = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.lane[data-list-id]')
    const listId = lane?.dataset.listId ?? replica.listsOf(board.id)[0]?.id
    if (!listId) return false
    ui.composeIn = listId
    return true
  }

  function cardCommand(command: CardShortcut): boolean {
    const opened = openCardId()
    if (opened) {
      ui.cardCommand = { cardId: opened, command }
      return true
    }
    const tile = focusedTile()
    const tileCard = tile?.dataset.cardId ? replica.cards[tile.dataset.cardId] : undefined
    const card = tile?.dataset.cardId ? target(tile.dataset.cardId) : undefined
    if (!tileCard || !card) return false
    if (command === 'complete') {
      if (editable(card)) actions.completeCard(card, !card.completed_at)
      return true
    }
    // Las demás se hacen con la tarjeta abierta
    ui.cardCommand = { cardId: card.id, command }
    const query: Record<string, string> = card.id !== tileCard.id ? { mirror: tileCard.id } : {}
    void router.push({ name: 'board-card', params: { boardId: boardId()!, cardId: card.id }, query })
    return true
  }

  function onKey(event: KeyboardEvent): void {
    const command = commandFor(event)
    if (!command || !replica.ready) return
    const overlays = openOverlays()
    // Con una tarjeta abierta, su diálogo es una superposición más
    const allowed = openCardId() ? 1 : 0
    if (command === 'search') {
      if (overlays > allowed && !(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      ui.searchOpen = true
      return
    }
    if (overlays > allowed) return
    let handled = false
    if (command === 'help') {
      ui.shortcutsOpen = true
      handled = true
    } else if (command === 'switchBoard') {
      if (!openCardId()) {
        ui.switcherOpen = true
        handled = true
      }
    } else if (command === 'newCard') {
      handled = onBoardColumns() && newCard()
    } else if (isArrow(command)) {
      handled = onBoardColumns() && move(command)
    } else if (isCardCommand(command)) {
      handled = cardCommand(command)
    }
    if (handled) event.preventDefault()
  }

  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
}
