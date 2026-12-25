<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { VueDraggable } from 'vue-draggable-plus'
import {
  mdiArchiveArrowDownOutline, mdiArchiveOutline, mdiArrowCollapseHorizontal, mdiArrowExpandHorizontal, mdiChevronRight, mdiContentCopy, mdiDotsHorizontal,
  mdiGaugeFull, mdiPlus, mdiSort, mdiSwapHorizontal,
} from '@mdi/js'
import type { BoardList, Card } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { useListActions } from '@/composables/useListActions'
import { collapsedLists, setCollapsed } from '@/composables/useBoardPrefs'
import { describeSum, dropPosition, formatSum, listCount, SORTS, sumFields } from '@/lib/listActions'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import CardTile from './CardTile.vue'
import InlineEdit from '@/components/common/InlineEdit.vue'
import ListLimitDialog from './ListLimitDialog.vue'
import CopyListDialog from './CopyListDialog.vue'
import MoveAllCardsDialog from './MoveAllCardsDialog.vue'

/**
 * Una lista del tablero. Con el filtro del tablero (`matcher`) solo pinta las que lo cumplen y lo
 * dice en el contador («3 de 12»); el límite de tarjetas y las sumas de los campos se ven en la
 * cabecera, y su menú tiene las acciones de lista (docs/personalizacion.md).
 */
const props = defineProps<{ list: BoardList; editable: boolean; matcher?: ((card: Card) => boolean) | null }>()
const emit = defineEmits<{ open: [card: Card] }>()
const replica = useReplicaStore()
const actions = useActions()
const listActions = useListActions()
const { t, locale } = useI18n()

/**
 * Las listas largas se pintan por tandas: las primeras tarjetas y más al acercarse al final
 * (un tablero de miles de tarjetas tardaría segundos y ocuparía cientos de MiB de una vez).
 * Lo pintado es siempre el principio de la lista, así que las posiciones al soltar se calculan
 * con la lista completa de la réplica.
 */
const PAGE = 30
const all = ref<Card[]>([])
const limit = ref(PAGE)
// Copia local para SortableJS; la verdad está en la réplica y se vuelve a ordenar tras cada cambio
const cards = ref<Card[]>([])
watch(() => replica.cardsOfList(props.list.id), (v) => (all.value = v), { immediate: true })
/** Las que se ven: todas o, con el filtro del tablero, las que lo cumplen. */
const visible = computed(() => (props.matcher ? all.value.filter(props.matcher) : all.value))
watch([visible, limit], () => (cards.value = visible.value.slice(0, limit.value)), { immediate: true })

// ---- Cabecera: contador con el límite (solo avisa) y sumas de los campos de número ----
const count = computed(() => listCount(all.value.length, props.matcher ? visible.value.length : null, props.list.card_limit,
  (n, total) => t('listActions.countOf', { n, total })))
const countLabel = computed(() => [
  props.matcher ? t('listActions.countOfLong', { n: visible.value.length, total: all.value.length }) : t('list.cards', { n: all.value.length }, all.value.length),
  props.list.card_limit ? t('listActions.limitAria', { n: props.list.card_limit }) : '',
  count.value.over ? t('listActions.overLimit') : '',
].filter(Boolean).join('. '))
const sums = computed(() => sumFields(visible.value, replica.fieldsOf(props.list.board_id)).filter((s) => s.count > 0))
const sumsLabel = computed(() => sums.value.map((s) => describeSum(s, locale.value)).join(', '))

// ---- Plegar (en este navegador) ----
const collapsed = computed(() => collapsedLists.has(props.list.id))

// ---- Acciones de lista ----
const limitOpen = ref(false)
const copyOpen = ref(false)
const moveAllOpen = ref(false)

const scroller = ref<HTMLElement | null>(null)
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | undefined
// Al plegar y desplegar la lista, el final es un elemento nuevo: se vuelve a observar
watch(sentinel, (element) => {
  observer?.disconnect()
  observer = undefined
  if (!element) return
  if (typeof IntersectionObserver === 'undefined') {
    limit.value = Number.POSITIVE_INFINITY
    return
  }
  observer = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting) && limit.value < all.value.length) limit.value += PAGE
  }, { root: scroller.value, rootMargin: '400px 0px' })
  observer.observe(element)
}, { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())

const composing = ref(false)
const draft = ref('')
const composer = ref<HTMLTextAreaElement | null>(null)

