<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import { mdiCalendarMonthOutline, mdiChevronLeft, mdiChevronRight } from '@mdi/js'
import { api } from '@/api/http'
import type { PlannerCard } from '@/api/types'
import { boardBackground } from '@/lib/palette'
import { addDays, dayKey, firstDayOfWeek, groupByDay, isOverdue, monthGrid, plannerDate, startOfDay } from '@/lib/planner'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { useActions } from '@/composables/useActions'
import { snoozeDue, type SnoozeOption } from '@/lib/snooze'
import PlannerItem from '@/components/planner/PlannerItem.vue'
import CardDialog from '@/components/card/CardDialog.vue'

/*
 * Planificador (docs/planificador.md): agenda de dos semanas y mes. Los datos vienen de
 * GET /planner porque la web no tiene todos los tableros cargados; las tarjetas que sí están
 * en la réplica se muestran con sus datos de la réplica, así los cambios se ven al momento.
 */
const AGENDA_DAYS = 14
const MONTH_CHIPS = 3

const { t, d, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const replica = useReplicaStore()
const { smAndDown } = useDisplay()
const ui = useUiStore()
const actions = useActions()

const mode = ref<'agenda' | 'month'>(route.query.vista === 'mes' ? 'month' : 'agenda')
const anchor = ref(startOfDay(new Date()))
const mine = ref(true)
const showCompleted = ref(false)
const cards = ref<PlannerCard[]>([])
const truncated = ref(false)
const loading = ref(false)
const failed = ref(false)
const openCard = computed(() => (typeof route.query.card === 'string' ? route.query.card : undefined))

const weekStart = computed(() => {
  const browser = navigator.language
  return firstDayOfWeek(browser.toLowerCase().startsWith(locale.value) ? browser : locale.value)
})
const month = computed(() => ({ year: anchor.value.getFullYear(), month: anchor.value.getMonth() }))
const grid = computed(() => monthGrid(month.value.year, month.value.month, weekStart.value))
const today = computed(() => startOfDay(new Date()))

const range = computed(() =>
  mode.value === 'agenda'
    ? { from: anchor.value, to: addDays(anchor.value, AGENDA_DAYS), overdue: anchor.value.getTime() <= today.value.getTime() }
    : { from: grid.value[0]!, to: addDays(grid.value.at(-1)!, 1), overdue: false },
)

let request = 0
async function load(): Promise<void> {
  const current = ++request
  const { from, to, overdue } = range.value
  const query = {
    from: from.toISOString(),
    to: to.toISOString(),
    scope: mine.value ? 'mine' : 'all',
    completed: showCompleted.value ? '1' : '0',
    overdue: overdue ? '1' : '0',
  }
  loading.value = true
  try {
    const response = await api<{ data: PlannerCard[]; meta: { truncated: boolean } }>('/planner', { query })
    if (current !== request) return
    cards.value = response.data
    truncated.value = response.meta.truncated
    failed.value = false
  } catch {
    if (current === request) failed.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

watch([range, mine, showCompleted], load, { immediate: true })

/** Cambia de vista: la agenda empieza en `date` (hoy por defecto) y el mes, en el del día visible. */
function setMode(value: 'agenda' | 'month', date?: Date): void {
  anchor.value = value === 'agenda'
    ? startOfDay(date ?? today.value)
    : new Date(anchor.value.getFullYear(), anchor.value.getMonth(), 1)
  mode.value = value
  void router.replace({ query: { ...route.query, vista: value === 'month' ? 'mes' : undefined } })
}

// Al volver a la pestaña puede haber cambios de otras personas en tableros no cargados
function onVisible(): void {
  if (document.visibilityState === 'visible') void load()
}
onMounted(() => document.addEventListener('visibilitychange', onVisible))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible))

/** Tarjetas con los datos de la réplica cuando los tiene (cambios propios y en tiempo real). */
const entries = computed(() =>
  cards.value
    .map((card) => {
      const live = replica.cards[card.id]
      return live ? { ...card, ...live } : card
    })
    .filter((card) => !card.archived_at && plannerDate(card) && (showCompleted.value || !card.completed_at))
    .sort((a, b) => plannerDate(a)!.getTime() - plannerDate(b)!.getTime()),
)
const byDay = computed(() => groupByDay(entries.value))
const overdue = computed(() => (range.value.overdue ? entries.value.filter((c) => isOverdue(c, range.value.from)) : []))
const agenda = computed(() =>
  Array.from({ length: AGENDA_DAYS }, (_, i) => addDays(anchor.value, i))
    .map((date) => ({ date, cards: (byDay.value.get(dayKey(date)) ?? []).filter((c) => !overdue.value.includes(c)) }))
    .filter((day) => day.cards.length),
)

/** «miércoles, 9 de diciembre» → «Miércoles, 9 de diciembre» (encabezados). */
function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase(locale.value) + text.slice(1)
}

