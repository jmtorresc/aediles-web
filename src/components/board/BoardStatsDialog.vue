<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  mdiAlertCircleOutline, mdiArchiveOutline, mdiCalendarBlankOutline, mdiCalendarClockOutline, mdiCardsOutline, mdiCheckCircleOutline, mdiLockOutline,
  mdiRefresh, mdiTableLarge,
} from '@mdi/js'
import { api } from '@/api/http'
import type { Board, LabelColor } from '@/api/types'
import { LABEL_COLORS } from '@/lib/palette'
import { barPercent, linePath, nearestIndex, ranked, seriesPoints, sumRowsByList, ticks, type BoardStats, type FieldSumStats } from '@/lib/stats'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import UserAvatar from '@/components/common/UserAvatar.vue'

/**
 * Estadísticas del tablero (docs/personalizacion.md#estadísticas). Sigue el método de datos de la
 * aplicación: cifras sueltas como fichas (no gráficos de una barra), barras finas de un solo tono
 * con su número al lado (el color de las etiquetas va en una muestra, nunca en la barra ni en el
 * texto), la evolución semanal como dos líneas con leyenda, nombre al final y cursor, y todo
 * también como tablas. Colores comprobados con el validador en claro y oscuro.
 */
const props = defineProps<{ modelValue: boolean; board: Board }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const ui = useUiStore()
const { t, d, n } = useI18n()

const stats = ref<BoardStats | null>(null)
const loading = ref(false)
const failed = ref(false)
const asTables = ref(false)