// Atajo «n»: escribir una tarjeta nueva en esta lista (docs/personalizacion.md#atajos-de-teclado)
const ui = useUiStore()
watch(() => ui.composeIn, (listId) => {
  if (listId !== props.list.id) return
  ui.composeIn = null
  if (!props.editable) return
  setCollapsed(props.list.id, false)
  void nextTick(() => startComposing())
})

async function startComposing(): Promise<void> {
  composing.value = true
  await nextTick()
  composer.value?.focus()
}

async function addCard(): Promise<void> {
  // La tarjeta nueva va al final: se pinta la lista entera para verla
  limit.value = Number.POSITIVE_INFINITY
  const title = draft.value.trim()
  if (title) actions.createCard({ listId: props.list.id }, title)
  draft.value = ''
  await nextTick()
  composer.value?.focus()
}

/** Al soltar: posición entre los vecinos del destino (la lista de destino puede ser otra). */
function onEnd(event: { item: HTMLElement; to: HTMLElement; newIndex?: number }): void {
  const cardId = event.item.dataset.cardId ?? event.item.querySelector<HTMLElement>('[data-card-id]')?.dataset.cardId
  const targetListId = event.to.dataset.listId
  const card = cardId ? replica.cards[cardId] : undefined
  if (!card || !targetListId || event.newIndex === undefined) return
  // El índice es entre las que se ven (con el filtro del tablero, solo las que lo cumplen)
  const all = replica.cardsOfList(targetListId).filter((c) => c.id !== card.id)
  const shown = props.matcher ? all.filter(props.matcher) : all
  const position = dropPosition(all, shown, event.newIndex)
  if (card.list_id === targetListId && card.position === position) return
  actions.moveCard(card, { listId: targetListId, position })
}
</script>

<template>
  <!-- Plegada: una franja con el nombre y el contador; al pulsarla se despliega -->
  <section v-if="collapsed" class="column collapsed list-handle" :aria-label="list.name">
    <v-btn
      icon variant="text" size="small" class="mt-2" :aria-label="$t('listActions.expand', { name: list.name })" :title="$t('listActions.expand', { name: list.name })"
      @click="setCollapsed(list.id, false)"
    >
      <v-icon :icon="mdiArrowExpandHorizontal" />
    </v-btn>
    <v-chip size="x-small" :variant="count.over ? 'flat' : 'text'" :color="count.over ? 'warning' : undefined" class="mt-1" :aria-label="countLabel">{{ count.text }}</v-chip>
    <button type="button" class="collapsed-name text-title-small font-weight-bold" @click="setCollapsed(list.id, false)">{{ list.name }}</button>
  </section>

  <section v-else class="column" :aria-label="list.name">
    <header class="d-flex align-center pl-3 pr-1 pt-2 pb-1 list-handle">
      <InlineEdit
        :model-value="list.name" :disabled="!editable" text-class="text-title-small font-weight-bold" :label="$t('list.name')"
        @update:model-value="(name) => actions.updateList(list, { name })"
      />
      <v-chip
        size="x-small" :variant="count.over ? 'flat' : 'text'" :color="count.over ? 'warning' : undefined" class="ml-1 flex-none"
        :class="{ 'text-medium-emphasis': !count.over }" :aria-label="countLabel" :title="countLabel"
      >
        {{ count.text }}
      </v-chip>
      <v-spacer />
      <v-menu>
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" icon size="small" variant="text" :aria-label="$t('list.actions', { name: list.name })"><v-icon :icon="mdiDotsHorizontal" /></v-btn>
        </template>
        <v-list role="menu" density="compact" min-width="250">
          <template v-if="editable">
            <v-menu location="end" :disabled="!all.length">
              <template #activator="{ props: sub }">
                <v-list-item v-bind="sub" role="menuitem" aria-haspopup="menu" :prepend-icon="mdiSort" :append-icon="mdiChevronRight" :title="$t('listActions.sort')" :disabled="!all.length" />
              </template>
              <v-list role="menu" density="compact">
                <v-list-item v-for="by in SORTS" :key="by" role="menuitem" :title="$t(`listActions.sortBy.${by}`)" @click="listActions.sortList(list, by)" />
              </v-list>
            </v-menu>
            <v-list-item role="menuitem" :prepend-icon="mdiSwapHorizontal" :title="$t('listActions.moveAll')" :disabled="!all.length" @click="moveAllOpen = true" />
            <v-list-item role="menuitem" :prepend-icon="mdiArchiveOutline" :title="$t('listActions.archiveAll')" :disabled="!all.length" @click="listActions.archiveAllCards(list)" />
            <v-list-item role="menuitem" :prepend-icon="mdiContentCopy" :title="$t('listActions.copy')" @click="copyOpen = true" />
            <v-list-item role="menuitem" :prepend-icon="mdiGaugeFull" :title="$t('listActions.limit')" :subtitle="list.card_limit ? $t('listActions.limitCurrent', { n: list.card_limit }) : undefined" @click="limitOpen = true" />
          </template>
          <v-list-item role="menuitem" :prepend-icon="mdiArrowCollapseHorizontal" :title="$t('listActions.collapse')" @click="setCollapsed(list.id, true)" />
          <template v-if="editable">
            <v-divider class="my-1" />
            <v-list-item role="menuitem" :prepend-icon="mdiArchiveArrowDownOutline" :title="$t('list.archive')" @click="actions.archiveList(list, true)" />
          </template>
        </v-list>
      </v-menu>
    </header>
    <div v-if="sums.length" class="sums px-3 pb-1 text-body-small text-medium-emphasis" :aria-label="sumsLabel" :title="sumsLabel">
      <span v-for="s in sums" :key="s.field.id" class="sum">Σ {{ formatSum(s, locale) }}</span>
    </div>

    <div ref="scroller" class="scroller">
      <VueDraggable
        v-model="cards" class="cards" group="cards" :animation="150" :disabled="!editable" :data-list-id="list.id"
        ghost-class="ghost" drag-class="dragging" :delay="120" :delay-on-touch-only="true" @end="onEnd"
      >
        <CardTile v-for="card in cards" :key="card.id" :card="card" @open="emit('open', card)" />
      </VueDraggable>
      <div ref="sentinel" class="sentinel" aria-hidden="true"></div>
    </div>

    <footer v-if="editable" class="pa-2">
      <div v-if="composing">
        <textarea
          ref="composer" v-model="draft" class="composer" rows="2" :placeholder="$t('card.title')" :aria-label="$t('card.title')" maxlength="512"
          @keydown.enter.exact.prevent="addCard" @keydown.esc="composing = false" @blur="!draft.trim() && (composing = false)"
        ></textarea>
        <div class="d-flex ga-2 mt-2">
          <v-btn color="primary" size="small" variant="flat" @mousedown.prevent @click="addCard">{{ $t('common.add') }}</v-btn>
          <v-btn size="small" variant="text" @click="composing = false">{{ $t('common.cancel') }}</v-btn>
        </div>
      </div>
      <v-btn v-else block variant="text" class="justify-start text-none" :prepend-icon="mdiPlus" @click="startComposing">{{ $t('card.add') }}</v-btn>
    </footer>

    <ListLimitDialog v-if="limitOpen" v-model="limitOpen" :list="list" />
    <CopyListDialog v-if="copyOpen" v-model="copyOpen" :list="list" />
    <MoveAllCardsDialog v-if="moveAllOpen" v-model="moveAllOpen" :list="list" />
  </section>
