<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiBellOutline, mdiBellRing } from '@mdi/js'
import { fromLocalInputs, toLocalInputs } from '@/lib/dates'
import { reminderOptions } from '@/lib/snooze'
import { useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'

/**
 * «Recordármelo» (docs/personalizacion.md#recordatorios-personales): un aviso solo para quien lo
 * pone, sin cambiar el vencimiento ni avisar a nadie más. Basta con ver la tarjeta.
 */
const props = defineProps<{ cardId: string }>()
const actions = useActions()
const replica = useReplicaStore()
const { d } = useI18n()
const open = ref(false)
const date = ref('')
const time = ref('09:00')
const current = computed(() => replica.reminders[props.cardId] ?? null)
// Se calculan al abrir: «esta tarde» depende de la hora
const options = ref<ReturnType<typeof reminderOptions>>([])

function onOpen(value: boolean): void {
  open.value = value
  if (value) {
    options.value = reminderOptions()
    ;({ date: date.value, time: time.value } = toLocalInputs(current.value))
  }
}

function set(at: Date | string | null): void {
  actions.setReminder(props.cardId, at === null ? null : typeof at === 'string' ? at : at.toISOString())
  open.value = false
}

function setCustom(): void {
  const iso = fromLocalInputs(date.value, time.value)
  if (iso) set(iso)
}

defineExpose({ show: () => onOpen(true) })
</script>

<template>
  <v-menu :model-value="open" :close-on-content-click="false" @update:model-value="onOpen">
    <template #activator="{ props: menu }">
      <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="current ? mdiBellRing : mdiBellOutline" class="text-none">{{ $t('reminders.button') }}</v-btn>
    </template>
    <v-card width="300" :title="$t('reminders.title')" :subtitle="$t('reminders.hint')">
      <v-list density="compact" class="py-0">
        <v-list-item v-for="o in options" :key="o.option" :title="$t(`reminders.${o.option}`)" :subtitle="d(o.at, 'long')" @click="set(o.at)" />
      </v-list>
      <v-card-text class="pt-2">
        <div class="text-label-medium mb-2">{{ $t('reminders.custom') }}</div>
        <div class="d-flex ga-2">
          <v-text-field v-model="date" type="date" density="compact" hide-details :label="$t('reminders.date')" />
          <v-text-field v-model="time" type="time" density="compact" hide-details :label="$t('card.dueTime')" style="max-width: 120px" />
        </div>
        <div class="d-flex ga-2 mt-3">
          <v-btn color="primary" variant="flat" size="small" :disabled="!date" @click="setCustom">{{ $t('common.save') }}</v-btn>
          <v-btn v-if="current" variant="text" size="small" @click="set(null)">{{ $t('reminders.remove') }}</v-btn>
        </div>
      </v-card-text>
    </v-card>
  </v-menu>
</template>
