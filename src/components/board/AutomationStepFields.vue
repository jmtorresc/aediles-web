<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AutomationStep, Board, CustomField } from '@/api/types'
import { COMMENT_VARIABLES, joinMinutes, paramsOf, splitMinutes, type StepKind, type TimeUnit } from '@/lib/automations'
import { useReplicaStore } from '@/stores/replica'
import LabelChip from '@/components/common/LabelChip.vue'

/**
 * Parámetros de un paso de una regla (disparador, condición o acción): un control por
 * parámetro según su tipo, con las listas, etiquetas, personas y campos del tablero.
 */
const props = defineProps<{ kind: StepKind; board: Board; errors: Record<string, string>; path: string }>()
const step = defineModel<AutomationStep>('step', { required: true })
const replica = useReplicaStore()
const { t, locale } = useI18n()

const params = computed(() => paramsOf(props.kind, step.value))
const lists = computed(() => replica.listsOf(props.board.id).map((l) => ({ value: l.id, title: l.name })))
const labels = computed(() => replica.labelsOf(props.board.id))
const people = computed(() => replica.membersOf(props.board.id).map((m) => ({ value: m.user.id, title: m.user.name, subtitle: `@${m.user.username}` })))
const fields = computed(() => replica.fieldsOf(props.board.id))
const field = computed<CustomField | undefined>(() => fields.value.find((f) => f.id === step.value.field_id))
const weekdays = computed(() => Array.from({ length: 7 }, (_, i) => ({
  value: i + 1,
  // 2024-01-01 fue lunes
  title: new Intl.DateTimeFormat(locale.value, { weekday: 'long' }).format(new Date(2024, 0, 1 + i)),
})))
const lead = computed(() => splitMinutes(Number(step.value.minutes ?? 0)))

function set(key: string, value: unknown): void {
  step.value[key] = value
}
function optional(items: { value: string; title: string }[], key: 'list' | 'label' | 'user', isOptional?: boolean) {
  return isOptional ? [{ value: null, title: t(`automations.any.${key}`) }, ...items] : items
}
function error(key: string): string | undefined {
  return props.errors[`${props.path}.${key}`]
}
function setField(id: string): void {
  set('field_id', id)
  const type = fields.value.find((f) => f.id === id)?.type
  set('value', type === 'checkbox' ? true : null)
}
</script>

