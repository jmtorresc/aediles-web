<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  mdiAccountMinusOutline, mdiAccountPlusOutline, mdiArchiveArrowDownOutline, mdiArrowRight, mdiCheckCircle, mdiCheckCircleOutline, mdiClockOutline,
  mdiClose, mdiFilterVariant, mdiLockOutline, mdiTagMinusOutline, mdiTagPlusOutline,
} from '@mdi/js'
import type { Card, CustomField } from '@/api/types'
import { positionBetween, useActions } from '@/composables/useActions'
import { affected, commonBoard, undoOf, type BulkAction, type Undo } from '@/lib/bulk'
import { cardNumberLabel } from '@/lib/cardNumbers'
import { formatValue } from '@/lib/customFields'
import { dueState, fromLocalInputs } from '@/lib/dates'
import { isBlocked } from '@/lib/dependencies'
import { matches, parseQuery } from '@/lib/searchQuery'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import LabelChip from '@/components/common/LabelChip.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'

/**
 * Vista de tabla (docs/personalizacion.md#vista-de-tabla): las tarjetas de un tablero (o de un
 * espacio) en filas, con orden por columna, el filtro de la búsqueda sobre lo cargado y acciones
 * en bloque. Cada cambio es la operación de siempre por la cola; «Deshacer» manda las contrarias.
 */
const props = defineProps<{ cards: Card[]; mode: 'board' | 'workspace'; boardId?: string }>()
const emit = defineEmits<{ open: [card: Card] }>()
const replica = useReplicaStore()
const actions = useActions()
const ui = useUiStore()
const { t, d, locale } = useI18n()

const filter = ref('')
const selected = ref<string[]>([])
// En un espacio, los números son de cada tablero: primero por tablero
const sortBy = ref<{ key: string; order: 'asc' | 'desc' }[]>(props.mode === 'workspace'
  ? [{ key: 'board', order: 'asc' }, { key: 'number', order: 'asc' }]
  : [{ key: 'number', order: 'asc' }])

const fields = computed<CustomField[]>(() => (props.mode === 'board' && props.boardId ? replica.fieldsOf(props.boardId) : []))
const boardName = (card: Card) => (card.board_id ? replica.boards[card.board_id]?.name ?? '' : '')
const listName = (card: Card) => (card.list_id ? replica.lists[card.list_id]?.name ?? (card as Card & { list?: { name: string } }).list?.name ?? '' : '')
const labelsOf = (card: Card) => card.label_ids.map((id) => replica.labels[id]).filter((l) => !!l)
const membersOf = (card: Card) => card.member_ids.map((id) => replica.userById(id)).filter((u) => !!u)
const editableCard = (card: Card) => {
  const board = card.board_id ? replica.boards[card.board_id] : null
  return !!board && !board.closed_at && (board.my_role === 'admin' || board.my_role === 'member')
}

// ---- Filtro con la sintaxis de la búsqueda (docs/busqueda.md), sobre lo cargado ----
const parsed = computed(() => parseQuery(filter.value))
const rows = computed(() => props.cards.filter((card) => !filter.value.trim() || matches(parsed.value, {
  title: card.title, description: card.description, number: card.number, due_at: card.due_at, completed_at: card.completed_at,
  archived_at: card.archived_at, is_template: card.is_template, blocked: isBlocked(card),
  labels: labelsOf(card).map((l) => ({ name: l!.name, color: l!.color })),
  members: membersOf(card).map((u) => ({ id: u!.id, name: u!.name, username: (u as { username?: string }).username })),
  list: listName(card) || null, board: boardName(card) || null,
}, replica.me?.id ?? null)))

// Lo seleccionado que ya no se ve (filtro, otra persona lo archivó) deja de estarlo
watch(rows, (visible) => {
  const ids = new Set(visible.map((c) => c.id))
  selected.value = selected.value.filter((id) => ids.has(id))
})