function dayTitle(date: Date): string {
  const diff = Math.round((date.getTime() - today.value.getTime()) / 86_400_000)
  if (diff === 0) return t('planner.today')
  if (diff === 1) return t('planner.tomorrow')
  return capitalize(d(date, 'day'))
}

const title = computed(() => {
  if (mode.value === 'month') return capitalize(d(anchor.value, 'month'))
  const last = addDays(anchor.value, AGENDA_DAYS - 1)
  return new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' }).formatRange(anchor.value, last)
})

function move(step: number): void {
  anchor.value = mode.value === 'agenda'
    ? addDays(anchor.value, step * AGENDA_DAYS)
    : new Date(anchor.value.getFullYear(), anchor.value.getMonth() + step, 1)
}

function goToday(): void {
  anchor.value = mode.value === 'agenda' ? today.value : new Date(today.value.getFullYear(), today.value.getMonth(), 1)
}

function showDay(date: Date): void {
  setMode('agenda', date)
}

async function open(card: PlannerCard): Promise<void> {
  // La tarjeta se edita en la réplica: su tablero tiene que estar cargado
  if (card.board_id) await replica.loadBoard(card.board_id)
  await router.push({ query: { ...route.query, card: card.id } })
}

function closeCard(): void {
  const query = { ...route.query }
  delete query.card
  void router.replace({ query })
  void load()
}

/**
 * Pospone el vencimiento desde la agenda (docs/personalizacion.md#recordatorios-personales). La
 * tarjeta puede no estar en la réplica (tablero sin cargar): se cambia también en la lista.
 */
function setDue(card: PlannerCard, dueAt: string | null): void {
  const live = replica.cards[card.id]
  actions.updateCard(live ?? card, { due_at: dueAt })
  cards.value = cards.value.map((c) => (c.id === card.id ? { ...c, due_at: dueAt } : c))
}

function snooze(card: PlannerCard, option: SnoozeOption): void {
  if (!card.due_at) return
  const before = card.due_at
  const after = snoozeDue(card.due_at, option)
  setDue(card, after)
  ui.notify(t('snooze.done', { date: d(new Date(after), 'long') }), { action: { label: t('common.undo'), handler: () => setDue(card, before) } })
}

const weekdays = computed(() => grid.value.slice(0, 7).map((date) => d(date, 'weekday')))
</script>