</template>

<style scoped>
.column {
  width: 284px; flex: none; display: flex; flex-direction: column; max-height: 100%;
  background: rgb(var(--v-theme-surface-variant)); border-radius: 14px;
}
.list-handle { cursor: grab; }
.scroller { overflow-y: auto; flex: 0 1 auto; min-height: 12px; }
.cards { display: flex; flex-direction: column; gap: 8px; padding: 4px 8px; min-height: 12px; }
/* Las tarjetas (con overflow: hidden) se encogerían hasta cero en una lista larga: se desplaza la lista */
.cards > * { flex: none; }
.sentinel { height: 1px; }
.ghost { opacity: .4; }
.composer {
  width: 100%; resize: none; font: inherit; padding: 8px 10px; border-radius: 10px; border: 0; outline: 2px solid rgb(var(--v-theme-primary));
  background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface)); box-shadow: 0 1px 2px rgba(0, 0, 0, .15);
}
.flex-none { flex: none; }
.sums { display: flex; flex-wrap: wrap; column-gap: 10px; font-variant-numeric: tabular-nums; }
.sum { white-space: nowrap; }
/* Plegada: una franja estrecha con el nombre en vertical */
.column.collapsed { width: 44px; align-items: center; padding-bottom: 12px; }
.collapsed-name {
  writing-mode: vertical-rl; margin-top: 8px; max-height: 60vh; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  background: none; border: 0; color: inherit; cursor: pointer; padding: 4px 0;
}
.collapsed-name:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); border-radius: 4px; }
@media (max-width: 600px) { .column:not(.collapsed) { width: calc(100vw - 48px); scroll-snap-align: center; } }
</style>