async function load(): Promise<void> {
  loading.value = true
  failed.value = false
  try {
    stats.value = (await api<{ data: BoardStats }>(`/boards/${props.board.id}/stats`)).data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(() => props.modelValue, (open) => {
  if (open) void load()
}, { immediate: true })

const tiles = computed(() => {
  const s = stats.value?.totals
  if (!s) return []
  return [
    { key: 'open', value: s.open, icon: mdiCardsOutline },
    { key: 'overdue', value: s.overdue, icon: mdiAlertCircleOutline },
    { key: 'dueWeek', value: s.due_week, icon: mdiCalendarClockOutline },
    { key: 'blocked', value: s.blocked, icon: mdiLockOutline },
    { key: 'noDue', value: s.no_due, icon: mdiCalendarBlankOutline },
    { key: 'completed', value: s.completed, icon: mdiCheckCircleOutline },
    { key: 'archived', value: s.archived, icon: mdiArchiveOutline },
  ]
})

// ---- Barras: listas en su orden; etiquetas y personas de más a menos ----
const lists = computed(() => stats.value?.lists ?? [])
const listMax = computed(() => Math.max(0, ...lists.value.map((l) => l.open)))
const labelName = (l: { name: string | null; color: string }) => l.name ?? t(`colors.${l.color}`)
const labels = computed(() => ranked(stats.value?.labels ?? [], labelName))
const labelMax = computed(() => Math.max(0, ...labels.value.map((l) => l.count)))
const members = computed(() => ranked(stats.value?.members ?? [], (m) => m.name))
const memberMax = computed(() => Math.max(0, ...members.value.map((m) => m.count)))
// ---- Sumas de los campos de número: por lista (en su orden) y por persona (de más a menos) ----
const sums = computed(() => (stats.value?.sums ?? []).map((sum) => {
  const byList = sumRowsByList(sum, lists.value)
  const byMember = sum.members.map((m) => ({ id: m.id, name: replica.userById(m.id)?.name ?? stats.value?.members.find((x) => x.id === m.id)?.name ?? '—', total: m.total }))
  return { sum, byList, byMember, listMax: Math.max(0, ...byList.map((l) => l.total)), memberMax: Math.max(0, ...byMember.map((m) => m.total)) }
}))
const amount = (sum: FieldSumStats, value: number) => `${n(value, { maximumFractionDigits: 2 })}${sum.unit ? ` ${sum.unit}` : ''}`
const days = (value: number | null) => (value === null ? '—' : t('stats.days', { n: n(value, { maximumFractionDigits: 1 }) }, Math.round(value)))

// ---- Evolución semanal: dos líneas en un plano de 600 × 180 ----
const W = 600
const H = 180
const PAD = { left: 32, right: 72, top: 12, bottom: 28 }
const plotW = W - PAD.left - PAD.right
const plotH = H - PAD.top - PAD.bottom
const weekly = computed(() => stats.value?.weekly ?? [])
const weeklyTicks = computed(() => ticks(Math.max(0, ...weekly.value.flatMap((w) => [w.created, w.completed]))))
const weeklyMax = computed(() => weeklyTicks.value[weeklyTicks.value.length - 1] ?? 1)
const series = computed(() => (['created', 'completed'] as const).map((key, slot) => {
  const values = weekly.value.map((w) => w[key])
  const points = seriesPoints(values, plotW, plotH, weeklyMax.value)
  return { key, slot: slot + 1, values, points, path: linePath(points), last: points[points.length - 1] }
}))
// Los nombres al final de cada línea no se pisan: si quedan cerca, se separan lo justo
const endLabels = computed(() => {
  const [a, b] = series.value
  if (!a?.last || !b?.last) return []
  const ya = a.last.y
  let yb = b.last.y
  if (Math.abs(ya - yb) < 14) yb = ya + (yb >= ya ? 14 : -14)
  return [{ s: a, y: ya }, { s: b, y: Math.max(6, Math.min(plotH + 6, yb)) }]
})
const weekLabel = (iso: string) => d(new Date(`${iso}T12:00:00`), { day: 'numeric', month: 'short' })
const xLabels = computed(() => weekly.value.map((w, i) => ({ i, text: weekLabel(w.week) })).filter((l) => l.i % 3 === 0 || l.i === weekly.value.length - 1))

const hover = ref<number | null>(null)
const svg = ref<SVGSVGElement | null>(null)
function onPointer(event: PointerEvent): void {
  const box = svg.value?.getBoundingClientRect()
  if (!box) return
  const x = ((event.clientX - box.left) / box.width) * W - PAD.left
  hover.value = nearestIndex(x, plotW, weekly.value.length)
}
function onKey(event: KeyboardEvent): void {
  const last = weekly.value.length - 1
  if (event.key === 'ArrowRight') hover.value = Math.min(last, (hover.value ?? -1) + 1)
  else if (event.key === 'ArrowLeft') hover.value = Math.max(0, (hover.value ?? last + 1) - 1)
  else return
  event.preventDefault()
}
const hoverX = computed(() => (hover.value === null ? 0 : series.value[0]?.points[hover.value]?.x ?? 0))
const tooltipStyle = computed(() => {
  const left = ((PAD.left + hoverX.value) / W) * 100
  return left > 60 ? { right: `${100 - left + 2}%` } : { left: `${left + 2}%` }
})

// Tooltip de las barras (ratón y teclado)
const barTip = ref<{ text: string; value: string } | null>(null)
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="980" scrollable :aria-label="`${$t('stats.title')} · ${board.name}`" @update:model-value="emit('update:modelValue', $event)">
    <v-card class="stats">
      <v-card-title class="d-flex align-center ga-2 pt-4">
        <span class="text-title-large">{{ $t('stats.title') }}</span>
        <span class="text-body-medium text-medium-emphasis">· {{ board.name }}</span>
        <v-spacer />
        <v-switch v-model="asTables" :true-icon="mdiTableLarge" density="compact" hide-details color="primary" :label="$t('stats.asTables')" class="flex-grow-0 mr-2" />
        <v-btn icon variant="text" size="small" :loading="loading" :disabled="!ui.online" :aria-label="$t('stats.refresh')" :title="$t('stats.refresh')" @click="load">
          <v-icon :icon="mdiRefresh" />
        </v-btn>
      </v-card-title>

      <v-card-text>
        <v-alert v-if="!ui.online && !stats" type="info" variant="tonal">{{ $t('stats.offline') }}</v-alert>
        <v-alert v-else-if="failed && !stats" type="error" variant="tonal">{{ $t('errors.generic') }}</v-alert>
        <div v-else-if="!stats" class="d-flex justify-center pa-12"><v-progress-circular indeterminate color="primary" /></div>

        <div v-else :class="{ refreshing: loading }">
          <!-- Cifras sueltas: fichas, no gráficos -->
          <div class="tiles mb-6" role="list">
            <div v-for="tile in tiles" :key="tile.key" class="tile" role="listitem">
              <div class="d-flex align-center ga-1 text-body-small text-medium-emphasis">
                <v-icon :icon="tile.icon" size="16" />{{ $t(`stats.totals.${tile.key}`) }}
              </div>
              <div class="tile-value">{{ n(tile.value) }}</div>
            </div>
          </div>

          <v-row>
            <!-- Por lista, en el orden del tablero -->
            <v-col cols="12" md="6">
              <h3 class="text-title-small mb-1">{{ $t('stats.byList') }}</h3>
              <p class="text-body-small text-medium-emphasis mb-3">{{ $t('stats.byListHint') }}</p>
              <v-table v-if="asTables" density="compact">
                <thead><tr><th>{{ $t('stats.list') }}</th><th class="text-end">{{ $t('stats.openCards') }}</th><th class="text-end">{{ $t('stats.totals.overdue') }}</th><th class="text-end">{{ $t('stats.avgDays') }}</th></tr></thead>
                <tbody>
                  <tr v-for="l in lists" :key="l.id"><td>{{ l.name }}</td><td class="text-end num">{{ l.open }}</td><td class="text-end num">{{ l.overdue }}</td><td class="text-end num">{{ days(l.avg_days_in_list) }}</td></tr>
                </tbody>
              </v-table>
              <div v-else class="meters">
                <div
                  v-for="l in lists" :key="l.id" class="meter" tabindex="0" :aria-label="`${l.name}: ${$t('stats.openN', { n: l.open }, l.open)}, ${days(l.avg_days_in_list)}`"
                  @pointerenter="barTip = { text: l.name, value: `${$t('stats.openN', { n: l.open }, l.open)} · ${$t('stats.overdueN', { n: l.overdue }, l.overdue)} · ${days(l.avg_days_in_list)}` }"
                  @pointerleave="barTip = null" @focus="barTip = { text: l.name, value: `${$t('stats.openN', { n: l.open }, l.open)} · ${days(l.avg_days_in_list)}` }" @blur="barTip = null"
                >
                  <div class="meter-name text-body-medium">{{ l.name }}<span class="d-block text-body-small text-medium-emphasis">{{ days(l.avg_days_in_list) }}</span></div>
                  <div class="meter-track"><div class="bar" :style="{ width: `${barPercent(l.open, listMax)}%` }"></div></div>
                  <div class="meter-value num">{{ l.open }}</div>
                </div>
                <p v-if="!lists.length" class="text-body-small text-medium-emphasis">{{ $t('stats.empty') }}</p>
              </div>
            </v-col>

            <!-- Por etiqueta: la muestra lleva el color; la barra, el tono de los datos -->
            <v-col cols="12" md="6">
              <h3 class="text-title-small mb-3">{{ $t('stats.byLabel') }}</h3>
              <v-table v-if="asTables" density="compact">
                <thead><tr><th>{{ $t('card.labels') }}</th><th class="text-end">{{ $t('stats.openCards') }}</th></tr></thead>
                <tbody><tr v-for="l in labels" :key="l.id"><td>{{ labelName(l) }}</td><td class="text-end num">{{ l.count }}</td></tr></tbody>
              </v-table>
              <div v-else class="meters">
                <div
                  v-for="l in labels" :key="l.id" class="meter" tabindex="0" :aria-label="`${labelName(l)}: ${l.count}`"
                  @pointerenter="barTip = { text: labelName(l), value: $t('stats.openN', { n: l.count }, l.count) }" @pointerleave="barTip = null"
                >
                  <div class="meter-name text-body-medium d-flex align-center ga-2">
                    <span class="swatch" :style="{ background: LABEL_COLORS[l.color as LabelColor]?.light ?? '#97A0AF' }" aria-hidden="true"></span>{{ labelName(l) }}
                  </div>
                  <div class="meter-track"><div class="bar" :style="{ width: `${barPercent(l.count, labelMax)}%` }"></div></div>
                  <div class="meter-value num">{{ l.count }}</div>
                </div>
                <p v-if="!labels.length" class="text-body-small text-medium-emphasis">{{ $t('stats.empty') }}</p>
              </div>
            </v-col>

            <!-- Por persona -->
            <v-col cols="12" md="6">
              <h3 class="text-title-small mb-3">{{ $t('stats.byMember') }}</h3>
              <v-table v-if="asTables" density="compact">
                <thead><tr><th>{{ $t('card.members') }}</th><th class="text-end">{{ $t('stats.openCards') }}</th></tr></thead>
                <tbody><tr v-for="m in members" :key="m.id"><td>{{ m.name }}</td><td class="text-end num">{{ m.count }}</td></tr></tbody>
              </v-table>
              <div v-else class="meters">
                <div
                  v-for="m in members" :key="m.id" class="meter" tabindex="0" :aria-label="`${m.name}: ${m.count}`"
                  @pointerenter="barTip = { text: m.name, value: $t('stats.openN', { n: m.count }, m.count) }" @pointerleave="barTip = null"
                >
                  <div class="meter-name text-body-medium d-flex align-center ga-2">
                    <UserAvatar :user="replica.userById(m.id) ?? { id: m.id, name: m.name, avatar_url: null }" :size="22" />{{ m.name }}
                  </div>
                  <div class="meter-track"><div class="bar" :style="{ width: `${barPercent(m.count, memberMax)}%` }"></div></div>
                  <div class="meter-value num">{{ m.count }}</div>
                </div>
              </div>
            </v-col>

            <!-- Sumas de los campos de número (docs/personalizacion.md#suma-de-campos) -->
            <v-col v-for="s in sums" :key="s.sum.id" cols="12">
              <div class="d-flex align-baseline flex-wrap ga-2 mb-3">
                <h3 class="text-title-small">{{ $t('stats.sumOf', { name: s.sum.name }) }}</h3>
                <span class="text-title-medium num">{{ amount(s.sum, s.sum.total) }}</span>
                <span class="text-body-small text-medium-emphasis">{{ $t('stats.sumHint') }}</span>
              </div>
              <v-row>
                <v-col cols="12" md="6">
                  <h4 class="text-body-medium font-weight-medium mb-2">{{ $t('stats.byList') }}</h4>
                  <v-table v-if="asTables" density="compact">
                    <thead><tr><th>{{ $t('stats.list') }}</th><th class="text-end">{{ s.sum.name }}</th></tr></thead>
                    <tbody><tr v-for="l in s.byList" :key="l.id"><td>{{ l.name }}</td><td class="text-end num">{{ amount(s.sum, l.total) }}</td></tr></tbody>
                  </v-table>
                  <div v-else class="meters">
                    <div
                      v-for="l in s.byList" :key="l.id" class="meter" tabindex="0" :aria-label="`${l.name}: ${amount(s.sum, l.total)}`"
                      @pointerenter="barTip = { text: l.name, value: amount(s.sum, l.total) }" @pointerleave="barTip = null"
                    >
                      <div class="meter-name text-body-medium">{{ l.name }}</div>
                      <div class="meter-track"><div class="bar" :style="{ width: `${barPercent(l.total, s.listMax)}%` }"></div></div>
                      <div class="meter-value num wide">{{ amount(s.sum, l.total) }}</div>
                    </div>
                    <p v-if="!s.byList.length" class="text-body-small text-medium-emphasis">{{ $t('stats.empty') }}</p>
                  </div>
                </v-col>
                <v-col cols="12" md="6">
                  <h4 class="text-body-medium font-weight-medium mb-2">{{ $t('stats.byMember') }}</h4>
                  <v-table v-if="asTables" density="compact">
                    <thead><tr><th>{{ $t('card.members') }}</th><th class="text-end">{{ s.sum.name }}</th></tr></thead>
                    <tbody><tr v-for="m in s.byMember" :key="m.id"><td>{{ m.name }}</td><td class="text-end num">{{ amount(s.sum, m.total) }}</td></tr></tbody>
                  </v-table>
                  <div v-else class="meters">
                    <div
                      v-for="m in s.byMember" :key="m.id" class="meter" tabindex="0" :aria-label="`${m.name}: ${amount(s.sum, m.total)}`"
                      @pointerenter="barTip = { text: m.name, value: amount(s.sum, m.total) }" @pointerleave="barTip = null"
                    >
                      <div class="meter-name text-body-medium d-flex align-center ga-2">
                        <UserAvatar :user="replica.userById(m.id) ?? { id: m.id, name: m.name, avatar_url: null }" :size="22" />{{ m.name }}
                      </div>
                      <div class="meter-track"><div class="bar" :style="{ width: `${barPercent(m.total, s.memberMax)}%` }"></div></div>
                      <div class="meter-value num wide">{{ amount(s.sum, m.total) }}</div>
                    </div>
                    <p v-if="!s.byMember.length" class="text-body-small text-medium-emphasis">{{ $t('stats.sumNoMembers') }}</p>
                  </div>
                </v-col>
              </v-row>
            </v-col>

            <!-- Evolución semanal: dos series, leyenda y nombre al final de cada línea -->
            <v-col cols="12" md="6">
              <h3 class="text-title-small mb-1">{{ $t('stats.weekly') }}</h3>
              <p class="text-body-small text-medium-emphasis mb-2">{{ $t('stats.weeklyHint') }}</p>
              <v-table v-if="asTables" density="compact">
                <thead><tr><th>{{ $t('stats.week') }}</th><th class="text-end">{{ $t('stats.created') }}</th><th class="text-end">{{ $t('stats.completed') }}</th></tr></thead>
                <tbody><tr v-for="w in weekly" :key="w.week"><td>{{ weekLabel(w.week) }}</td><td class="text-end num">{{ w.created }}</td><td class="text-end num">{{ w.completed }}</td></tr></tbody>
              </v-table>
              <template v-else>
                <div class="legend d-flex ga-4 mb-1 text-body-small">
                  <span v-for="s in series" :key="s.key" class="d-flex align-center ga-1"><span class="line-key" :class="`s${s.slot}`"></span>{{ $t(`stats.${s.key}`) }}</span>
                </div>
                <div class="chart">
                  <svg
                    ref="svg" :viewBox="`0 0 ${W} ${H}`" class="weekly w-100" role="img" tabindex="0" :aria-label="$t('stats.weeklyAria')"
                    @pointermove="onPointer" @pointerleave="hover = null" @keydown="onKey" @blur="hover = null"
                  >
                    <g :transform="`translate(${PAD.left},${PAD.top})`">
                      <g v-for="tick in weeklyTicks" :key="tick">
                        <line :x1="0" :x2="plotW" :y1="plotH - (tick / weeklyMax) * plotH" :y2="plotH - (tick / weeklyMax) * plotH" :class="tick === 0 ? 'axis' : 'grid'" />
                        <text :x="-8" :y="plotH - (tick / weeklyMax) * plotH" class="tick" text-anchor="end" dominant-baseline="middle">{{ tick }}</text>
                      </g>
                      <text v-for="l in xLabels" :key="l.i" :x="series[0]?.points[l.i]?.x ?? 0" :y="plotH + 18" class="tick" text-anchor="middle">{{ l.text }}</text>
                      <line v-if="hover !== null" :x1="hoverX" :x2="hoverX" :y1="0" :y2="plotH" class="crosshair" />
                      <path v-for="s in series" :key="s.key" :d="s.path" class="line" :class="`s${s.slot}`" />
                      <template v-for="s in series" :key="`dots-${s.key}`">
                        <circle v-if="s.last" :cx="s.last.x" :cy="s.last.y" r="4" class="dot" :class="`s${s.slot}`" />
                        <circle v-if="hover !== null && s.points[hover]" :cx="s.points[hover]!.x" :cy="s.points[hover]!.y" r="4" class="dot" :class="`s${s.slot}`" />
                      </template>
                      <text v-for="l in endLabels" :key="`end-${l.s.key}`" :x="plotW + 10" :y="l.y" class="end-label" dominant-baseline="middle">
                        {{ l.s.values[l.s.values.length - 1] }} {{ $t(`stats.${l.s.key}Short`) }}
                      </text>
                    </g>
                  </svg>
                  <div v-if="hover !== null && weekly[hover]" class="tooltip text-body-small" :style="tooltipStyle" role="status">
                    <div class="text-medium-emphasis mb-1">{{ $t('stats.weekOf', { date: weekLabel(weekly[hover]!.week) }) }}</div>
                    <div v-for="s in series" :key="s.key" class="d-flex align-center ga-2">
                      <span class="line-key" :class="`s${s.slot}`"></span><strong class="num">{{ s.values[hover] }}</strong><span class="text-medium-emphasis">{{ $t(`stats.${s.key}`) }}</span>
                    </div>
                  </div>
                </div>
              </template>
            </v-col>
          </v-row>
          <div v-if="barTip && !asTables" class="bar-tip text-body-small" role="status"><strong>{{ barTip.text }}</strong> · {{ barTip.value }}</div>
          <p class="text-body-small text-medium-emphasis mt-2">{{ $t('stats.note', { date: d(new Date(stats.generated_at), 'long') }) }}</p>
        </div>
      </v-card-text>
      <v-card-actions><v-spacer /><v-btn @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
/* Colores de los datos (paleta de referencia, validada en claro y oscuro sobre las superficies de la app) */
.stats {
  --series-1: #257de0; --series-2: #f47230;
  --grid: #e7e7e7; --axis: #c2c2c2; --ink-2: #666666; --surface: rgb(var(--v-theme-surface));
}
.stats.v-theme--dark, :global(.v-theme--dark) .stats { --series-1: #338ced; --series-2: #e76624; --grid: #303030; --axis: #474747; --ink-2: #9c9c9c; }
.refreshing { opacity: .55; transition: opacity .2s; }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 12px; }
.tile { border: 1px solid rgba(var(--v-theme-on-surface), .12); border-radius: 12px; padding: 10px 12px; }
.tile-value { font-size: 1.75rem; font-weight: 600; line-height: 1.2; margin-top: 2px; }
.num { font-variant-numeric: tabular-nums; }
.meters { display: flex; flex-direction: column; gap: 10px; }
.meter { display: grid; grid-template-columns: minmax(96px, 38%) 1fr 36px; align-items: center; gap: 10px; border-radius: 6px; padding: 2px 4px; }
.meter:hover, .meter:focus-visible { background: rgba(var(--v-theme-on-surface), .05); outline: none; }
/* Los nombres largos (y «0 días de media» en otros idiomas) se parten en vez de cortarse: en el
   móvil no hay ratón para ver el aviso con el nombre entero */
.meter-name { overflow-wrap: anywhere; line-height: 1.3; min-width: 0; }
.meter-track { height: 12px; display: flex; }
/* Barra fina que crece desde la base: extremo de datos redondeado, base recta */
.bar { height: 12px; background: var(--series-1); border-radius: 0 4px 4px 0; }
.meter:hover .bar, .meter:focus-visible .bar { filter: brightness(1.12); }
.meter-value { text-align: end; }
/* Las sumas llevan unidad y decimales: más sitio para la cifra */
.meter:has(.meter-value.wide) { grid-template-columns: minmax(96px, 34%) 1fr minmax(56px, auto); }
.meter-value.wide { white-space: nowrap; }
.swatch { width: 12px; height: 12px; border-radius: 3px; flex: none; }
.chart { position: relative; }
svg { display: block; overflow: visible; outline: none; }
svg:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 4px; border-radius: 4px; }
.grid { stroke: var(--grid); stroke-width: 1; }
.axis { stroke: var(--axis); stroke-width: 1; }
.tick { fill: var(--ink-2); font-size: 11px; font-variant-numeric: tabular-nums; }
.crosshair { stroke: var(--ink-2); stroke-width: 1; }
.line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.line.s1, .dot.s1 { stroke: var(--series-1); }
.line.s2, .dot.s2 { stroke: var(--series-2); }
.dot.s1 { fill: var(--series-1); }
.dot.s2 { fill: var(--series-2); }
/* Anillo del color de la superficie alrededor de los puntos */
.dot { stroke: var(--surface) !important; stroke-width: 2; paint-order: stroke; }
.end-label { fill: rgb(var(--v-theme-on-surface)); font-size: 12px; }
.line-key { width: 14px; height: 2px; border-radius: 1px; display: inline-block; }
.line-key.s1 { background: var(--series-1); }
.line-key.s2 { background: var(--series-2); }
.tooltip {
  position: absolute; top: 8px; pointer-events: none; background: rgb(var(--v-theme-surface)); color: rgb(var(--v-theme-on-surface));
  border: 1px solid rgba(var(--v-theme-on-surface), .12); border-radius: 8px; padding: 8px 10px; box-shadow: 0 4px 12px rgba(0, 0, 0, .16); min-width: 140px;
}
.bar-tip {
  position: sticky; bottom: 0; margin-top: 8px; display: inline-block; background: rgb(var(--v-theme-surface)); border: 1px solid rgba(var(--v-theme-on-surface), .12);
  border-radius: 8px; padding: 6px 10px; box-shadow: 0 4px 12px rgba(0, 0, 0, .12);
}
</style>