<template>
  <v-container max-width="1100" class="py-8">
    <h1 class="text-headline-small font-weight-bold d-flex align-center mb-1">
      <v-icon :icon="mdiCalendarMonthOutline" class="mr-2" />{{ $t('planner.title') }}
    </h1>
    <p class="text-body-medium text-medium-emphasis mb-6">{{ $t('planner.hint') }}</p>

    <div class="d-flex flex-wrap align-center ga-3 mb-4">
      <v-btn-toggle
        :model-value="mode" mandatory divided variant="outlined" density="comfortable" :aria-label="$t('planner.view')"
        @update:model-value="setMode"
      >
        <v-btn value="agenda">{{ $t('planner.agenda') }}</v-btn>
        <v-btn value="month">{{ $t('planner.month') }}</v-btn>
      </v-btn-toggle>
      <div class="d-flex align-center ga-1">
        <v-btn :icon="mdiChevronLeft" variant="text" :aria-label="$t('planner.previous')" @click="move(-1)" />
        <v-btn variant="tonal" @click="goToday">{{ $t('planner.today') }}</v-btn>
        <v-btn :icon="mdiChevronRight" variant="text" :aria-label="$t('planner.next')" @click="move(1)" />
      </div>
      <h2 class="text-title-large" aria-live="polite">{{ title }}</h2>
      <v-spacer />
      <v-switch v-model="mine" :label="$t('planner.mine')" color="primary" hide-details density="compact" inset />
      <v-switch v-model="showCompleted" :label="$t('planner.showCompleted')" color="primary" hide-details density="compact" inset />
    </div>

    <v-progress-linear :active="loading" indeterminate color="primary" class="mb-2" />
    <v-alert v-if="failed" type="warning" variant="tonal" class="mb-4" :text="$t('planner.failed')">
      <template #append><v-btn variant="text" @click="load">{{ $t('common.retry') }}</v-btn></template>
    </v-alert>
    <v-alert v-if="truncated" type="info" variant="tonal" class="mb-4" :text="$t('planner.truncated')" />

    <!-- Agenda -->
    <template v-if="mode === 'agenda'">
      <v-list v-if="overdue.length" bg-color="transparent" class="mb-2">
        <v-list-subheader class="text-error">{{ $t('planner.overdue') }}</v-list-subheader>
        <PlannerItem v-for="card in overdue" :key="card.id" :card="card" @open="open(card)" @snooze="snooze(card, $event)" />
      </v-list>
      <v-list v-for="day in agenda" :key="day.date.getTime()" bg-color="transparent" class="mb-2">
        <v-list-subheader :class="{ 'text-primary': day.date.getTime() === today.getTime() }">
          {{ dayTitle(day.date) }}
        </v-list-subheader>
        <PlannerItem v-for="card in day.cards" :key="card.id" :card="card" @open="open(card)" @snooze="snooze(card, $event)" />
      </v-list>
      <v-empty-state
        v-if="!loading && !failed && !overdue.length && !agenda.length"
        :icon="mdiCalendarMonthOutline" :headline="$t('planner.empty')" :text="$t('planner.emptyHint')"
      />
    </template>

    <!-- Mes -->
    <div v-else class="planner-month" role="table" :aria-label="title">
      <div class="planner-row" role="row">
        <div v-for="name in weekdays" :key="name" class="planner-weekday text-label-large text-medium-emphasis" role="columnheader">{{ name }}</div>
      </div>
      <div v-for="week in grid.length / 7" :key="week" class="planner-row" role="row">
        <section
          v-for="date in grid.slice((week - 1) * 7, week * 7)" :key="date.getTime()" role="cell"
          class="planner-day" :class="{ 'planner-other': date.getMonth() !== month.month }"
          :aria-label="d(date, 'fullDay')"
        >
          <button
            type="button" class="planner-number text-label-large" :class="{ 'planner-today': date.getTime() === today.getTime() }"
            :aria-label="$t('planner.showDay', { day: d(date, 'fullDay') })" @click="showDay(date)"
          >
            {{ date.getDate() }}
          </button>
          <template v-if="smAndDown">
            <span v-if="byDay.get(dayKey(date))?.length" class="planner-count text-label-small">{{ byDay.get(dayKey(date))!.length }}</span>
          </template>
          <template v-else>
            <button
              v-for="card in (byDay.get(dayKey(date)) ?? []).slice(0, MONTH_CHIPS)" :key="card.id" type="button"
              class="planner-chip text-body-small" :class="{ 'planner-done': card.completed_at }"
              :style="{ '--board': card.board ? boardBackground(card.board.background) : 'rgb(var(--v-theme-secondary))' }"
              :title="card.title" @click="open(card)"
            >
              {{ card.title }}
            </button>
            <v-menu v-if="(byDay.get(dayKey(date))?.length ?? 0) > MONTH_CHIPS">
              <template #activator="{ props }">
                <button type="button" class="planner-more text-label-medium" v-bind="props">
                  {{ $t('planner.more', { n: byDay.get(dayKey(date))!.length - MONTH_CHIPS }) }}
                </button>
              </template>
              <v-list density="compact" min-width="260">
                <v-list-subheader>{{ capitalize(d(date, 'day')) }}</v-list-subheader>
                <PlannerItem v-for="card in byDay.get(dayKey(date))" :key="card.id" :card="card" @open="open(card)" @snooze="snooze(card, $event)" />
              </v-list>
            </v-menu>
          </template>
        </section>
      </div>
    </div>

    <CardDialog v-if="openCard" :key="openCard" :card-id="openCard" @close="closeCard" />
  </v-container>
</template>

<style scoped>
.planner-month {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 16px;
  overflow: hidden;
}
.planner-row {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
.planner-weekday {
  padding: 8px;
  text-align: center;
  text-transform: capitalize;
}
.planner-day {
  min-height: 112px;
  padding: 4px 6px 6px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-left: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.planner-day:first-child {
  border-left: none;
}
.planner-other {
  background: rgba(var(--v-theme-on-surface), 0.03);
}
.planner-other .planner-number {
  opacity: 0.5;
}
.planner-number,
.planner-chip,
.planner-more {
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.planner-number {
  align-self: flex-start;
  min-width: 28px;
  height: 28px;
  border-radius: 14px;
  padding: 0 6px;
}
.planner-number:hover,
.planner-chip:hover,
.planner-more:hover {
  background: rgba(var(--v-theme-on-surface), 0.08);
}
.planner-today {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}
.planner-today:hover {
  background: rgb(var(--v-theme-primary));
}
.planner-chip {
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  border-radius: 6px;
  padding: 2px 6px 2px 12px;
  position: relative;
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.planner-chip::before {
  content: '';
  position: absolute;
  left: 3px;
  top: 4px;
  bottom: 4px;
  width: 3px;
  border-radius: 2px;
  background: var(--board);
}
.planner-done {
  text-decoration: line-through;
  opacity: 0.6;
}
.planner-more {
  text-align: left;
  padding: 1px 6px;
  border-radius: 6px;
  color: rgb(var(--v-theme-primary));
}
.planner-count {
  align-self: center;
  min-width: 20px;
  height: 20px;
  border-radius: 10px;
  text-align: center;
  line-height: 20px;
  background: rgb(var(--v-theme-secondary));
  color: rgb(var(--v-theme-on-secondary));
}
.planner-day:focus-within {
  outline: none;
}
.planner-number:focus-visible,
.planner-chip:focus-visible,
.planner-more:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 1px;
}
@media (max-width: 959.98px) {
  .planner-day {
    min-height: 64px;
    align-items: center;
    padding: 4px 2px;
  }
  .planner-number {
    align-self: center;
  }
}
</style>
