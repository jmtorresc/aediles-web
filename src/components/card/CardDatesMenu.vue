<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiClockOutline } from '@mdi/js'
import type { Card, Recurrence } from '@/api/types'
import { fromLocalInputs, toLocalInputs } from '@/lib/dates'
import { useActions } from '@/composables/useActions'

const props = defineProps<{ card: Card; editable: boolean }>()
const actions = useActions()
const { t } = useI18n()
const open = ref(false)
/** Para el atajo «d» (docs/personalizacion.md#atajos-de-teclado). */
defineExpose({ show: () => { if (props.editable) open.value = true } })
const startDate = ref('')
const dueDate = ref('')
const dueTime = ref('09:00')
const reminder = ref<number | null>(1440)
const freq = ref<Recurrence['freq'] | null>(null)

watch(open, (v) => {
  if (!v) return
  startDate.value = toLocalInputs(props.card.start_at).date
  const due = toLocalInputs(props.card.due_at)
  dueDate.value = due.date
  dueTime.value = due.time
  reminder.value = props.card.due_at ? props.card.due_reminder_minutes : 1440
  freq.value = props.card.recurrence?.freq ?? null
})

function reminderTitle(minutes: number): string {
  if (minutes === 0) return t('card.reminderAtTime')
  if (minutes % 1440 === 0) return t('card.reminderDays', minutes / 1440)
  if (minutes % 60 === 0) return t('card.reminderHours', minutes / 60)
  return t('card.reminderMinutes', minutes)
}

const reminders = computed(() => [
  { value: null, title: t('card.noReminder') },
  ...[0, 5, 15, 60, 120, 1440, 2880].map((n) => ({ value: n, title: reminderTitle(n) })),
])
const frequencies = computed(() => [
  { value: null, title: t('card.never') },
  ...(['daily', 'weekly', 'monthly', 'yearly'] as const).map((f) => ({ value: f, title: t(`card.${f}`) })),
])

function save(): void {
  actions.updateCard(props.card, {
    start_at: startDate.value ? fromLocalInputs(startDate.value, '00:00') : null,
    due_at: fromLocalInputs(dueDate.value, dueTime.value),
    due_reminder_minutes: dueDate.value ? reminder.value : null,
    recurrence: dueDate.value && freq.value ? { freq: freq.value, interval: 1 } : null,
  })
  open.value = false
}

function clear(): void {
  actions.updateCard(props.card, { start_at: null, due_at: null, due_reminder_minutes: null, recurrence: null })
  open.value = false
}
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom start">
    <template #activator="{ props: menu }">
      <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="mdiClockOutline" :disabled="!editable" class="text-none">{{ $t('card.dates') }}</v-btn>
    </template>
    <v-card width="320" :title="$t('card.dates')">
      <v-card-text>
        <v-text-field v-model="startDate" type="date" :label="$t('card.start')" density="compact" />
        <div class="d-flex ga-2">
          <v-text-field v-model="dueDate" type="date" :label="$t('card.due')" density="compact" />
          <v-text-field v-model="dueTime" type="time" :label="$t('card.dueTime')" density="compact" :disabled="!dueDate" class="time" />
        </div>
        <v-select v-model="reminder" :items="reminders" :label="$t('card.reminder')" density="compact" :disabled="!dueDate" />
        <v-select v-model="freq" :items="frequencies" :label="$t('card.recurrence')" density="compact" :disabled="!dueDate" />
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" color="error" @click="clear">{{ $t('card.removeDates') }}</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="save">{{ $t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-menu>
</template>

<style scoped>
.time { max-width: 120px; }
</style>
