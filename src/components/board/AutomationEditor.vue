<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiArrowDown, mdiArrowUp, mdiClose, mdiPlus } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Automation, AutomationStep, Board } from '@/api/types'
import {
  ACTION_TYPES, CONDITION_TYPES, MAX_ACTIONS, MAX_CONDITIONS, TRIGGER_TYPES, cleanStep, isStepComplete, newStep, type StepKind,
} from '@/lib/automations'
import AutomationStepFields from './AutomationStepFields.vue'

/**
 * Editor de una regla (docs/automatizaciones.md): cuándo (disparador), si además (condiciones)
 * y entonces (acciones, en orden). La API valida el esquema y devuelve los errores por paso.
 */
const props = defineProps<{ board: Board; rule: Automation | null }>()
const emit = defineEmits<{ saved: [rule: Automation]; cancel: [] }>()
const { t } = useI18n()

const copy = (s: AutomationStep): AutomationStep => JSON.parse(JSON.stringify(s)) as AutomationStep
const name = ref(props.rule?.name ?? '')
const trigger = ref<AutomationStep>(props.rule ? copy(props.rule.trigger) : newStep('trigger', 'card.moved'))
const conditions = ref<AutomationStep[]>(props.rule?.conditions.map(copy) ?? [])
const actions = ref<AutomationStep[]>(props.rule?.actions.map(copy) ?? [newStep('action', 'complete')])
const errors = ref<Record<string, string>>({})
const general = ref<string | null>(null)
const busy = ref(false)

const typeKey = (type: string) => type.replace('.', '_')
const typeItems = (kind: StepKind, types: readonly string[]) =>
  types.map((type) => ({ value: type, title: t(`automations.${kind}s.${typeKey(type)}`) }))
const valid = computed(() => name.value.trim() !== '' && actions.value.length > 0 && isStepComplete('trigger', trigger.value)
  && conditions.value.every((c) => isStepComplete('condition', c)) && actions.value.every((a) => isStepComplete('action', a)))

function move(index: number, delta: -1 | 1): void {
  const list = actions.value
  const [step] = list.splice(index, 1)
  if (step) list.splice(index + delta, 0, step)
}