const headers = computed(() => [
  { key: 'number', title: '#', value: (c: Card) => c.number ?? Number.MAX_SAFE_INTEGER, width: 64 },
  { key: 'title', title: t('table.title'), value: (c: Card) => c.title.toLocaleLowerCase() },
  ...(props.mode === 'workspace' ? [{ key: 'board', title: t('table.board'), value: (c: Card) => boardName(c).toLocaleLowerCase() }] : []),
  { key: 'list', title: t('table.list'), value: (c: Card) => listName(c).toLocaleLowerCase() },
  { key: 'labels', title: t('card.labels'), sortable: false },
  { key: 'members', title: t('card.members'), sortable: false },
  { key: 'start', title: t('table.start'), value: (c: Card) => c.start_at ?? '9999' },
  { key: 'due', title: t('card.due'), value: (c: Card) => c.due_at ?? '9999' },
  { key: 'completed', title: t('table.completed'), value: (c: Card) => (c.completed_at ? 0 : 1) },
  { key: 'blocked', title: t('table.blocked'), value: (c: Card) => (isBlocked(c) ? 0 : 1) },
  ...fields.value.map((f) => ({ key: `field:${f.id}`, title: f.name, value: (c: Card) => String(fieldValue(c, f) ?? '\uffff').toLocaleLowerCase() })),
])

function fieldValue(card: Card, field: CustomField): string | null {
  const value = card.custom_fields.find((v) => v.field_id === field.id)?.value
  return value === undefined ? null : formatValue(field, value, locale.value, (date) => d(date, 'short'))
}
const dueColor = (c: Card) => ({ done: 'success', overdue: 'error', soon: 'warning', later: undefined, none: undefined })[dueState(c.due_at, c.completed_at)]

// ---- Acciones en bloque ----
const chosen = computed(() => {
  const ids = new Set(selected.value)
  return props.cards.filter((c) => ids.has(c.id))
})
const editableChosen = computed(() => chosen.value.filter(editableCard))
const board = computed(() => commonBoard(editableChosen.value))
const lists = computed(() => (board.value ? replica.listsOf(board.value) : []))
const labels = computed(() => (board.value ? replica.labelsOf(board.value) : []))
const people = computed(() => (board.value ? replica.membersOf(board.value).map((m) => m.user) : []))
const dueDate = ref('')
const dueTime = ref('09:00')
const dueMenu = ref(false)

function run(action: BulkAction): void {
  const targets = affected(editableChosen.value, action)
  if (!targets.length) {
    ui.notify(t('table.nothingToChange'))
    return
  }
  const undos = targets.map((c) => undoOf(c, action)).filter((u): u is Undo => !!u)
  // Al mover, se ponen al final de la lista de destino, en el orden de la tabla
  let last = action.type === 'move' ? replica.cardsOfList(action.listId).at(-1) : undefined
  for (const card of targets) {
    switch (action.type) {
      case 'move': {
        const position = positionBetween(last, undefined)
        actions.moveCard(card, { listId: action.listId, position })
        last = { ...card, position }
        break
      }
      case 'label': actions.toggleLabel(card, action.labelId, action.attached); break
      case 'member': actions.toggleMember(card, action.userId, action.attached); break
      case 'due': actions.updateCard(card, { due_at: action.dueAt }); break
      case 'complete': actions.completeCard(card, action.completed); break
      case 'archive': actions.archiveCard(card, true); break
    }
  }
  const skipped = chosen.value.length - editableChosen.value.length
  ui.notify(t('table.applied', { n: targets.length }, targets.length) + (skipped ? ` ${t('table.skipped', { n: skipped }, skipped)}` : ''), {
    color: 'success',
    action: { label: t('common.undo'), handler: () => undo(undos) },
  })
}

function undo(undos: Undo[]): void {
  for (const u of undos) {
    const card = replica.cards[u.cardId]
    if (!card) continue
    switch (u.type) {
      case 'move': actions.moveCard(card, { listId: u.listId, position: u.position }); break
      case 'label': actions.toggleLabel(card, u.labelId, u.attached); break
      case 'member': actions.toggleMember(card, u.userId, u.attached); break
      case 'due': actions.updateCard(card, { due_at: u.dueAt }); break
      case 'complete': actions.completeCard(card, u.completed); break
      case 'archive': actions.archiveCard(card, false); break
    }
  }
}

