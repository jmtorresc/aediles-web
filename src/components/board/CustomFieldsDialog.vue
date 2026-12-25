<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiArrowDown, mdiArrowLeft, mdiArrowUp, mdiClose, mdiDeleteOutline, mdiPlus } from '@mdi/js'
import type { Board, CustomField, CustomFieldOption, CustomFieldType, LabelColor } from '@/api/types'
import { positionBetween, useActions } from '@/composables/useActions'
import { FIELD_ICONS, FIELD_TYPES } from '@/lib/customFields'
import { LABEL_COLOR_NAMES, LABEL_COLORS } from '@/lib/palette'
import { uuid7 } from '@/lib/uuid'
import { useReplicaStore } from '@/stores/replica'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'

/** Campos personalizados del tablero: lista, alta, edición, orden y borrado (docs/personalizacion.md). */
const props = defineProps<{ modelValue: boolean; board: Board; editable: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const actions = useActions()
const { t } = useI18n()

const fields = computed(() => replica.fieldsOf(props.board.id))
/** null: la lista; 'new': un campo nuevo; si no, el id del campo que se edita. */
const editing = ref<string | null>(null)
const name = ref('')
const type = ref<CustomFieldType>('text')
const showOnFront = ref(false)
// Solo los de número: sumarlos en la cabecera de cada lista y en las estadísticas
const sumInLists = ref(false)
const unit = ref('')
const options = ref<CustomFieldOption[]>([])
const deleting = ref(false)
const current = computed(() => (editing.value && editing.value !== 'new' ? replica.customFields[editing.value] : null))
const valid = computed(() => name.value.trim() !== '' && (type.value !== 'list' || (options.value.length > 0 && options.value.every((o) => o.name.trim()))))

watch(() => props.modelValue, (open) => open && (editing.value = null))
// Si otro cliente lo borra mientras se edita, se vuelve a la lista
watch(current, (field) => editing.value && editing.value !== 'new' && !field && (editing.value = null))

function edit(field: CustomField | null): void {
  editing.value = field?.id ?? 'new'
  name.value = field?.name ?? ''
  type.value = field?.type ?? 'text'
  showOnFront.value = field?.show_on_front ?? false
  sumInLists.value = field?.sum_in_lists ?? false
  unit.value = field?.unit ?? ''
  options.value = field ? field.options.map((o) => ({ ...o })) : []
  if (!field) addOption()
}

function addOption(): void {
  options.value.push({ id: uuid7(), name: '', color: null })
}

function save(): void {
  if (!valid.value) return
  const opts = type.value === 'list' ? options.value.map((o) => ({ ...o, name: o.name.trim() })) : undefined
  const sums = type.value === 'number' ? { sum_in_lists: sumInLists.value, unit: unit.value.trim() || null } : {}
  if (current.value) actions.updateField(current.value, { name: name.value.trim(), show_on_front: showOnFront.value, ...(opts ? { options: opts } : {}), ...sums })
  else actions.createField(props.board.id, { name: name.value.trim(), type: type.value, show_on_front: showOnFront.value, options: opts, ...sums })
  editing.value = null
}

function moveField(index: number, delta: -1 | 1): void {
  const list = fields.value
  const field = list[index]
  if (!field) return
  const rest = list.filter((f) => f.id !== field.id)
  const target = index + delta
  actions.updateField(field, { position: positionBetween(rest[target - 1], rest[target]) })
}

function destroy(): void {
  if (current.value) actions.deleteField(current.value)
  editing.value = null
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="520" scrollable :aria-label="$t('fields.manage')" @update:model-value="emit('update:modelValue', $event)">
    <v-card v-if="editing === null">
      <v-card-item :title="$t('fields.manage')" :subtitle="$t('fields.hint')">
        <template #append><v-btn icon variant="text" :aria-label="$t('common.close')" @click="emit('update:modelValue', false)"><v-icon :icon="mdiClose" /></v-btn></template>
      </v-card-item>
      <v-card-text class="pt-0">
        <p v-if="!fields.length" class="text-body-medium text-medium-emphasis py-6 text-center">{{ $t('fields.empty') }}</p>
        <v-list v-else density="comfortable" class="pa-0">
          <v-list-item
            v-for="(field, i) in fields" :key="field.id" :title="field.name"
            :subtitle="field.sum_in_lists && field.type === 'number' ? `${$t(`fields.types.${field.type}`)} · ${$t('fields.summed')}` : $t(`fields.types.${field.type}`)"
            :prepend-icon="FIELD_ICONS[field.type]" rounded="lg" @click="editable && edit(field)"
          >
            <template v-if="editable" #append>
              <v-btn icon variant="text" size="small" :disabled="i === 0" :aria-label="$t('fields.moveUp', { name: field.name })" @click.stop="moveField(i, -1)"><v-icon :icon="mdiArrowUp" /></v-btn>
              <v-btn icon variant="text" size="small" :disabled="i === fields.length - 1" :aria-label="$t('fields.moveDown', { name: field.name })" @click.stop="moveField(i, 1)"><v-icon :icon="mdiArrowDown" /></v-btn>
            </template>
          </v-list-item>
        </v-list>
      </v-card-text>
      <v-card-actions v-if="editable">
        <v-btn :prepend-icon="mdiPlus" variant="tonal" class="text-none" :disabled="fields.length >= 50" @click="edit(null)">{{ $t('fields.add') }}</v-btn>
      </v-card-actions>
    </v-card>

    <v-card v-else>
      <v-card-item :title="current ? $t('fields.edit') : $t('fields.new')">
        <template #prepend><v-btn icon variant="text" :aria-label="$t('common.back')" @click="editing = null"><v-icon :icon="mdiArrowLeft" /></v-btn></template>
      </v-card-item>
      <v-card-text>
        <v-text-field v-model="name" :label="$t('fields.name')" maxlength="120" autofocus @keydown.enter="save" />
        <v-select
          v-model="type" :label="$t('fields.type')" :items="FIELD_TYPES.map((v) => ({ value: v, title: $t(`fields.types.${v}`), prependIcon: FIELD_ICONS[v] }))"
          item-props :disabled="!!current" :hint="current ? $t('fields.typeFixed') : undefined" :persistent-hint="!!current"
        />
        <template v-if="type === 'list'">
          <p class="text-body-medium mb-2 mt-2">{{ $t('fields.options') }}</p>
          <div v-for="(option, i) in options" :key="option.id" class="d-flex align-center ga-2 mb-2">
            <v-menu>
              <template #activator="{ props: menu }">
                <button
                  v-bind="menu" type="button" class="swatch" :aria-label="$t('fields.optionColor', { name: option.name || i + 1 })"
                  :style="{ background: option.color ? LABEL_COLORS[option.color].light : 'transparent' }"
                ></button>
              </template>
              <v-card class="pa-2">
                <div class="colors">
                  <button type="button" class="swatch none" :aria-label="$t('fields.noColor')" @click="option.color = null"></button>
                  <button
                    v-for="c in LABEL_COLOR_NAMES" :key="c" type="button" class="swatch" :aria-label="$t(`colors.${c}`)"
                    :style="{ background: LABEL_COLORS[c].light }" @click="option.color = c as LabelColor"
                  ></button>
                </div>
              </v-card>
            </v-menu>
            <v-text-field v-model="option.name" :label="$t('fields.option', { n: i + 1 })" density="compact" maxlength="120" hide-details />
            <v-btn icon variant="text" size="small" :disabled="options.length === 1" :aria-label="$t('fields.removeOption')" @click="options.splice(i, 1)"><v-icon :icon="mdiClose" /></v-btn>
          </div>
          <v-btn size="small" variant="text" :prepend-icon="mdiPlus" class="text-none mb-2" :disabled="options.length >= 50" @click="addOption">{{ $t('fields.addOption') }}</v-btn>
          <p v-if="current" class="text-body-small text-medium-emphasis">{{ $t('fields.removeOptionHint') }}</p>
        </template>
        <v-switch v-model="showOnFront" color="primary" :label="$t('fields.showOnFront')" hide-details density="compact" />
        <template v-if="type === 'number'">
          <v-switch v-model="sumInLists" color="primary" :label="$t('fields.sumInLists')" hide-details density="compact" />
          <p class="text-body-small text-medium-emphasis mb-3">{{ $t('fields.sumInListsHint') }}</p>
          <v-text-field v-model="unit" :label="$t('fields.unit')" :placeholder="$t('fields.unitPlaceholder')" maxlength="16" density="compact" class="unit" @keydown.enter="save" />
        </template>
      </v-card-text>
      <v-card-actions>
        <v-btn v-if="current" color="error" :prepend-icon="mdiDeleteOutline" @click="deleting = true">{{ $t('common.delete') }}</v-btn>
        <v-spacer />
        <v-btn @click="editing = null">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!valid" @click="save">{{ current ? $t('common.save') : $t('common.create') }}</v-btn>
      </v-card-actions>
    </v-card>

    <ConfirmDialog v-model="deleting" :title="$t('fields.deleteConfirm')" :text="t('fields.deleteHint', { name: current?.name ?? '' })" :confirm-label="$t('common.delete')" @confirm="destroy" />
  </v-dialog>
</template>

<style scoped>
.swatch { width: 28px; height: 28px; border-radius: 8px; border: 1px solid rgba(var(--v-theme-on-surface), .25); cursor: pointer; flex: none; }
.swatch.none { background: repeating-linear-gradient(45deg, transparent 0 4px, rgba(var(--v-theme-on-surface), .2) 4px 5px); }
.unit { max-width: 220px; }
.colors { display: grid; grid-template-columns: repeat(6, 28px); gap: 6px; }
</style>
