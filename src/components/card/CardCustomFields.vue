<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Card, CustomField } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { formatNumber, MAX_TEXT, parseNumber, valueOf } from '@/lib/customFields'
import { fromLocalInputs, toLocalInputs } from '@/lib/dates'
import { LABEL_COLORS } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'

/** Valores de los campos personalizados del tablero en el diálogo de la tarjeta. */
const props = defineProps<{ card: Card; editable: boolean }>()
const replica = useReplicaStore()
const actions = useActions()
const { locale, t } = useI18n()
const errors = ref<Record<string, string>>({})

const fields = computed(() => (props.card.board_id ? replica.fieldsOf(props.card.board_id) : []))

function text(field: CustomField): string {
  const value = valueOf(props.card, field.id)
  if (value === null) return ''
  if (field.type === 'number' && typeof value === 'number') return formatNumber(value, locale.value)
  if (field.type === 'date') {
    const { date, time } = toLocalInputs(String(value))
    return `${date}T${time}`
  }
  return String(value)
}

function save(field: CustomField, input: string | number | boolean | null): void {
  delete errors.value[field.id]
  let value: string | number | boolean | null = null
  if (field.type === 'number' && typeof input === 'string' && input.trim()) {
    value = parseNumber(input, locale.value)
    if (value === null) {
      errors.value[field.id] = t('fields.invalidNumber')
      return
    }
  } else if (field.type === 'date' && typeof input === 'string') {
    const [date = '', time = ''] = input.split('T')
    value = fromLocalInputs(date, time)
  } else if (field.type === 'checkbox') {
    value = input === true ? true : null
  } else if (typeof input === 'string') {
    value = input.trim() || null
  }
  if (value !== valueOf(props.card, field.id)) actions.setFieldValue(props.card, field, value)
}
</script>

<template>
  <section v-if="fields.length" class="mb-6" :aria-label="$t('fields.title')">
    <div class="text-title-small font-weight-bold mb-2">{{ $t('fields.title') }}</div>
    <div class="fields">
      <div v-for="field in fields" :key="field.id" class="field">
        <v-checkbox
          v-if="field.type === 'checkbox'" :model-value="valueOf(card, field.id) === true" :label="field.name" :disabled="!editable"
          density="compact" hide-details color="primary" @update:model-value="save(field, !!$event)"
        />
        <v-select
          v-else-if="field.type === 'list'" :model-value="valueOf(card, field.id)" :label="field.name" :items="field.options"
          item-value="id" item-title="name" :disabled="!editable" density="compact" variant="outlined" clearable hide-details
          @update:model-value="save(field, $event ?? null)"
        >
          <template #item="{ props: item, item: option }">
            <v-list-item v-bind="item">
              <template v-if="option.color" #prepend><span class="dot" :style="{ background: LABEL_COLORS[option.color].light }"></span></template>
            </v-list-item>
          </template>
        </v-select>
        <v-text-field
          v-else-if="field.type === 'date'" :model-value="text(field)" :label="field.name" type="datetime-local" :disabled="!editable"
          density="compact" variant="outlined" hide-details @change="(e: Event) => save(field, (e.target as HTMLInputElement).value)"
        />
        <v-text-field
          v-else :model-value="text(field)" :label="field.name" :inputmode="field.type === 'number' ? 'decimal' : undefined"
          :maxlength="field.type === 'text' ? MAX_TEXT : 40" :disabled="!editable" density="compact" variant="outlined"
          :error-messages="errors[field.id]" :hide-details="!errors[field.id]"
          @change="(e: Event) => save(field, (e.target as HTMLInputElement).value)" @keydown.enter="(e: KeyboardEvent) => (e.target as HTMLInputElement).blur()"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.fields { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.dot { width: 12px; height: 12px; border-radius: 50%; margin-right: 12px; display: inline-block; }
</style>
