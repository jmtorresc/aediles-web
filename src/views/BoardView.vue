<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { VueDraggable } from 'vue-draggable-plus'
import { mdiCardMultipleOutline, mdiPlus } from '@mdi/js'
import { api } from '@/api/http'
import type { BoardList, Card } from '@/api/types'
import { boardBackgroundStyle } from '@/composables/useBoardBackground'
import { isLightBackground } from '@/lib/palette'
import { positionBetween, useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { usePresenceStore } from '@/stores/presence'
import { boardFilters, filterBarOpen } from '@/composables/useBoardPrefs'
import { cardMatcher, type FilterContext } from '@/lib/boardFilter'
import { useClock } from '@/composables/useClock'
import { useTemplateActions } from '@/composables/useBoardTemplates'
import BoardHeader from '@/components/board/BoardHeader.vue'
import BoardFilterBar from '@/components/board/BoardFilterBar.vue'
import BoardColumn from '@/components/board/BoardColumn.vue'
import CardDialog from '@/components/card/CardDialog.vue'
import CardTable from '@/components/board/CardTable.vue'

const props = defineProps<{ boardId: string; cardId?: string }>()
const replica = useReplicaStore()
const actions = useActions()
const router = useRouter()
const route = useRoute()
const ui = useUiStore()
const templates = useTemplateActions()
const error = ref(false)
const mirrorId = computed(() => (typeof route.query.mirror === 'string' ? route.query.mirror : undefined))
const addingList = ref(false)
const listName = ref('')
const listInput = ref<HTMLInputElement | null>(null)

const board = computed(() => replica.boards[props.boardId])
// Vista de tabla (docs/personalizacion.md#vista-de-tabla): las tarjetas abiertas, sin espejos ni plantillas
const tableView = computed(() => route.query.view === 'table')
const tableCards = computed(() => Object.values(replica.cards)
  .filter((c) => c.board_id === props.boardId && !c.archived_at && !c.mirror_of_id && !c.is_template && !!c.list_id && !!replica.lists[c.list_id] && !replica.lists[c.list_id]!.archived_at))
const editable = computed(() => !!board.value && !board.value.closed_at && (board.value.my_role === 'admin' || board.value.my_role === 'member'))
const canJoin = computed(() => !!board.value && !board.value.my_role && board.value.visibility === 'workspace')
const lists = ref<BoardList[]>([])
watch(() => replica.listsOf(props.boardId), (v) => (lists.value = [...v]), { immediate: true })

// Filtro del tablero en la vista de columnas (docs/personalizacion.md#filtrar-el-tablero)
const filterContext: FilterContext = {
  label: (id) => replica.labels[id],
  user: (id) => replica.userById(id) as { id: string; name: string; username?: string } | undefined,
  listName: (id) => (id ? replica.lists[id]?.name ?? null : null),
  boardName: (id) => (id ? replica.boards[id]?.name ?? null : null),
  original: (card) => (card.mirror_of_id ? replica.cards[card.mirror_of_id] : undefined),
}
const filterQuery = computed(() => boardFilters[props.boardId] ?? '')
// «Vencidas», «vence:hoy»…: con el reloj, el filtro se recalcula solo al pasar el tiempo
const clock = useClock()
const matcher = computed(() => (tableView.value ? null : cardMatcher(filterQuery.value, filterContext, replica.me?.id ?? null, new Date(clock.value))))
const showFilterBar = computed(() => !tableView.value && (!!filterBarOpen[props.boardId] || filterQuery.value.trim() !== ''))
const openCards = computed(() => lists.value.flatMap((l) => replica.cardsOfList(l.id)))
const shownCount = computed(() => (matcher.value ? openCards.value.filter(matcher.value).length : openCards.value.length))

watch(() => props.boardId, async (id) => {
  error.value = false
  try {
    await replica.loadBoard(id)
  } catch {
    error.value = true
  }
}, { immediate: true })

// Presencia: mientras se ve el tablero, se avisa a la API (docs/sincronizacion.md#presencia)
const presence = usePresenceStore()
watch(() => props.boardId, (id) => presence.enter(id), { immediate: true })
onBeforeUnmount(() => presence.leave())

// Si se pierde el acceso con el tablero abierto, se sale de él
watch(board, (b, before) => {
  if (!b && before) void router.replace({ name: 'home' })
})

/** Una espejo abre su original (si está disponible), recordando desde qué espejo se abrió. */
function openCard(card: Card): void {
  const original = card.mirror_of_id ? replica.cards[card.mirror_of_id] : undefined
  if (original && original.board_id && !original.archived_at) {
    void router.push({ name: 'board-card', params: { boardId: props.boardId, cardId: original.id }, query: { mirror: card.id, ...viewQuery() } })
    return
  }
  void router.push({ name: 'board-card', params: { boardId: props.boardId, cardId: card.id }, query: viewQuery() })
}

function viewQuery(): Record<string, string> {
  return tableView.value ? { view: 'table' } : {}
}

function closeCard(): void {
  void router.push({ name: 'board', params: { boardId: props.boardId }, query: tableView.value ? { view: 'table' } : {} })
}

async function startList(): Promise<void> {
  addingList.value = true
  await nextTick()
  listInput.value?.focus()
}

function addList(): void {
  const name = listName.value.trim()
  if (name) actions.createList(props.boardId, name)
  listName.value = ''
  listInput.value?.focus()
}

function onListEnd(event: { item: HTMLElement; newIndex?: number }): void {
  const id = event.item.dataset.listId
  const list = id ? replica.lists[id] : undefined
  if (!list || event.newIndex === undefined) return
  const siblings = replica.listsOf(props.boardId).filter((l) => l.id !== id)
  const position = positionBetween(siblings[event.newIndex - 1], siblings[event.newIndex])
  if (position !== list.position) actions.updateList(list, { position })
}

async function join(): Promise<void> {
  await api(`/boards/${props.boardId}/join`, { method: 'POST' })
  await replica.loadBoard(props.boardId, true)
}
</script>

<template>
  <div v-if="board" class="board" :style="boardBackgroundStyle(board)">
    <BoardHeader :board="board" />
    <BoardFilterBar v-if="showFilterBar" :board-id="boardId" :shown="shownCount" :total="openCards.length" :light="isLightBackground(board.background)" />
    <v-alert v-if="board.closed_at" type="info" variant="flat" density="compact" rounded="0" class="board-alert">{{ $t('board.closed') }}</v-alert>
    <v-alert v-else-if="board.is_template" type="info" variant="flat" density="compact" rounded="0" class="board-alert" :icon="mdiCardMultipleOutline">
      {{ $t('template.boardHint') }}
      <template #append>
        <div class="d-flex flex-wrap ga-2">
          <v-btn
            v-if="board.my_role === 'admin'" size="small" variant="text" class="text-none" :disabled="!ui.online"
            @click="templates.stopTemplate(board)"
          >
            {{ $t('template.stop') }}
          </v-btn>
          <v-btn size="small" variant="flat" color="surface" class="text-none" @click="templates.createFrom(board)">{{ $t('template.useBoard') }}</v-btn>
        </div>
      </template>
    </v-alert>
    <v-alert v-else-if="canJoin" type="info" variant="flat" density="compact" rounded="0" class="board-alert">
      {{ $t('board.joinHint') }}
      <template #append><v-btn size="small" variant="flat" color="surface" @click="join">{{ $t('board.join') }}</v-btn></template>
    </v-alert>

    <div v-if="tableView" class="table-pane">
      <v-sheet rounded="lg" class="pa-4">
        <CardTable :cards="tableCards" mode="board" :board-id="boardId" @open="openCard" />
      </v-sheet>
    </div>
    <div v-else class="lanes">
      <VueDraggable v-model="lists" class="d-flex ga-3 align-start lanes-inner" handle=".list-handle" :animation="150" :disabled="!editable" group="lists" @end="onListEnd">
        <div v-for="list in lists" :key="list.id" :data-list-id="list.id" class="lane">
          <BoardColumn :list="list" :editable="editable" :matcher="matcher" @open="openCard" />
        </div>
      </VueDraggable>

      <div v-if="editable" class="add-list">
        <v-sheet v-if="addingList" rounded="lg" class="pa-2">
          <input
            ref="listInput" v-model="listName" class="list-input" :placeholder="$t('list.name')" maxlength="120" :aria-label="$t('list.name')"
            @keydown.enter="addList" @keydown.esc="addingList = false"
          />
          <div class="d-flex ga-2 mt-2">
            <v-btn color="primary" size="small" variant="flat" @click="addList">{{ $t('common.add') }}</v-btn>
            <v-btn size="small" variant="text" @click="addingList = false">{{ $t('common.cancel') }}</v-btn>
          </div>
        </v-sheet>
        <v-btn v-else block size="large" variant="tonal" :color="isLightBackground(board.background) ? 'grey-darken-4' : 'white'" class="justify-start text-none" :prepend-icon="mdiPlus" @click="startList">{{ $t('list.add') }}</v-btn>
      </div>
    </div>

    <CardDialog v-if="cardId" :key="cardId" :card-id="cardId" :mirror-id="mirrorId" @close="closeCard" />
  </div>
  <div v-else-if="error" class="pa-12 text-center">
    <p class="text-title-large mb-4">{{ $t('sync.boardGone') }}</p>
    <v-btn :to="{ name: 'home' }">{{ $t('common.back') }}</v-btn>
  </div>
  <div v-else class="d-flex justify-center pa-16"><v-progress-circular indeterminate color="primary" /></div>
</template>

<style scoped>
.board { display: flex; flex-direction: column; height: calc(100dvh - var(--v-layout-top, 64px)); min-height: 0; }
/* v-alert crece por defecto (flex: 1 1): aquí solo ocupa su contenido */
.board-alert { flex: none; }
.lanes { flex: 1 1 auto; display: flex; gap: 12px; align-items: flex-start; overflow-x: auto; overflow-y: hidden; padding: 12px 16px 16px; scroll-snap-type: x proximity; }
.lanes-inner { height: 100%; }
.lane { height: 100%; display: flex; align-items: flex-start; }
.add-list { width: 284px; flex: none; }
.table-pane { flex: 1 1 auto; overflow: auto; padding: 12px 16px 16px; }
.list-input { width: 100%; font: inherit; padding: 8px 10px; border-radius: 8px; outline: 2px solid rgb(var(--v-theme-primary)); border: 0; background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface)); }
</style>
