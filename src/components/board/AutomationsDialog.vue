<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  mdiAlertCircleOutline, mdiArrowLeft, mdiCheckCircleOutline, mdiClose, mdiDotsVertical, mdiPauseCircleOutline, mdiPlus, mdiRobotOutline,
} from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Automation, AutomationRun, Board } from '@/api/types'
import { MAX_RULES } from '@/lib/automations'
import { setRules } from '@/composables/useAutomationButtons'
import { useUiStore } from '@/stores/ui'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import AutomationEditor from './AutomationEditor.vue'

/**
 * Automatizaciones del tablero (docs/automatizaciones.md): las reglas con su resumen y su
 * última ejecución, el editor y el registro. Las ven los miembros; las gestionan los admins.
 */
const props = defineProps<{ modelValue: boolean; board: Board }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const ui = useUiStore()
const { t, d, locale } = useI18n()

const view = ref<'list' | 'edit' | 'runs'>('list')
const rules = ref<Automation[] | null>(null)
const failed = ref(false)
const editing = ref<Automation | null>(null)
const runsOf = ref<Automation | null>(null)
const runs = ref<AutomationRun[] | null>(null)
const deleting = ref<Automation | null>(null)
const canManage = computed(() => props.board.my_role === 'admin' && !props.board.closed_at)
// Los botones de tarjeta y de tablero se ven al momento tal como quedan las reglas
watch(rules, (list) => {
  if (list) setRules(props.board.id, list)
}, { deep: true })

watch(() => props.modelValue, (open) => {
  if (!open) return
  view.value = 'list'
  void load()
}, { immediate: true })

async function load(): Promise<void> {
  failed.value = false
  try {
    rules.value = (await api<{ data: Automation[] }>(`/boards/${props.board.id}/automations`)).data
  } catch {
    failed.value = true
  }
}

/** «Cuando…, si…: hacer esto y aquello.» */
function sentence(rule: Automation): string {
  const list = new Intl.ListFormat(locale.value, { type: 'conjunction' })
  const conditions = rule.summary.conditions.length ? t('automations.ifClause', { conditions: list.format(rule.summary.conditions) }) : ''
  return t('automations.sentence', { trigger: rule.summary.trigger, conditions, actions: list.format(rule.summary.actions) })
}

function replace(rule: Automation): void {
  const list = rules.value ?? []
  const i = list.findIndex((r) => r.id === rule.id)
  if (i >= 0) list.splice(i, 1, rule)
  else list.push(rule)
}

/** Se ve al momento y, si la API no lo acepta, vuelve atrás. */
async function toggle(rule: Automation, enabled: boolean): Promise<void> {
  rule.enabled = enabled
  try {
    replace((await api<{ data: Automation }>(`/automations/${rule.id}`, { method: 'PATCH', body: { enabled } })).data)
  } catch (e) {
    rule.enabled = !enabled
    ui.error(e instanceof ApiError ? e.message : t('errors.generic'))
  }
}

function edit(rule: Automation | null): void {
  editing.value = rule
  view.value = 'edit'
}

function saved(rule: Automation): void {
  replace(rule)
  view.value = 'list'
  ui.notify(t('automations.saved'))
}

async function showRuns(rule: Automation): Promise<void> {
  runsOf.value = rule
  runs.value = null
  view.value = 'runs'
  runs.value = (await api<{ data: AutomationRun[] }>(`/automations/${rule.id}/runs`)).data
}

async function destroy(): Promise<void> {
  const rule = deleting.value
  if (!rule) return
  await api(`/automations/${rule.id}`, { method: 'DELETE' })
  rules.value = (rules.value ?? []).filter((r) => r.id !== rule.id)
  ui.notify(t('automations.deleted'))
}

const statusIcon = { done: mdiCheckCircleOutline, failed: mdiAlertCircleOutline, throttled: mdiPauseCircleOutline, running: mdiRobotOutline }
const statusColor = { done: 'success', failed: 'error', throttled: 'warning', running: undefined }
</script>

