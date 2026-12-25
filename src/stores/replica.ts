import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, ApiError } from '@/api/http'
import type {
  AppNotification, Board, BoardList, Card, ChangeItem, Checklist, ChecklistItem, Comment, CustomField, Label, Me, Member, Workspace,
} from '@/api/types'
import { comparePositioned } from '@/sync/fractionalIndex'
import { regularBoards, templateBoards } from '@/lib/boardGroups'
import { useOpsStore } from './ops'

/**
 * Réplica en memoria de lo que el usuario puede ver (docs/sincronizacion.md): se carga con el
 * arranque, se mantiene al día con /sync y con los eventos de tiempo real, y aplica cada
 * entidad solo si su `version` es más reciente que la local.
 */
type Versioned = { id: string; version?: number }
type Dict<T> = Record<string, T>

export interface BoardMemberRow { board_id: string; user: Member['user']; role: string; joined_at: string | null }
export interface WorkspaceMemberRow { workspace_id: string; user: Member['user']; role: string; joined_at: string | null }

const VIEWER_FIELDS = ['my_role', 'starred', 'watching'] as const

export const useReplicaStore = defineStore('replica', () => {
  const me = ref<Me | null>(null)
  const cursor = ref(0)
  const ready = ref(false)
  const workspaces = ref<Dict<Workspace>>({})
  const workspaceMembers = ref<Dict<WorkspaceMemberRow>>({})
  const boards = ref<Dict<Board>>({})
  const boardMembers = ref<Dict<BoardMemberRow>>({})
  const stars = ref<Dict<{ board_id: string; position: string }>>({})
  const lists = ref<Dict<BoardList>>({})
  const cards = ref<Dict<Card>>({})
  const labels = ref<Dict<Label>>({})
  const customFields = ref<Dict<CustomField>>({})
  const checklists = ref<Dict<Checklist>>({})
  const checklistItems = ref<Dict<ChecklistItem>>({})
  const watches = ref<Dict<true>>({})
  /** Recordatorios personales de quien mira, por tarjeta (docs/personalizacion.md#recordatorios-personales). */
  const reminders = ref<Dict<string>>({})
  const comments = ref<Dict<Dict<Comment>>>({})
  const notifications = ref<Dict<AppNotification>>({})
  const loadedBoards = ref<Dict<'loading' | 'loaded'>>({})
  let syncing: Promise<void> | null = null
  /** Se ha pedido otra sincronización mientras había una en curso. */
  let resync = false
  let pulling = false

  // ---- Lecturas -----------------------------------------------------------------

  const sortedWorkspaces = computed(() => Object.values(workspaces.value).sort((a, b) => a.name.localeCompare(b.name)))
  /** Tableros de trabajo del espacio: las plantillas van aparte (templatesOf). */
  const boardsOf = (workspaceId: string) => regularBoards(Object.values(boards.value), workspaceId)
  const templatesOf = (workspaceId: string) => templateBoards(Object.values(boards.value), workspaceId)
  const starredBoards = computed(() => Object.values(stars.value)
    .sort((a, b) => (a.position < b.position ? -1 : 1))
    .map((s) => boards.value[s.board_id]).filter((b): b is Board => !!b && !b.closed_at && !b.is_template))
  const listsOf = (boardId: string) => Object.values(lists.value)
    .filter((l) => l.board_id === boardId && !l.archived_at).sort(comparePositioned)
  const cardsOfList = (listId: string) => Object.values(cards.value)
    .filter((c) => c.list_id === listId && !c.archived_at).sort(comparePositioned)
  const inboxCards = computed(() => Object.values(cards.value).filter((c) => c.inbox && !c.archived_at).sort(comparePositioned))
  const labelsOf = (boardId: string) => Object.values(labels.value).filter((l) => l.board_id === boardId).sort(comparePositioned)
  const fieldsOf = (boardId: string) => Object.values(customFields.value).filter((f) => f.board_id === boardId).sort(comparePositioned)
  /** Plantillas de tablero que el usuario puede usar (docs/personalizacion.md). */
  const boardTemplates = computed(() => templateBoards(Object.values(boards.value)))
  const membersOf = (boardId: string) => Object.values(boardMembers.value).filter((m) => m.board_id === boardId)
    .sort((a, b) => a.user.name.localeCompare(b.user.name))
  const workspaceMembersOf = (workspaceId: string) => Object.values(workspaceMembers.value).filter((m) => m.workspace_id === workspaceId)
  const checklistsOf = (cardId: string) => Object.values(checklists.value).filter((c) => c.card_id === cardId).sort(comparePositioned)
  const itemsOf = (checklistId: string) => Object.values(checklistItems.value).filter((i) => i.checklist_id === checklistId).sort(comparePositioned)
  const commentsOf = (cardId: string) => Object.values(comments.value[cardId] ?? {})
    .sort((a, b) => (a.created_at ?? '') < (b.created_at ?? '') ? 1 : -1)
  const unreadCount = computed(() => Object.values(notifications.value).filter((n) => !n.read_at).length)
  const userById = (id: string) => Object.values(boardMembers.value).find((m) => m.user.id === id)?.user
    ?? Object.values(workspaceMembers.value).find((m) => m.user.id === id)?.user

  // ---- Escrituras locales ---------------------------------------------------------

  function put<T extends Versioned>(dict: Dict<T>, value: T, force = false): void {
    const current = dict[value.id]
    if (!force && current && (current.version ?? 0) > (value.version ?? 0)) return
    // Los campos propios de quien mira no llegan en la difusión: se conservan los locales
    const merged = { ...value } as Record<string, unknown>
    for (const field of VIEWER_FIELDS) {
      if (!(field in merged) && current && field in current) merged[field] = (current as Record<string, unknown>)[field]
    }
    dict[value.id] = merged as T
  }

  function upsert(entity: string, data: Record<string, unknown>, scope?: ChangeItem['scope']): void {
    switch (entity) {
      case 'workspace': return put(workspaces.value, data as unknown as Workspace)
      case 'board': return put(boards.value, data as unknown as Board)
      case 'list': return put(lists.value, data as unknown as BoardList)
      case 'card': return put(cards.value, data as unknown as Card)
      case 'label': return put(labels.value, data as unknown as Label)
      case 'custom_field': return put(customFields.value, data as unknown as CustomField)
      case 'checklist': return put(checklists.value, data as unknown as Checklist)
      case 'checklist_item': return put(checklistItems.value, data as unknown as ChecklistItem)
      case 'notification': notifications.value[data.id as string] = data as unknown as AppNotification; return
      case 'comment': {
        const comment = data as unknown as Comment
        const byCard = comments.value[comment.card_id]
        if (byCard) put(byCard, comment)
        return
      }
      case 'board_member': {
        const row = data as unknown as BoardMemberRow
        boardMembers.value[`${row.board_id}|${row.user.id}`] = row
        return
      }
      case 'workspace_member': {
        const row = data as unknown as WorkspaceMemberRow
        workspaceMembers.value[`${row.workspace_id}|${row.user.id}`] = row
        return
      }
      case 'board_star': {
        const star = data as { board_id: string; position: string }
        stars.value[star.board_id] = star
        if (boards.value[star.board_id]) boards.value[star.board_id]!.starred = true
        return
      }
      case 'card_watch': watches.value[(data as { card_id: string }).card_id] = true; return
      case 'card_reminder': {
        const reminder = data as { card_id: string; remind_at: string }
        reminders.value[reminder.card_id] = reminder.remind_at
        return
      }
      default: void scope
    }
  }

  function remove(entity: string, id: string, scope?: ChangeItem['scope']): void {
    switch (entity) {
      case 'workspace': delete workspaces.value[id]; return
      case 'board': delete boards.value[id]; return
      case 'list': delete lists.value[id]; return
      case 'card': delete cards.value[id]; return
      case 'label': delete labels.value[id]; return
      case 'custom_field': delete customFields.value[id]; return
      case 'checklist': delete checklists.value[id]; return
      case 'checklist_item': delete checklistItems.value[id]; return
      case 'notification': delete notifications.value[id]; return
      case 'comment': for (const byCard of Object.values(comments.value)) delete byCard[id]; return
      case 'board_member': if (scope) delete boardMembers.value[`${scope.id}|${id}`]; return
      case 'workspace_member': if (scope) delete workspaceMembers.value[`${scope.id}|${id}`]; return
      case 'board_star':
        delete stars.value[id]
        if (boards.value[id]) boards.value[id]!.starred = false
        return
      case 'card_watch': delete watches.value[id]; return
      case 'card_reminder': delete reminders.value[id]
    }
  }

  /** El usuario ha perdido el acceso: se borran todos sus datos locales. */
  function purgeBoard(boardId: string): void {
    const cardIds = new Set(Object.values(cards.value).filter((c) => c.board_id === boardId).map((c) => c.id))
    const checklistIds = new Set(Object.values(checklists.value).filter((c) => cardIds.has(c.card_id)).map((c) => c.id))
    filterOut(checklistItems.value, (i) => checklistIds.has(i.checklist_id))
    filterOut(checklists.value, (c) => checklistIds.has(c.id))
    filterOut(cards.value, (c) => cardIds.has(c.id))
    filterOut(lists.value, (l) => l.board_id === boardId)
    filterOut(labels.value, (l) => l.board_id === boardId)
    filterOut(customFields.value, (f) => f.board_id === boardId)
    filterOut(boardMembers.value, (m) => m.board_id === boardId)
    for (const id of cardIds) delete comments.value[id]
    delete stars.value[boardId]
    delete boards.value[boardId]
    delete loadedBoards.value[boardId]
  }

  function purgeWorkspace(workspaceId: string): void {
    for (const board of Object.values(boards.value).filter((b) => b.workspace_id === workspaceId)) purgeBoard(board.id)
    filterOut(workspaceMembers.value, (m) => m.workspace_id === workspaceId)
    delete workspaces.value[workspaceId]
  }

  function applyChange(item: ChangeItem): void {
    if (item.op === 'purge') {
      if (item.entity === 'board') purgeBoard(item.id)
      else if (item.entity === 'workspace') purgeWorkspace(item.id)
      return
    }
    if (item.op === 'delete') return remove(item.entity, item.id, item.scope)
    if (useOpsStore().defer(item)) return
    if (!item.data) {
      // Evento sin datos (demasiado grande o fuera de ámbito): se pide el delta
      void sync()
      return
    }
    upsert(item.entity, item.data, item.scope)
    // Acceso nuevo a un tablero: se descarga su contenido
    if (item.entity === 'board' && item.scope.type === 'user' && !loadedBoards.value[item.id]) void loadBoard(item.id)
  }

  // ---- Carga y sincronización -----------------------------------------------------

  async function bootstrap(): Promise<void> {
    const data = await api<{
      cursor: number; me: Me; workspaces: Workspace[]; workspace_members: WorkspaceMemberRow[]; boards: Board[]
      board_stars: { board_id: string; position: string }[]; card_watches: string[]; card_reminders?: { card_id: string; remind_at: string }[]
      inbox: { cards: Card[]; checklists: Checklist[]; checklist_items: ChecklistItem[] }
    }>('/sync/bootstrap')
    // Al rehacer la réplica (410 tras restaurar una copia), los tableros abiertos se vuelven a traer
    const reload = Object.keys(loadedBoards.value)
    me.value = data.me
    workspaces.value = byId(data.workspaces)
    workspaceMembers.value = Object.fromEntries(data.workspace_members.map((m) => [`${m.workspace_id}|${m.user.id}`, m]))
    boards.value = byId(data.boards)
    stars.value = Object.fromEntries(data.board_stars.map((s) => [s.board_id, s]))
    watches.value = Object.fromEntries(data.card_watches.map((id) => [id, true as const]))
    reminders.value = Object.fromEntries((data.card_reminders ?? []).map((r) => [r.card_id, r.remind_at]))
    lists.value = {}
    labels.value = {}
    customFields.value = {}
    boardMembers.value = {}
    cards.value = byId(data.inbox.cards)
    checklists.value = byId(data.inbox.checklists)
    checklistItems.value = byId(data.inbox.checklist_items)
    loadedBoards.value = {}
    cursor.value = data.cursor
    ready.value = true
    void loadNotifications()
    for (const id of reload) if (boards.value[id]) void loadBoard(id).catch(() => undefined)
  }

  async function loadBoard(boardId: string, force = false): Promise<void> {
    if (!force && loadedBoards.value[boardId]) return
    loadedBoards.value[boardId] = 'loading'
    try {
      const data = await api<{
        board: Board; members: (Member['user'] & { role: string; joined_at: string | null })[]; lists: BoardList[]; labels: Label[]
        custom_fields: CustomField[]; cards: Card[]; checklists: Checklist[]; checklist_items: ChecklistItem[]
      }>(`/sync/bootstrap/boards/${boardId}`)
      put(boards.value, data.board, true)
      for (const m of data.members) {
        const { role, joined_at, ...user } = m
        boardMembers.value[`${boardId}|${m.id}`] = { board_id: boardId, user, role, joined_at }
      }
      for (const l of data.lists) put(lists.value, l)
      for (const l of data.labels) put(labels.value, l)
      for (const f of data.custom_fields) put(customFields.value, f)
      for (const c of data.cards) put(cards.value, c)
      for (const c of data.checklists) put(checklists.value, c)
      for (const i of data.checklist_items) put(checklistItems.value, i)
      loadedBoards.value[boardId] = 'loaded'
    } catch (error) {
      delete loadedBoards.value[boardId]
      throw error
    }
  }

  /** Trae los cambios desde el cursor (al reconectar, al volver a la pestaña y periódicamente). */
  function sync(): Promise<void> {
    if (syncing) {
      // La petición en vuelo puede haber leído antes del cambio que ahora se pide: otra pasada al acabar
      if (!pulling) resync = true
      return syncing
    }
    syncing = (async () => {
      try {
        do {
          resync = false
          let more = true
          while (more) {
            const page = await api<{ changes: ChangeItem[]; cursor: number; has_more: boolean }>('/sync', { query: { cursor: cursor.value } })
            pulling = true
            try {
              for (const item of page.changes) applyChange(item)
            } finally {
              pulling = false
            }
            cursor.value = page.cursor
            more = page.has_more
          }
        } while (resync)
      } catch (error) {
        if (error instanceof ApiError && error.status === 410) await bootstrap()
        else throw error
      } finally {
        syncing = null
        resync = false
      }
    })()
    return syncing
  }

  async function loadComments(cardId: string): Promise<void> {
    const page = await api<{ data: Comment[] }>(`/cards/${cardId}/comments`)
    comments.value[cardId] = byId(page.data)
  }

  async function loadNotifications(): Promise<void> {
    const page = await api<{ data: AppNotification[] }>('/notifications')
    notifications.value = byId(page.data)
  }

  function reset(): void {
    me.value = null
    ready.value = false
    cursor.value = 0
    for (const dict of [workspaces, workspaceMembers, boards, boardMembers, stars, lists, cards, labels, customFields, checklists, checklistItems, watches, reminders, comments, notifications, loadedBoards]) {
      dict.value = {}
    }
  }

  return {
    me, cursor, ready, workspaces, workspaceMembers, boards, boardMembers, stars, lists, cards, labels, customFields, checklists,
    checklistItems, watches, reminders, comments, notifications, loadedBoards,
    sortedWorkspaces, boardsOf, templatesOf, starredBoards, listsOf, cardsOfList, inboxCards, labelsOf, fieldsOf, boardTemplates, membersOf, workspaceMembersOf,
    checklistsOf, itemsOf, commentsOf, unreadCount, userById,
    put, upsert, remove, applyChange, purgeBoard, bootstrap, loadBoard, sync, loadComments, loadNotifications, reset,
  }
})

function byId<T extends { id: string }>(items: T[]): Record<string, T> {
  return Object.fromEntries(items.map((i) => [i.id, i]))
}

function filterOut<T>(dict: Record<string, T>, predicate: (value: T) => boolean): void {
  for (const [key, value] of Object.entries(dict)) if (predicate(value)) delete dict[key]
}
