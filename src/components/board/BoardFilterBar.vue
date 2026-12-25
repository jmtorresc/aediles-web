<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiAccountOutline, mdiAlertCircleOutline, mdiCheck, mdiClose, mdiFilterVariant } from '@mdi/js'
import type { Label } from '@/api/types'
import { boardFilters, filterBarOpen, setBoardFilter } from '@/composables/useBoardPrefs'
import { isQuickActive, toggleQuick, type QuickFilter } from '@/lib/boardFilter'
import { LABEL_COLORS } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'

/**
 * Barra del filtro del tablero (docs/personalizacion.md#filtrar-el-tablero): el texto con la
 * sintaxis de la búsqueda y chips que ponen o quitan sus filtros. Se recuerda por tablero en este
 * navegador; «Quitar el filtro» lo borra y cierra la barra.
 */
const props = defineProps<{ boardId: string; shown: number; total: number; light: boolean }>()
const replica = useReplicaStore()
const { t, locale } = useI18n()
const field = ref<{ focus: () => void } | null>(null)

const query = computed({
  get: () => boardFilters[props.boardId] ?? '',
  set: (value: string | null) => setBoardFilter(props.boardId, value ?? ''),
})
const active = computed(() => query.value.trim() !== '')
const labels = computed(() => replica.labelsOf(props.boardId))
const labelText = (label: Label) => label.name?.trim() || t(`colors.${label.color}`)

const quick = computed(() => [
  { key: 'mine', filter: { kind: 'mine' } as QuickFilter, text: t('boardFilter.mine'), icon: mdiAccountOutline },
  { key: 'overdue', filter: { kind: 'overdue' } as QuickFilter, text: t('boardFilter.overdue'), icon: mdiAlertCircleOutline },
])

function toggle(filter: QuickFilter): void {
  query.value = toggleQuick(query.value, filter, locale.value)
}

function close(): void {
  setBoardFilter(props.boardId, '')
  filterBarOpen[props.boardId] = false
}

onMounted(async () => {
  // Al abrirla a mano, el foco va al campo; si se abre sola por un filtro guardado, no
  if (!active.value) {
    await nextTick()
    field.value?.focus()
  }
})
</script>

<template>
  <div class="filter-bar d-flex align-center flex-wrap ga-2 px-4 py-2" :class="{ light }" role="search" :aria-label="$t('boardFilter.title')">
    <v-text-field
      ref="field" v-model="query" density="compact" variant="solo" flat hide-details clearable :prepend-inner-icon="mdiFilterVariant"
      :placeholder="$t('table.filterHint')" :aria-label="$t('boardFilter.title')" maxlength="300" class="filter-field"
      @keydown.esc="close"
    />
    <div class="chips d-flex flex-wrap ga-1" role="group" :aria-label="$t('boardFilter.quick')">
      <v-chip
        v-for="q in quick" :key="q.key" size="small" :prepend-icon="isQuickActive(query, q.filter) ? mdiCheck : q.icon"
        :variant="isQuickActive(query, q.filter) ? 'flat' : 'tonal'" :color="isQuickActive(query, q.filter) ? 'primary' : (light ? 'grey-darken-4' : 'white')"
        role="button" :aria-pressed="isQuickActive(query, q.filter)" @click="toggle(q.filter)"
      >
        {{ q.text }}
      </v-chip>
      <v-chip
        v-for="label in labels" :key="label.id" size="small"
        :variant="isQuickActive(query, { kind: 'label', label }) ? 'flat' : 'tonal'"
        :color="isQuickActive(query, { kind: 'label', label }) ? 'primary' : (light ? 'grey-darken-4' : 'white')"
        role="button" :aria-pressed="isQuickActive(query, { kind: 'label', label })" @click="toggle({ kind: 'label', label })"
      >
        <v-icon v-if="isQuickActive(query, { kind: 'label', label })" :icon="mdiCheck" size="16" class="mr-1" />
        <span v-else class="swatch mr-1" :style="{ background: LABEL_COLORS[label.color].light }" aria-hidden="true"></span>{{ labelText(label) }}
      </v-chip>
    </div>
    <v-spacer />
    <span v-if="active" class="text-body-small summary" role="status">{{ $t('boardFilter.shown', { shown, total }, total) }}</span>
    <v-btn size="small" variant="tonal" :color="light ? 'grey-darken-4' : 'white'" :prepend-icon="mdiClose" class="text-none" @click="close">
      {{ active ? $t('boardFilter.clear') : $t('common.close') }}
    </v-btn>
  </div>
</template>

<style scoped>
.filter-bar { background: rgba(0, 0, 0, .14); color: #fff; }
.filter-bar.light { background: rgba(255, 255, 255, .35); color: rgba(0, 0, 0, .87); }
.filter-field { flex: 0 1 360px; min-width: 220px; }
.chips { flex: 1 1 auto; min-width: 0; }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }
.summary { white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
