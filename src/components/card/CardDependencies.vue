<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { mdiCheckCircleOutline, mdiClose, mdiHelpCircleOutline, mdiLockOpenVariantOutline, mdiLockOutline, mdiMagnify, mdiPlus } from '@mdi/js'
import { api } from '@/api/http'
import type { Card } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { useCardRefs } from '@/composables/useCardRefs'
import { cardNumberLabel } from '@/lib/cardNumbers'
import { useI18n } from 'vue-i18n'
import { switchableBoards } from '@/lib/boardGroups'
import { blockersOf, canBlock, dependentsOf, isBlocked, isDone } from '@/lib/dependencies'
import { matches, parseQuery } from '@/lib/searchQuery'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Dependencias de una tarjeta (docs/personalizacion.md#dependencias): las que la bloquean y las que
 * ella bloquea. De las que no se ven solo se sabe que existen. Bloquear va por la cola (también sin
 * conexión); buscar tarjetas de otros tableros necesita la API.
 */
const props = defineProps<{ card: Card; editable: boolean }>()
const replica = useReplicaStore()
const actions = useActions()
const ui = useUiStore()
const router = useRouter()
const { resolve } = useCardRefs()
const { t } = useI18n()

const blockers = computed(() => blockersOf(props.card).map((b) => ({ ...b, ref: resolve(b.id) })))
const dependents = computed(() => dependentsOf(props.card).map((id) => ({ id, ref: resolve(id) })))
const blocked = computed(() => isBlocked(props.card))
const show = computed(() => props.editable || blockers.value.length > 0 || dependents.value.length > 0)

function describe(card: Card): string {
  const number = cardNumberLabel(card.number)
  const board = card.board_id && card.board_id !== props.card.board_id ? replica.boards[card.board_id]?.name : null
  return [number, card.title].filter(Boolean).join(' ') + (board ? ` · ${board}` : '')
}

function open(card: Card): void {
  if (card.board_id) void router.push({ name: 'board-card', params: { boardId: card.board_id, cardId: card.id } })
}

// ---- Añadir un bloqueo: tarjetas del tablero al momento y de los demás con la búsqueda, o las
// de un solo tablero, que se carga entero al elegirlo ----
const ALL = 'all'
const scope = ref(ALL)
const unavailable = ref(false)
const scopes = computed(() => {
  const current = props.card.board_id
  return [
    { value: ALL, title: t('dependencies.allBoards') },
    ...(current ? [{ value: current, title: t('dependencies.thisBoard'), subtitle: replica.boards[current]?.name }] : []),
    ...switchableBoards(Object.values(replica.boards)).filter((b) => b.id !== current)
      .map((b) => ({ value: b.id, title: b.name, subtitle: replica.workspaces[b.workspace_id]?.name })),
  ]
})
const localBoard = computed(() => scope.value === ALL ? props.card.board_id : scope.value)
const picking = ref(false)
const query = ref('')
const remote = ref<Card[]>([])
const searching = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

const local = computed(() => {
  const q = parseQuery(query.value)
  return Object.values(replica.cards)
    .filter((c) => c.board_id === localBoard.value && !c.archived_at && canBlock(props.card, c))
    .filter((c) => !query.value.trim() || matches(q, {
      title: c.title, number: c.number, blocked: isBlocked(c), labels: [], members: [], list: replica.lists[c.list_id ?? '']?.name ?? null, board: null,
      completed_at: c.completed_at, due_at: c.due_at,
    }, replica.me?.id ?? null))
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
    .slice(0, 30)
})
const candidates = computed(() => {
  const seen = new Set(local.value.map((c) => c.id))
  return [...local.value, ...remote.value.filter((c) => !seen.has(c.id) && canBlock(props.card, c))]
})

watch([query, scope], ([q]) => {
  clearTimeout(timer)
  if (scope.value !== ALL || q.trim().length < 2 || !ui.online) {
    remote.value = []
    return
  }
  timer = setTimeout(async () => {
    searching.value = true
    try {
      const { cards } = await api<{ cards: Card[] }>('/search', { query: { q } })
      // Mientras tanto pueden haber elegido un tablero o seguido escribiendo
      if (scope.value === ALL && query.value === q) remote.value = cards.filter((c) => !c.archived_at)
    } catch {
      remote.value = []
    } finally {
      searching.value = false
    }
  }, 250)
})
watch(scope, async (id) => {
  unavailable.value = false
  if (id === ALL || id === props.card.board_id) return
  searching.value = true
  try {
    await replica.loadBoard(id)
  } catch {
    if (scope.value === id) unavailable.value = true
  } finally {
    searching.value = false
  }
})
watch(picking, (open) => {
  if (!open) {
    query.value = ''
    scope.value = ALL
    remote.value = []
  }
})

function add(candidate: Card): void {
  if (!replica.cards[candidate.id]) replica.put(replica.cards, candidate)
  actions.toggleBlocker(props.card, candidate.id, true)
  picking.value = false
}
</script>

<template>
  <section v-if="show" class="mb-6" :aria-label="$t('dependencies.title')">
    <div class="d-flex align-center mb-2">
      <v-icon :icon="blocked ? mdiLockOutline : mdiLockOpenVariantOutline" size="20" class="mr-2" />
      <h3 class="text-title-small">{{ $t('dependencies.title') }}</h3>
      <v-chip v-if="blocked" size="x-small" color="warning" variant="tonal" class="ml-2">{{ $t('dependencies.blockedShort') }}</v-chip>
      <v-spacer />
      <v-btn v-if="editable" size="small" variant="text" class="text-none" :prepend-icon="mdiPlus" @click="picking = true">{{ $t('dependencies.add') }}</v-btn>
    </div>

    <template v-if="blockers.length">
      <div class="text-body-small text-medium-emphasis mb-1">{{ $t('dependencies.blockedBy') }}</div>
      <v-list density="compact" class="dep-list mb-2" bg-color="transparent">
        <v-list-item v-for="b in blockers" :key="b.id" :ripple="false" class="px-1" @click="b.ref.status === 'ok' && open(b.ref.card)">
          <template #prepend>
            <v-icon :icon="b.done ? mdiCheckCircleOutline : mdiLockOutline" :color="b.done ? 'success' : 'warning'" size="18" :aria-label="b.done ? $t('dependencies.resolved') : $t('dependencies.pending')" />
          </template>
          <v-list-item-title :class="{ 'text-decoration-line-through text-medium-emphasis': b.done }">
            <template v-if="b.ref.status === 'ok'">{{ describe(b.ref.card) }}</template>
            <template v-else-if="b.ref.status === 'loading'">{{ $t('common.loading') }}</template>
            <span v-else class="text-medium-emphasis"><v-icon :icon="mdiHelpCircleOutline" size="16" class="mr-1" />{{ $t('dependencies.hidden') }}</span>
          </v-list-item-title>
          <template v-if="editable" #append>
            <v-btn icon size="x-small" variant="text" :aria-label="$t('dependencies.remove')" :title="$t('dependencies.remove')" @click.stop="actions.toggleBlocker(card, b.id, false)">
              <v-icon :icon="mdiClose" />
            </v-btn>
          </template>
        </v-list-item>
      </v-list>
    </template>

    <template v-if="dependents.length">
      <div class="text-body-small text-medium-emphasis mb-1">{{ $t('dependencies.blocks') }}</div>
      <v-list density="compact" class="dep-list" bg-color="transparent">
        <v-list-item v-for="d in dependents" :key="d.id" :ripple="false" class="px-1" @click="d.ref.status === 'ok' && open(d.ref.card)">
          <v-list-item-title>
            <template v-if="d.ref.status === 'ok'">{{ describe(d.ref.card) }}</template>
            <template v-else-if="d.ref.status === 'loading'">{{ $t('common.loading') }}</template>
            <span v-else class="text-medium-emphasis">{{ $t('dependencies.hidden') }}</span>
          </v-list-item-title>
        </v-list-item>
      </v-list>
    </template>
    <p v-if="!blockers.length && !dependents.length" class="text-body-small text-medium-emphasis">{{ $t('dependencies.none') }}</p>

    <v-dialog v-model="picking" max-width="520" scrollable :aria-label="$t('dependencies.addTitle')">
      <v-card :title="$t('dependencies.addTitle')">
        <v-card-text class="pb-0">
          <p class="text-body-medium text-medium-emphasis mb-3">{{ $t('dependencies.addHint') }}</p>
          <v-select v-model="scope" :items="scopes" item-props :label="$t('dependencies.board')" density="comfortable" hide-details class="mb-3" />
          <v-text-field
            v-model="query" :prepend-inner-icon="mdiMagnify" :label="$t('dependencies.search')" :loading="searching" autofocus clearable hide-details
            density="comfortable"
          />
        </v-card-text>
        <v-card-text style="max-height: 420px">
          <v-list v-if="candidates.length" density="compact">
            <v-list-item v-for="c in candidates" :key="c.id" :title="describe(c)" :subtitle="isDone(c) ? $t('dependencies.alreadyDone') : undefined" @click="add(c)" />
          </v-list>
          <p v-else-if="unavailable" class="text-body-medium text-medium-emphasis" role="status">{{ $t('dependencies.boardUnavailable') }}</p>
          <p v-else-if="!searching" class="text-body-medium text-medium-emphasis">{{ $t('search.empty') }}</p>
        </v-card-text>
        <v-card-actions><v-spacer /><v-btn @click="picking = false">{{ $t('common.cancel') }}</v-btn></v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<style scoped>
.dep-list :deep(.v-list-item) { min-height: 36px; border-radius: 8px; }
</style>