<template>
  <v-dialog
    :model-value="modelValue" max-width="720" scrollable :aria-label="$t('automations.manage')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card v-if="view === 'list'">
      <v-card-item :title="$t('automations.manage')" :subtitle="$t('automations.hint')" :prepend-icon="mdiRobotOutline">
        <template #append><v-btn icon variant="text" :aria-label="$t('common.close')" @click="emit('update:modelValue', false)"><v-icon :icon="mdiClose" /></v-btn></template>
      </v-card-item>
      <v-card-text class="pt-0">
        <v-alert v-if="failed" type="error" variant="tonal" density="compact">
          {{ $t('errors.generic') }}
          <template #append><v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn></template>
        </v-alert>
        <div v-else-if="rules === null" class="d-flex justify-center py-8"><v-progress-circular indeterminate color="primary" /></div>
        <div v-else-if="!rules.length" class="text-center py-8">
          <v-icon :icon="mdiRobotOutline" size="48" class="text-medium-emphasis mb-2" />
          <p class="text-title-medium">{{ $t('automations.empty') }}</p>
          <p class="text-body-medium text-medium-emphasis">{{ $t('automations.emptyHint') }}</p>
        </div>
        <v-list v-else class="pa-0" lines="three">
          <v-list-item v-for="rule in rules" :key="rule.id" rounded="lg" class="rule" :class="{ off: !rule.enabled }">
            <v-list-item-title class="d-flex align-center ga-2">
              <span class="text-title-small">{{ rule.name }}</span>
              <v-chip v-if="!rule.enabled" size="x-small" variant="tonal">{{ $t('automations.off') }}</v-chip>
            </v-list-item-title>
            <p class="text-body-medium mt-1">{{ sentence(rule) }}</p>
            <p class="text-body-small text-medium-emphasis mt-1 d-flex align-center ga-1">
              <template v-if="rule.last_run">
                <v-icon :icon="statusIcon[rule.last_run.status]" :color="statusColor[rule.last_run.status]" size="16" />
                {{ $t(`automations.status.${rule.last_run.status}`) }} · {{ d(new Date(rule.last_run.started_at), 'long') }}
                <template v-if="rule.last_run.error"> · {{ rule.last_run.error }}</template>
              </template>
              <template v-else>{{ $t('automations.never') }}</template>
            </p>
            <template #append>
              <div class="d-flex align-center">
                <v-switch
                  v-if="canManage" :model-value="rule.enabled" color="primary" density="compact" hide-details inset
                  :aria-label="$t('automations.toggle', { name: rule.name })" @update:model-value="toggle(rule, $event === true)"
                />
                <v-menu location="bottom end">
                  <template #activator="{ props: menu }">
                    <v-btn v-bind="menu" icon variant="text" size="small" :aria-label="$t('automations.ruleActions', { name: rule.name })"><v-icon :icon="mdiDotsVertical" /></v-btn>
                  </template>
                  <v-list density="compact" role="menu">
                    <v-list-item v-if="canManage" :title="$t('common.edit')" role="menuitem" @click="edit(rule)" />
                    <v-list-item :title="$t('automations.runs')" role="menuitem" @click="showRuns(rule)" />
                    <v-list-item v-if="canManage" :title="$t('common.delete')" role="menuitem" base-color="error" @click="deleting = rule" />
                  </v-list>
                </v-menu>
              </div>
            </template>
          </v-list-item>
        </v-list>
        <p v-if="!canManage && rules?.length" class="text-body-small text-medium-emphasis mt-2">{{ $t('automations.readOnly') }}</p>
      </v-card-text>
      <v-card-actions v-if="canManage">
        <v-btn :prepend-icon="mdiPlus" variant="tonal" class="text-none" :disabled="rules === null || rules.length >= MAX_RULES" @click="edit(null)">{{ $t('automations.add') }}</v-btn>
      </v-card-actions>
    </v-card>

    <v-card v-else-if="view === 'edit'">
      <v-card-item :title="editing ? $t('automations.edit') : $t('automations.new')">
        <template #prepend><v-btn icon variant="text" :aria-label="$t('common.back')" @click="view = 'list'"><v-icon :icon="mdiArrowLeft" /></v-btn></template>
      </v-card-item>
      <AutomationEditor :board="board" :rule="editing" @saved="saved" @cancel="view = 'list'" />
    </v-card>

    <v-card v-else>
      <v-card-item :title="$t('automations.runsOf', { name: runsOf?.name ?? '' })" :subtitle="$t('automations.runsHint')">
        <template #prepend><v-btn icon variant="text" :aria-label="$t('common.back')" @click="view = 'list'"><v-icon :icon="mdiArrowLeft" /></v-btn></template>
      </v-card-item>
      <v-card-text class="pt-0">
        <div v-if="runs === null" class="d-flex justify-center py-8"><v-progress-circular indeterminate color="primary" /></div>
        <p v-else-if="!runs.length" class="text-body-medium text-medium-emphasis text-center py-8">{{ $t('automations.never') }}</p>
        <v-list v-else class="pa-0" density="compact">
          <v-list-item
            v-for="run in runs" :key="run.id" :prepend-icon="statusIcon[run.status]" :base-color="statusColor[run.status]"
            :title="run.card?.title ?? $t('automations.cardGone')"
            :subtitle="[$t(`automations.status.${run.status}`), d(new Date(run.started_at), 'long'), run.error].filter(Boolean).join(' · ')"
          />
        </v-list>
      </v-card-text>
    </v-card>

    <ConfirmDialog
      :model-value="!!deleting" :title="$t('automations.deleteConfirm')" :text="t('automations.deleteHint', { name: deleting?.name ?? '' })"
      :confirm-label="$t('common.delete')" @update:model-value="!$event && (deleting = null)" @confirm="destroy"
    />
  </v-dialog>
</template>

<style scoped>
.rule + .rule { border-top: 1px solid rgba(var(--v-theme-on-surface), .08); }
.rule.off p { opacity: .6; }
</style>