<template>
  <div class="step-fields">
    <template v-for="p in params" :key="p.key">
      <v-select
        v-if="p.kind === 'list'" :model-value="step[p.key] ?? null" :items="optional(lists, 'list', p.optional)"
        :label="$t('automations.params.list')" :error-messages="error(p.key)" density="compact" hide-details="auto"
        @update:model-value="set(p.key, $event)"
      />
      <v-select
        v-else-if="p.kind === 'label'" :model-value="step[p.key] ?? null"
        :items="optional(labels.map((l) => ({ value: l.id, title: l.name ?? $t(`colors.${l.color}`) })), 'label', p.optional)"
        :label="$t('automations.params.label')" :error-messages="error(p.key)" density="compact" hide-details="auto"
        @update:model-value="set(p.key, $event)"
      >
        <template #item="{ item, props: row }">
          <v-list-item v-bind="row">
            <template v-if="item.value" #prepend><LabelChip :label="labels.find((l) => l.id === item.value)!" compact class="mr-3" aria-hidden="true" /></template>
          </v-list-item>
        </template>
      </v-select>
      <v-select
        v-else-if="p.kind === 'user'" :model-value="step[p.key] ?? null" :items="optional(people, 'user', p.optional)" item-props
        :label="$t('automations.params.user')" :error-messages="error(p.key)" density="compact" hide-details="auto"
        @update:model-value="set(p.key, $event)"
      />
      <v-select
        v-else-if="p.kind === 'field'" :model-value="step[p.key] ?? null" :items="fields.map((f) => ({ value: f.id, title: f.name }))"
        :label="$t('automations.params.field')" :error-messages="error(p.key)" density="compact" hide-details="auto"
        :no-data-text="$t('fields.empty')" @update:model-value="setField(String($event))"
      />
      <template v-else-if="p.kind === 'fieldValue' && field">
        <v-select
          v-if="field.type === 'list'" :model-value="step.value ?? null" :items="field.options.map((o) => ({ value: o.id, title: o.name }))"
          :label="$t('automations.params.value')" :error-messages="error('value')" density="compact" hide-details="auto"
          @update:model-value="set('value', $event)"
        />
        <v-switch
          v-else-if="field.type === 'checkbox'" :model-value="step.value === true" color="primary" density="compact" hide-details
          :label="step.value === true ? $t('automations.checked') : $t('automations.unchecked')" @update:model-value="set('value', $event === true)"
        />
        <v-text-field
          v-else-if="field.type === 'number'" :model-value="step.value ?? ''" type="number" :label="$t('automations.params.value')"
          :error-messages="error('value')" density="compact" hide-details="auto"
          @update:model-value="set('value', $event === '' ? null : Number($event))"
        />
        <v-text-field
          v-else-if="field.type === 'date'" :model-value="typeof step.value === 'string' ? step.value.slice(0, 10) : ''" type="date"
          :label="$t('automations.params.value')" :error-messages="error('value')" density="compact" hide-details="auto"
          @update:model-value="set('value', $event || null)"
        />
        <v-text-field
          v-else :model-value="step.value ?? ''" :label="$t('automations.params.value')" maxlength="1000"
          :error-messages="error('value')" density="compact" hide-details="auto" @update:model-value="set('value', $event || null)"
        />
      </template>
      <div v-else-if="p.kind === 'minutes'" class="d-flex ga-2">
        <v-text-field
          :model-value="lead.amount" type="number" min="1" :label="$t('automations.params.amount')" :error-messages="error(p.key)"
          density="compact" hide-details="auto" @update:model-value="set(p.key, joinMinutes(Number($event), lead.unit))"
        />
        <v-select
          :model-value="lead.unit" :items="(['minutes', 'hours', 'days'] as TimeUnit[]).map((u) => ({ value: u, title: $t(`automations.units.${u}`) }))"
          :label="$t('automations.params.unit')" density="compact" hide-details @update:model-value="set(p.key, joinMinutes(lead.amount, $event))"
        />
      </div>
      <v-select
        v-else-if="p.kind === 'scope'" :model-value="step[p.key] ?? 'card'"
        :items="['card', 'board'].map((v) => ({ value: v, title: $t(`automations.scopes.${v}`) }))"
        :label="$t('automations.params.scope')" density="compact" hide-details @update:model-value="set(p.key, $event)"
      />
      <v-select
        v-else-if="p.kind === 'every'" :model-value="step[p.key]" :items="['day', 'week', 'month'].map((v) => ({ value: v, title: $t(`automations.every.${v}`) }))"
        :label="$t('automations.params.every')" density="compact" hide-details @update:model-value="set(p.key, $event)"
      />
      <v-select
        v-else-if="p.kind === 'weekday'" :model-value="step[p.key] ?? 1" :items="weekdays" :label="$t('automations.params.weekday')"
        :error-messages="error(p.key)" density="compact" hide-details="auto" @update:model-value="set(p.key, $event)"
      />
      <v-text-field
        v-else-if="p.kind === 'monthDay'" :model-value="step[p.key] ?? 1" type="number" min="1" max="31" :label="$t('automations.params.monthDay')"
        :error-messages="error(p.key)" density="compact" hide-details="auto" @update:model-value="set(p.key, Number($event))"
      />
      <v-text-field
        v-else-if="p.kind === 'time'" :model-value="step[p.key] ?? ''" type="time" :label="$t('automations.params.time')"
        :error-messages="error(p.key)" density="compact" hide-details="auto" @update:model-value="set(p.key, $event)"
      />
      <v-select
        v-else-if="p.kind === 'position'" :model-value="step[p.key]" :items="['top', 'bottom'].map((v) => ({ value: v, title: $t(`automations.positions.${v}`) }))"
        :label="$t('automations.params.position')" density="compact" hide-details @update:model-value="set(p.key, $event)"
      />
      <v-text-field
        v-else-if="p.kind === 'days'" :model-value="step[p.key] ?? 0" type="number" min="0" max="365" :label="$t('automations.params.days')"
        :hint="$t('automations.daysHint')" persistent-hint :error-messages="error(p.key)" density="compact"
        @update:model-value="set(p.key, Number($event))"
      />
      <v-text-field
        v-else-if="p.kind === 'title'" :model-value="step[p.key] ?? ''" :label="$t('automations.params.title')" maxlength="255"
        :error-messages="error(p.key)" density="compact" hide-details="auto" class="wide" @update:model-value="set(p.key, $event)"
      />
      <v-textarea
        v-else-if="p.kind === 'items'" :model-value="((step[p.key] as string[]) ?? []).join('\n')" :label="$t('automations.params.items')"
        rows="2" auto-grow density="compact" hide-details="auto" class="wide" :error-messages="error(p.key)"
        @update:model-value="set(p.key, $event.split('\n'))"
      />
      <v-textarea
        v-else-if="p.kind === 'text'" :model-value="step[p.key] ?? ''" :label="$t('automations.params.text')" maxlength="2000" rows="2" auto-grow
        :hint="$t('automations.variables', { vars: COMMENT_VARIABLES.join(', ') })" persistent-hint density="compact" class="wide"
        :error-messages="error(p.key)" @update:model-value="set(p.key, $event)"
      />
    </template>
    <p v-if="kind === 'trigger' && step.type === 'schedule'" class="text-body-small text-medium-emphasis wide">{{ $t('automations.scheduleHint') }}</p>
    <p v-if="kind === 'trigger' && step.type === 'button'" class="text-body-small text-medium-emphasis wide">
      {{ step.scope === 'board' ? $t('automations.buttonBoardHint') : $t('automations.buttonCardHint') }}
    </p>
  </div>
</template>

<style scoped>
.step-fields { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; }
.step-fields:empty { display: none; }
.wide { grid-column: 1 / -1; }
</style>