async function save(): Promise<void> {
  if (!valid.value) return
  busy.value = true
  errors.value = {}
  general.value = null
  const body = {
    name: name.value.trim(),
    trigger: cleanStep('trigger', trigger.value),
    conditions: conditions.value.map((c) => cleanStep('condition', c)),
    actions: actions.value.map((a) => cleanStep('action', a)),
  }
  try {
    const { data } = props.rule
      ? await api<{ data: Automation }>(`/automations/${props.rule.id}`, { method: 'PATCH', body })
      : await api<{ data: Automation }>(`/boards/${props.board.id}/automations`, { method: 'POST', body })
    emit('saved', data)
  } catch (e) {
    if (!(e instanceof ApiError)) throw e
    errors.value = Object.fromEntries(Object.entries(e.errors).map(([key, messages]) => [key, messages[0] ?? '']))
    // Lo que no es de un parámetro concreto (o el aviso general) se muestra arriba
    const shown = /^(trigger|conditions\.\d+|actions\.\d+)\.(?!type$)\w+$/
    const rest = Object.entries(errors.value).filter(([key]) => !shown.test(key) && key !== 'name').map(([, m]) => m)
    general.value = rest[0] ?? (Object.keys(errors.value).length ? null : e.message)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <v-card-text class="editor">
    <v-text-field v-model="name" :label="$t('automations.name')" maxlength="120" autofocus :error-messages="errors.name" />
    <v-alert v-if="general" type="error" variant="tonal" density="compact" class="mb-4">{{ general }}</v-alert>

    <section :aria-label="$t('automations.when')">
      <h3 class="text-title-small mb-2">{{ $t('automations.when') }}</h3>
      <v-sheet border rounded="lg" class="pa-3">
        <v-select
          :model-value="trigger.type" :items="typeItems('trigger', TRIGGER_TYPES)" :label="$t('automations.trigger')"
          density="compact" hide-details class="mb-2" @update:model-value="trigger = newStep('trigger', $event)"
        />
        <AutomationStepFields v-model:step="trigger" kind="trigger" :board="board" :errors="errors" path="trigger" />
      </v-sheet>
    </section>

    <section :aria-label="$t('automations.if')" class="mt-5">
      <h3 class="text-title-small mb-2">{{ $t('automations.if') }}</h3>
      <v-sheet v-for="(condition, i) in conditions" :key="i" border rounded="lg" class="pa-3 mb-2 step">
        <div class="d-flex align-center ga-2 mb-2">
          <v-select
            :model-value="condition.type" :items="typeItems('condition', CONDITION_TYPES)" :label="$t('automations.condition')"
            density="compact" hide-details @update:model-value="conditions[i] = newStep('condition', $event)"
          />
          <v-btn icon variant="text" size="small" :aria-label="$t('automations.removeCondition')" @click="conditions.splice(i, 1)"><v-icon :icon="mdiClose" /></v-btn>
        </div>
        <AutomationStepFields v-model:step="conditions[i]!" kind="condition" :board="board" :errors="errors" :path="`conditions.${i}`" />
      </v-sheet>
      <p v-if="!conditions.length" class="text-body-small text-medium-emphasis mb-1">{{ $t('automations.noConditions') }}</p>
      <v-btn
        size="small" variant="text" :prepend-icon="mdiPlus" class="text-none" :disabled="conditions.length >= MAX_CONDITIONS"
        @click="conditions.push(newStep('condition', 'has_label'))"
      >
        {{ $t('automations.addCondition') }}
      </v-btn>
    </section>

    <section :aria-label="$t('automations.then')" class="mt-5">
      <h3 class="text-title-small mb-2">{{ $t('automations.then') }}</h3>
      <v-sheet v-for="(action, i) in actions" :key="i" border rounded="lg" class="pa-3 mb-2 step">
        <div class="d-flex align-center ga-1 mb-2">
          <span class="text-label-large text-medium-emphasis mr-1">{{ i + 1 }}.</span>
          <v-select
            :model-value="action.type" :items="typeItems('action', ACTION_TYPES)" :label="$t('automations.action')"
            density="compact" hide-details @update:model-value="actions[i] = newStep('action', $event)"
          />
          <v-btn icon variant="text" size="small" :disabled="i === 0" :aria-label="$t('automations.moveUp', { n: i + 1 })" @click="move(i, -1)"><v-icon :icon="mdiArrowUp" /></v-btn>
          <v-btn icon variant="text" size="small" :disabled="i === actions.length - 1" :aria-label="$t('automations.moveDown', { n: i + 1 })" @click="move(i, 1)"><v-icon :icon="mdiArrowDown" /></v-btn>
          <v-btn icon variant="text" size="small" :disabled="actions.length === 1" :aria-label="$t('automations.removeAction', { n: i + 1 })" @click="actions.splice(i, 1)"><v-icon :icon="mdiClose" /></v-btn>
        </div>
        <AutomationStepFields v-model:step="actions[i]!" kind="action" :board="board" :errors="errors" :path="`actions.${i}`" />
      </v-sheet>
      <v-btn
        size="small" variant="text" :prepend-icon="mdiPlus" class="text-none" :disabled="actions.length >= MAX_ACTIONS"
        @click="actions.push(newStep('action', 'add_label'))"
      >
        {{ $t('automations.addAction') }}
      </v-btn>
    </section>
  </v-card-text>
  <v-card-actions>
    <v-spacer />
    <v-btn @click="emit('cancel')">{{ $t('common.cancel') }}</v-btn>
    <v-btn color="primary" variant="flat" :disabled="!valid" :loading="busy" @click="save">{{ rule ? $t('common.save') : $t('common.create') }}</v-btn>
  </v-card-actions>
</template>

<style scoped>
.step { background: rgba(var(--v-theme-on-surface), .02); }
</style>
