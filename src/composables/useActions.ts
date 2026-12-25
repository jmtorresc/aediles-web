import type { Board, BoardList, Card, Checklist, ChecklistItem, Comment, CustomField, CustomFieldOption, CustomFieldType, CustomFieldValue, Label, LabelColor } from '@/api/types'
import { uuid7 } from '@/lib/uuid'
import { snoozeDue, type SnoozeOption } from '@/lib/snooze'
import { keyBetween } from '@/sync/fractionalIndex'
import { useOpsStore } from '@/stores/ops'
import { useReplicaStore } from '@/stores/replica'

/** Posición entre dos vecinos; si chocan (inserciones simultáneas), justo después del anterior. */
export function positionBetween(prev: { position: string } | undefined, next: { position: string } | undefined): string {
  try {
    return keyBetween(prev?.position ?? null, next?.position ?? null)
  } catch {
    return keyBetween(prev?.position ?? null, null)
  }
}

/** Qué conserva una copia de tarjeta además del título, la descripción y las fechas. */
export type CopyKeep = 'checklists' | 'labels' | 'members' | 'custom_fields'
export const COPY_KEEP: CopyKeep[] = ['checklists', 'labels', 'members', 'custom_fields']

/**
 * Acciones del dominio: cada una aplica el cambio al momento en la réplica y lo encola como
 * operación (docs/sincronizacion.md#catálogo-de-operaciones-sincronizables).
 */