function setDue(clear = false): void {
  run({ type: 'due', dueAt: clear ? null : fromLocalInputs(dueDate.value, dueTime.value) })
  dueMenu.value = false
}
</script>

<template>
  <div class="card-table">
    <div class="d-flex align-center flex-wrap ga-2 mb-3">
      <v-text-field
        v-model="filter" :prepend-inner-icon="mdiFilterVariant" :label="$t('table.filter')" :placeholder="$t('table.filterHint')" clearable hide-details
        density="compact" class="filter"
      />
      <v-spacer />
      <span class="text-body-small text-medium-emphasis">{{ $t('table.count', { n: rows.length }, rows.length) }}</span>
    </div>

    <!-- Barra de acciones en bloque: aparece al seleccionar -->
    <v-sheet v-if="selected.length" class="bulk d-flex align-center flex-wrap ga-1 pa-2 mb-3" rounded="lg" color="surface-variant" role="toolbar" :aria-label="$t('table.bulk')">
      <span class="text-body-medium font-weight-medium mx-2">{{ $t('table.selected', { n: selected.length }, selected.length) }}</span>
      <v-menu>
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" size="small" variant="text" class="text-none" :prepend-icon="mdiArrowRight" :disabled="!board">{{ $t('table.move') }}</v-btn>
        </template>
        <v-list density="compact"><v-list-item v-for="l in lists" :key="l.id" :title="l.name" @click="run({ type: 'move', listId: l.id })" /></v-list>
      </v-menu>
      <v-menu>
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" size="small" variant="text" class="text-none" :prepend-icon="mdiTagPlusOutline" :disabled="!board || !labels.length">{{ $t('table.label') }}</v-btn>
        </template>
        <v-list density="compact">
          <v-list-subheader>{{ $t('table.addLabel') }}</v-list-subheader>
          <v-list-item v-for="l in labels" :key="`a${l.id}`" @click="run({ type: 'label', labelId: l.id, attached: true })">
            <LabelChip :label="l" />
          </v-list-item>
          <v-list-subheader>{{ $t('table.removeLabel') }}</v-list-subheader>
          <v-list-item v-for="l in labels" :key="`r${l.id}`" :prepend-icon="mdiTagMinusOutline" @click="run({ type: 'label', labelId: l.id, attached: false })">
            <LabelChip :label="l" />
          </v-list-item>
        </v-list>
      </v-menu>
      <v-menu>
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" size="small" variant="text" class="text-none" :prepend-icon="mdiAccountPlusOutline" :disabled="!board || !people.length">{{ $t('table.member') }}</v-btn>
        </template>
        <v-list density="compact">
          <v-list-subheader>{{ $t('table.assign') }}</v-list-subheader>
          <v-list-item v-for="u in people" :key="`a${u.id}`" :title="u.name" @click="run({ type: 'member', userId: u.id, attached: true })">
            <template #prepend><UserAvatar :user="u" :size="24" class="mr-2" /></template>
          </v-list-item>
          <v-list-subheader>{{ $t('table.unassign') }}</v-list-subheader>
          <v-list-item v-for="u in people" :key="`r${u.id}`" :title="u.name" :prepend-icon="mdiAccountMinusOutline" @click="run({ type: 'member', userId: u.id, attached: false })" />
        </v-list>
      </v-menu>
      <v-menu v-model="dueMenu" :close-on-content-click="false">
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" size="small" variant="text" class="text-none" :prepend-icon="mdiClockOutline">{{ $t('card.due') }}</v-btn>
        </template>
        <v-card width="300" class="pa-3">
          <v-text-field v-model="dueDate" type="date" :label="$t('card.due')" density="compact" />
          <v-text-field v-model="dueTime" type="time" :label="$t('table.time')" density="compact" />
          <div class="d-flex ga-2">
            <v-btn color="primary" variant="flat" size="small" :disabled="!dueDate" @click="setDue()">{{ $t('common.save') }}</v-btn>
            <v-btn size="small" variant="text" @click="setDue(true)">{{ $t('table.removeDue') }}</v-btn>
          </div>
        </v-card>
      </v-menu>
      <v-btn size="small" variant="text" class="text-none" :prepend-icon="mdiCheckCircleOutline" @click="run({ type: 'complete', completed: true })">{{ $t('table.complete') }}</v-btn>
      <v-btn size="small" variant="text" class="text-none" @click="run({ type: 'complete', completed: false })">{{ $t('table.uncomplete') }}</v-btn>
      <v-btn size="small" variant="text" class="text-none" :prepend-icon="mdiArchiveArrowDownOutline" @click="run({ type: 'archive' })">{{ $t('common.archive') }}</v-btn>
      <v-spacer />
      <span v-if="!board && editableChosen.length" class="text-body-small text-medium-emphasis mr-2">{{ $t('table.severalBoards') }}</span>
      <v-btn icon size="small" variant="text" :aria-label="$t('table.clearSelection')" :title="$t('table.clearSelection')" @click="selected = []"><v-icon :icon="mdiClose" /></v-btn>
    </v-sheet>

    <v-data-table
      v-model="selected" v-model:sort-by="sortBy" multi-sort :headers="headers" :items="rows" item-value="id" show-select density="comfortable" hover
      :items-per-page="50" :items-per-page-options="[25, 50, 100, -1]" :no-data-text="$t('table.empty')" class="table"
      @click:row="(_: unknown, row: { item: Card }) => emit('open', row.item)"
    >
      <template #[`item.number`]="{ item }"><span class="num text-medium-emphasis">{{ cardNumberLabel(item.number) ?? '' }}</span></template>
      <template #[`item.title`]="{ item }">
        <span class="font-weight-medium" :class="{ 'text-medium-emphasis': item.completed_at }">{{ item.title }}</span>
      </template>
      <template #[`item.board`]="{ item }">{{ boardName(item) }}</template>
      <template #[`item.list`]="{ item }">{{ listName(item) }}</template>
      <template #[`item.labels`]="{ item }">
        <div class="d-flex flex-wrap ga-1 py-1"><LabelChip v-for="l in labelsOf(item)" :key="l!.id" :label="l!" /></div>
      </template>
      <template #[`item.members`]="{ item }">
        <div class="d-flex members"><UserAvatar v-for="u in membersOf(item)" :key="u!.id" :user="u" :size="24" /></div>
      </template>
      <template #[`item.start`]="{ item }"><span class="num">{{ item.start_at ? d(new Date(item.start_at), 'short') : '' }}</span></template>
      <template #[`item.due`]="{ item }">
        <v-chip v-if="item.due_at" size="x-small" :color="dueColor(item)" :variant="dueColor(item) ? 'flat' : 'tonal'">{{ d(new Date(item.due_at), 'short') }}</v-chip>
      </template>
      <template #[`item.completed`]="{ item }">
        <v-icon v-if="item.completed_at" :icon="mdiCheckCircle" color="success" size="18" :aria-label="$t('card.completed')" />
      </template>
      <template #[`item.blocked`]="{ item }">
        <v-icon v-if="isBlocked(item)" :icon="mdiLockOutline" color="warning" size="18" :aria-label="$t('dependencies.blocked')" />
      </template>
      <template v-for="f in fields" :key="f.id" #[`item.field:${f.id}`]="{ item }">{{ fieldValue(item, f) ?? '' }}</template>
    </v-data-table>
  </div>
</template>

<style scoped>
.filter { max-width: 460px; }
.num { font-variant-numeric: tabular-nums; }
.members > * + * { margin-left: -6px; }
.table :deep(tbody tr) { cursor: pointer; }
.bulk { position: sticky; top: 0; z-index: 2; }
</style>
