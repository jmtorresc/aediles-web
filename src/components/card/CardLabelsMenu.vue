<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiPencilOutline, mdiTagOutline } from '@mdi/js'
import type { Card, Label, LabelColor } from '@/api/types'
import { LABEL_COLOR_NAMES, LABEL_COLORS } from '@/lib/palette'
import { useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import LabelChip from '@/components/common/LabelChip.vue'

const props = defineProps<{ card: Card; editable: boolean }>()
const { t } = useI18n()
const replica = useReplicaStore()
const actions = useActions()
const search = ref('')
const open = ref(false)
/** Para el atajo «l» (docs/personalizacion.md#atajos-de-teclado). */
defineExpose({ show: () => { if (props.editable && props.card.board_id) open.value = true } })
const editing = ref<Label | 'new' | null>(null)
const name = ref('')
const color = ref<LabelColor>('blue')
const labelName = (l: Pick<Label, 'name' | 'color'>): string => l.name ?? t(`colors.${l.color}`)
const labels = computed(() => {
  const q = search.value.toLowerCase()
  return replica.labelsOf(props.card.board_id ?? '').filter((l) => !q || labelName(l).toLowerCase().includes(q))
})

function edit(label: Label | 'new'): void {
  editing.value = label
  name.value = label === 'new' ? search.value : label.name ?? ''
  color.value = label === 'new' ? 'blue' : label.color
}

function save(): void {
  if (editing.value === 'new') {
    const id = actions.createLabel(props.card.board_id!, color.value, name.value || null)
    actions.toggleLabel(props.card, id, true)
  } else if (editing.value) {
    actions.updateLabel(editing.value, { name: name.value || null, color: color.value })
  }
  editing.value = null
}
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom start">
    <template #activator="{ props: menu }">
      <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="mdiTagOutline" :disabled="!editable || !card.board_id" class="text-none">{{ $t('card.labels') }}</v-btn>
    </template>
    <v-card width="300" :title="$t('card.labels')">
      <v-card-text v-if="!editing">
        <v-text-field v-model="search" :placeholder="$t('card.searchLabels')" density="compact" hide-details autofocus class="mb-2" />
        <div v-for="label in labels" :key="label.id" class="d-flex align-center ga-1 mb-1">
          <v-checkbox-btn
            :model-value="card.label_ids.includes(label.id)" density="compact" class="flex-grow-0" :aria-label="$t('card.toggleLabel', { name: labelName(label) })"
            @update:model-value="(v) => actions.toggleLabel(card, label.id, !!v)"
          />
          <LabelChip :label="label" class="flex-grow-1 label-row" />
          <v-btn icon size="x-small" variant="text" :aria-label="$t('card.editLabel', { name: labelName(label) })" @click="edit(label)"><v-icon :icon="mdiPencilOutline" /></v-btn>
        </div>
        <v-btn block variant="tonal" class="mt-2 text-none" @click="edit('new')">{{ $t('card.createLabel') }}</v-btn>
      </v-card-text>
      <v-card-text v-else>
        <LabelChip :label="{ name: name || null, color }" class="mb-3 label-row" />
        <v-text-field v-model="name" :label="$t('card.labelName')" density="compact" maxlength="120" autofocus @keydown.enter="save" />
        <div class="colors mb-3">
          <button
            v-for="c in LABEL_COLOR_NAMES" :key="c" type="button" class="color" :class="{ selected: c === color }" :aria-label="$t('card.labelColor', { color: $t(`colors.${c}`) })" :aria-pressed="c === color"
            :style="{ background: LABEL_COLORS[c].light }" @click="color = c"
          ></button>
        </div>
        <div class="d-flex ga-2">
          <v-btn color="primary" variant="flat" size="small" @click="save">{{ $t('common.save') }}</v-btn>
          <v-btn size="small" variant="text" @click="editing = null">{{ $t('common.cancel') }}</v-btn>
          <v-spacer />
          <v-btn v-if="editing !== 'new'" size="small" variant="text" color="error" @click="actions.deleteLabel(editing as Label); editing = null">{{ $t('common.delete') }}</v-btn>
        </div>
      </v-card-text>
    </v-card>
  </v-menu>
</template>

<style scoped>
.label-row { min-height: 30px; width: 100%; }
.colors { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
.color { height: 28px; border-radius: 6px; border: 0; cursor: pointer; }
.color.selected { outline: 3px solid rgb(var(--v-theme-on-surface)); outline-offset: 1px; }
</style>