export function useActions() {
  const replica = useReplicaStore()
  const ops = useOpsStore()
  const now = () => new Date().toISOString()

  function patch<T extends { id: string }>(dict: Record<string, T>, id: string, changes: Partial<NoInfer<T>>): void {
    const current = dict[id]
    if (current) dict[id] = { ...current, ...changes }
  }

  // ---- Tableros ----
  function updateBoard(board: Board, changes: { name?: string; description?: string | null; background?: Board['background'] }): void {
    ops.run('board.update', { entityId: board.id, data: changes, optimistic: () => patch(replica.boards, board.id, changes as Partial<Board>) })
  }

  function star(board: Board, starred: boolean): void {
    const position = positionBetween(replica.starredBoards.at(-1) ? replica.stars[replica.starredBoards.at(-1)!.id] : undefined, undefined)
    ops.run(starred ? 'board.star' : 'board.unstar', {
      entityId: board.id,
      data: starred ? { position } : {},
      optimistic: () => {
        patch(replica.boards, board.id, { starred })
        if (starred) replica.stars[board.id] = { board_id: board.id, position }
        else delete replica.stars[board.id]
      },
    })
  }

  // ---- Listas ----
  /** Lista nueva al final (o en `position`), con su límite de tarjetas si se indica. Devuelve su id. */
  function createList(boardId: string, name: string, options: { position?: string; cardLimit?: number | null } = {}): string {
    const id = uuid7()
    const position = options.position ?? positionBetween(replica.listsOf(boardId).at(-1), undefined)
    const cardLimit = options.cardLimit ?? null
    ops.run('list.create', {
      data: { id, board_id: boardId, name, position, ...(cardLimit ? { card_limit: cardLimit } : {}) },
      optimistic: () => {
        replica.lists[id] = { id, board_id: boardId, name, position, card_limit: cardLimit, archived_at: null, version: 0, created_at: now(), updated_at: now() } as BoardList
      },
    })
    return id
  }

  function updateList(list: BoardList, changes: { name?: string; position?: string; card_limit?: number | null }): void {
    ops.run('list.update', { entityId: list.id, data: changes, optimistic: () => patch(replica.lists, list.id, changes) })
  }

  function archiveList(list: BoardList, archived: boolean): void {
    ops.run('list.archive', { entityId: list.id, data: { archived }, optimistic: () => patch(replica.lists, list.id, { archived_at: archived ? now() : null }) })
  }

  // ---- Tarjetas ----
  type Place = { listId: string } | { inbox: true }

  /** Tarjeta local nueva (optimista) al final de su destino, con los campos que se indiquen. */
  function newCard(target: Place, fields: Partial<Card>, position?: string): Card {
    const siblings = 'listId' in target ? replica.cardsOfList(target.listId) : replica.inboxCards
    const list = 'listId' in target ? replica.lists[target.listId] : undefined
    return {
      id: uuid7(), title: '', position: position ?? positionBetween(siblings.at(-1), undefined),
      board_id: list?.board_id ?? null, list_id: list?.id ?? null, inbox: !list,
      description: null, description_version: 0, start_at: null, due_at: null, due_reminder_minutes: null, recurrence: null,
      completed_at: null, cover: null, is_template: false, mirror_of_id: null, archived_at: null, created_by: replica.me?.id ?? null,
      label_ids: [], member_ids: [], custom_fields: [], blocked_by: [], blocks: [], badges: { comments: 0, attachments: 0, checklist_items: 0, checklist_items_checked: 0 },
      version: 0, created_at: now(), updated_at: now(), ...fields,
    } as Card
  }

  function placeData(target: Place): Record<string, unknown> {
    return 'listId' in target ? { list_id: target.listId } : { inbox: true }
  }

  function createCard(target: Place, title: string, position?: string): string {
    const card = newCard(target, { title }, position)
    ops.run('card.create', {
      data: { id: card.id, title, position: card.position, ...placeData(target) },
      optimistic: () => (replica.cards[card.id] = card),
    })
    return card.id
  }

  /**
   * Tarjeta nueva a partir de otra (plantilla o no). Lo que dependa del servidor (checklists,
   * etiquetas de otro tablero…) llega con la respuesta y la sincronización.
   */
  function copyCard(source: Card, target: Place, title: string, keep: CopyKeep[], position?: string): string {
    const sameBoard = 'listId' in target && replica.lists[target.listId]?.board_id === source.board_id
    const card = newCard(target, {
      title, description: source.description, description_version: source.description ? 1 : 0,
      start_at: source.start_at, due_at: source.due_at, due_reminder_minutes: source.due_reminder_minutes, recurrence: source.recurrence,
      cover: source.cover?.color ? { color: source.cover.color, size: source.cover.size } : null,
      label_ids: sameBoard && keep.includes('labels') ? [...source.label_ids] : [],
      member_ids: sameBoard && keep.includes('members') ? [...source.member_ids] : [],
      custom_fields: sameBoard && keep.includes('custom_fields') ? source.custom_fields.map((f) => ({ ...f })) : [],
    }, position)
    ops.run('card.copy', {
      data: { id: card.id, source_id: source.id, title, keep, position: card.position, ...placeData(target) },
      optimistic: () => (replica.cards[card.id] = card),
    })
    return card.id
  }

  /** Espejo de una tarjeta en una lista: no copia nada, apunta a la original. */
  function mirrorCard(source: Card, listId: string, position?: string): string {
    const card = newCard({ listId }, { mirror_of_id: source.mirror_of_id ?? source.id }, position)
    ops.run('card.mirror', {
      data: { id: card.id, source_id: source.id, list_id: listId, position: card.position },
      optimistic: () => (replica.cards[card.id] = card),
    })
    return card.id
  }

  function updateCard(card: Card, changes: Partial<Pick<Card, 'title' | 'description' | 'start_at' | 'due_at' | 'due_reminder_minutes' | 'recurrence' | 'cover' | 'is_template'>>): void {
    const data: Record<string, unknown> = { ...changes }
    if ('description' in changes) data.description_base_version = card.description_version
    ops.run('card.update', {
      entityId: card.id,
      data,
      optimistic: () => patch(replica.cards, card.id, {
        ...changes,
        ...('description' in changes ? { description_version: card.description_version + 1 } : {}),
      } as Partial<Card>),
    })
  }

  function moveCard(card: Card, target: { listId: string; position: string } | { inbox: true; position: string }): void {
    const list = 'listId' in target ? replica.lists[target.listId] : undefined
    const crossesBoard = (list?.board_id ?? null) !== card.board_id
    ops.run('card.move', {
      entityId: card.id,
      data: { position: target.position, ...('listId' in target ? { list_id: target.listId } : { inbox: true }) },
      optimistic: () => patch(replica.cards, card.id, {
        position: target.position, list_id: list?.id ?? null, board_id: list?.board_id ?? null, inbox: !list,
        ...(crossesBoard ? { label_ids: [], custom_fields: [] } : {}),
      }),
    })
  }

  /** Las tarjetas que esta bloquea ven al momento si sigue pendiente (el servidor las anota también). */
  function refreshDependents(card: Card, done: boolean): void {
    for (const id of card.blocks ?? []) {
      const dependent = replica.cards[id]
      if (dependent) patch(replica.cards, id, { blocked_by: (dependent.blocked_by ?? []).map((b) => (b.id === card.id ? { ...b, done } : b)) })
    }
  }

  function completeCard(card: Card, completed: boolean): void {
    ops.run('card.complete', {
      entityId: card.id,
      data: { completed },
      optimistic: () => {
        patch(replica.cards, card.id, { completed_at: completed ? now() : null })
        // Una periódica no se completa (avanza de fecha): no deja de bloquear
        if (!card.recurrence) refreshDependents(card, completed || !!card.archived_at)
      },
    })
  }

  function archiveCard(card: Card, archived: boolean): void {
    ops.run('card.archive', {
      entityId: card.id,
      data: { archived },
      optimistic: () => {
        patch(replica.cards, card.id, { archived_at: archived ? now() : null })
        refreshDependents(card, archived || !!card.completed_at)
      },
    })
  }

  function deleteCard(card: Card): void {
    ops.run('card.delete', {
      entityId: card.id,
      optimistic: () => {
        delete replica.cards[card.id]
        // Sus espejos se borran con ella
        for (const mirror of Object.values(replica.cards)) if (mirror.mirror_of_id === card.id) delete replica.cards[mirror.id]
      },
    })
  }

  function toggleLabel(card: Card, labelId: string, attached: boolean): void {
    const ids = attached ? [...new Set([...card.label_ids, labelId])] : card.label_ids.filter((id) => id !== labelId)
    ops.run('card.label', { entityId: card.id, data: { label_id: labelId, attached }, optimistic: () => patch(replica.cards, card.id, { label_ids: ids }) })
  }

  function toggleMember(card: Card, userId: string, attached: boolean): void {
    const ids = attached ? [...new Set([...card.member_ids, userId])] : card.member_ids.filter((id) => id !== userId)
    ops.run('card.member', { entityId: card.id, data: { user_id: userId, attached }, optimistic: () => patch(replica.cards, card.id, { member_ids: ids }) })
  }

  /**
   * La tarjeta pasa a estar (o deja de estar) bloqueada por otra (docs/personalizacion.md#dependencias).
   * Optimista en las dos, si la otra está en la réplica: su `done` sale de su estado actual.
   */
  function toggleBlocker(card: Card, blockerId: string, blocked: boolean): void {
    const blocker = replica.cards[blockerId]
    const others = (card.blocked_by ?? []).filter((b) => b.id !== blockerId)
    const done = !!blocker && (!!blocker.completed_at || !!blocker.archived_at)
    ops.run('card.block', {
      entityId: card.id,
      data: { blocked_by_id: blockerId, blocked },
      optimistic: () => {
        patch(replica.cards, card.id, { blocked_by: blocked ? [...others, { id: blockerId, done }] : others })
        if (blocker) {
          const blocks = (blocker.blocks ?? []).filter((id) => id !== card.id)
          patch(replica.cards, blockerId, { blocks: blocked ? [...blocks, card.id] : blocks })
        }
      },
    })
  }

  /**
   * Pospone el vencimiento conservando su hora (docs/personalizacion.md#recordatorios-personales).
   * Devuelve el vencimiento anterior, para «Deshacer».
   */
  function snoozeCard(card: Card, option: SnoozeOption): string | null {
    if (!card.due_at) return null
    const before = card.due_at
    updateCard(card, { due_at: snoozeDue(card.due_at, option) })
    return before
  }

  /** Recordatorio personal (solo para quien lo pone); null lo quita. */
  function setReminder(cardId: string, remindAt: string | null): void {
    ops.run('card.remind', {
      entityId: cardId,
      data: { remind_at: remindAt },
      optimistic: () => {
        if (remindAt) replica.reminders[cardId] = remindAt
        else delete replica.reminders[cardId]
      },
    })
  }

  function watchCard(card: Card, watching: boolean): void {
    ops.run('card.watch', {
      entityId: card.id,
      data: { watching },
      optimistic: () => {
        if (watching) replica.watches[card.id] = true
        else delete replica.watches[card.id]
      },
    })
  }

  // ---- Etiquetas ----
  function createLabel(boardId: string, color: LabelColor, name: string | null): string {
    const id = uuid7()
    const position = positionBetween(replica.labelsOf(boardId).at(-1), undefined)
    ops.run('label.create', {
      data: { id, board_id: boardId, color, name, position },
      optimistic: () => (replica.labels[id] = { id, board_id: boardId, color, name, position, version: 0 } as Label),
    })
    return id
  }

  function updateLabel(label: Label, changes: { name?: string | null; color?: LabelColor }): void {
    ops.run('label.update', { entityId: label.id, data: changes, optimistic: () => patch(replica.labels, label.id, changes as Partial<Label>) })
  }

  function deleteLabel(label: Label): void {
    ops.run('label.delete', {
      entityId: label.id,
      optimistic: () => {
        delete replica.labels[label.id]
        for (const card of Object.values(replica.cards)) {
          if (card.label_ids.includes(label.id)) patch(replica.cards, card.id, { label_ids: card.label_ids.filter((id) => id !== label.id) })
        }
      },
    })
  }

  // ---- Campos personalizados ----
  function createField(boardId: string, field: { name: string; type: CustomFieldType; options?: CustomFieldOption[]; show_on_front?: boolean; sum_in_lists?: boolean; unit?: string | null }): string {
    const id = uuid7()
    const position = positionBetween(replica.fieldsOf(boardId).at(-1), undefined)
    const data = {
      id, board_id: boardId, position, name: field.name, type: field.type, show_on_front: field.show_on_front ?? false,
      ...(field.type === 'list' ? { options: field.options ?? [] } : {}),
      // Solo los de número se suman en las listas (docs/personalizacion.md#suma-de-campos)
      ...(field.type === 'number' ? { sum_in_lists: field.sum_in_lists ?? false, unit: field.unit?.trim() || null } : {}),
    }
    ops.run('custom_field.create', {
      data,
      optimistic: () => (replica.customFields[id] = { options: [], sum_in_lists: false, unit: null, version: 0, ...data } as CustomField),
    })
    return id
  }

  function updateField(field: CustomField, changes: { name?: string; options?: CustomFieldOption[]; show_on_front?: boolean; sum_in_lists?: boolean; unit?: string | null; position?: string }): void {
    ops.run('custom_field.update', {
      entityId: field.id,
      data: changes,
      optimistic: () => {
        patch(replica.customFields, field.id, changes)
        // Los valores de las opciones quitadas desaparecen
        if (changes.options) {
          const kept = new Set(changes.options.map((o) => o.id))
          dropValues(field, (value) => !kept.has(String(value)))
        }
      },
    })
  }

  function deleteField(field: CustomField): void {
    ops.run('custom_field.delete', {
      entityId: field.id,
      optimistic: () => {
        delete replica.customFields[field.id]
        dropValues(field, () => true)
      },
    })
  }

  function dropValues(field: CustomField, drop: (value: CustomFieldValue) => boolean): void {
    for (const card of Object.values(replica.cards)) {
      if (card.board_id !== field.board_id) continue
      const kept = card.custom_fields.filter((f) => f.field_id !== field.id || !drop(f.value))
      if (kept.length !== card.custom_fields.length) patch(replica.cards, card.id, { custom_fields: kept })
    }
  }

  /** Fija o quita (`null`) el valor de un campo. El valor ya viene normalizado (lib/customFields). */
  function setFieldValue(card: Card, field: CustomField, value: CustomFieldValue | null): void {
    const others = card.custom_fields.filter((f) => f.field_id !== field.id)
    ops.run('card.field', {
      entityId: card.id,
      data: { field_id: field.id, value },
      optimistic: () => patch(replica.cards, card.id, { custom_fields: value === null ? others : [...others, { field_id: field.id, value }] }),
    })
  }

  // ---- Checklists ----
  function createChecklist(cardId: string, title: string): void {
    const id = uuid7()
    const position = positionBetween(replica.checklistsOf(cardId).at(-1), undefined)
    ops.run('checklist.create', { data: { id, card_id: cardId, title, position }, optimistic: () => (replica.checklists[id] = { id, card_id: cardId, title, position, version: 0 } as Checklist) })
  }

  function updateChecklist(checklist: Checklist, title: string): void {
    ops.run('checklist.update', { entityId: checklist.id, data: { title }, optimistic: () => patch(replica.checklists, checklist.id, { title }) })
  }

  function deleteChecklist(checklist: Checklist): void {
    ops.run('checklist.delete', { entityId: checklist.id, optimistic: () => delete replica.checklists[checklist.id] })
  }

  function createItem(checklistId: string, text: string): void {
    const id = uuid7()
    const position = positionBetween(replica.itemsOf(checklistId).at(-1), undefined)
    ops.run('checklist_item.create', {
      data: { id, checklist_id: checklistId, text, position },
      optimistic: () => (replica.checklistItems[id] = { id, checklist_id: checklistId, text, position, checked: false, checked_at: null, due_at: null, assignee_id: null, version: 0 } as ChecklistItem),
    })
  }

  function updateItem(item: ChecklistItem, changes: { text?: string; checked?: boolean }): void {
    ops.run('checklist_item.update', {
      entityId: item.id,
      data: changes,
      optimistic: () => patch(replica.checklistItems, item.id, { ...changes, ...('checked' in changes ? { checked_at: changes.checked ? now() : null } : {}) }),
    })
  }

  function deleteItem(item: ChecklistItem): void {
    ops.run('checklist_item.delete', { entityId: item.id, optimistic: () => delete replica.checklistItems[item.id] })
  }

  // ---- Comentarios ----
  /** Comentario nuevo; con `parentId`, respuesta en el hilo de ese comentario (un solo nivel). */
  function comment(cardId: string, body: string, parentId?: string | null): void {
    const id = uuid7()
    // La API cuelga la respuesta de la raíz: aquí también, para que se vea ya en su sitio
    const parent = parentId ? replica.comments[cardId]?.[parentId] : undefined
    const root = parent?.parent_id ?? parentId ?? null
    ops.run('comment.create', {
      data: { id, card_id: cardId, body, ...(root ? { parent_id: root } : {}) },
      optimistic: () => {
        const byCard = (replica.comments[cardId] ??= {})
        byCard[id] = {
          id, card_id: cardId, body, user: replica.me, reactions: [], edited_at: null, parent_id: root, pinned_at: null, pinned_by: null,
          version: 0, created_at: now(),
        } as Comment
      },
    })
  }

  /** Fija el comentario arriba de la tarjeta (suelta el que hubiera) o lo suelta. */
  function pinComment(c: Comment, pinned: boolean): void {
    ops.run('comment.pin', {
      entityId: c.id,
      data: { pinned },
      optimistic: () => {
        const byCard = replica.comments[c.card_id] ?? {}
        if (pinned) {
          for (const other of Object.values(byCard)) if (other.id !== c.id && other.pinned_at) patch(byCard, other.id, { pinned_at: null, pinned_by: null })
        }
        patch(byCard, c.id, pinned ? { pinned_at: now(), pinned_by: replica.me?.id ?? null } : { pinned_at: null, pinned_by: null })
      },
    })
  }

  function editComment(c: Comment, body: string): void {
    ops.run('comment.update', { entityId: c.id, data: { body }, optimistic: () => patch(replica.comments[c.card_id] ?? {}, c.id, { body, edited_at: now() }) })
  }

  function deleteComment(c: Comment): void {
    ops.run('comment.delete', { entityId: c.id, optimistic: () => delete replica.comments[c.card_id]?.[c.id] })
  }

  function react(c: Comment, emoji: string, reacted: boolean): void {
    ops.run('comment.reaction', { entityId: c.id, data: { emoji, reacted } })
  }

  return {
    updateBoard, star, createList, updateList, archiveList, createCard, copyCard, mirrorCard, updateCard, moveCard, completeCard, archiveCard, deleteCard,
    toggleLabel, toggleMember, toggleBlocker, watchCard, snoozeCard, setReminder, createLabel, updateLabel, deleteLabel, createField, updateField, deleteField, setFieldValue,
    createChecklist, updateChecklist, deleteChecklist,
    createItem, updateItem, deleteItem, comment, editComment, deleteComment, react, pinComment,
  }
}
