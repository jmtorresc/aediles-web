<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiCheckCircle, mdiInboxArrowDown } from '@mdi/js'
import type { PlannerCard } from '@/api/types'
import { boardBackground } from '@/lib/palette'
import { hasTime, isOverdue, plannerDate, startOfDay } from '@/lib/planner'
import type { SnoozeOption } from '@/lib/snooze'
import SnoozeMenu from '@/components/card/SnoozeMenu.vue'

/** Una tarjeta en la agenda del Planificador: dónde está, cuándo y si está hecha. */
const props = defineProps<{ card: PlannerCard }>()
defineEmits<{ open: []; snooze: [option: SnoozeOption] }>()
const { t, d } = useI18n()

const date = computed(() => plannerDate(props.card))
const overdue = computed(() => isOverdue(props.card, startOfDay(new Date())))
const startsOnly = computed(() => !props.card.due_at && !!props.card.start_at)
const where = computed(() =>
  props.card.board ? [props.card.board.name, props.card.list?.name].filter(Boolean).join(' › ') : t('inbox.title'),
)
const when = computed(() => {
  if (!date.value) return ''
  if (overdue.value) return d(date.value, 'short')
  return hasTime(date.value) ? d(date.value, 'time') : ''
})
</script>

<template>
  <v-list-item :title="card.title" :subtitle="where" lines="two" class="planner-item" @click="$emit('open')">
    <template #prepend>
      <v-icon v-if="card.completed_at" :icon="mdiCheckCircle" color="success" :aria-label="$t('card.completed')" class="mr-4" />
      <v-icon v-else-if="!card.board" :icon="mdiInboxArrowDown" class="mr-4" />
      <span v-else class="planner-swatch mr-4" :style="{ background: boardBackground(card.board.background) }" aria-hidden="true"></span>
    </template>
    <template #title>
      <span :class="{ 'text-decoration-line-through text-medium-emphasis': card.completed_at }">{{ card.title }}</span>
    </template>
    <template #append>
      <div class="d-flex align-center ga-2">
        <v-chip v-if="startsOnly" size="small" variant="tonal">{{ $t('planner.starts') }}</v-chip>
        <span v-if="when" class="text-label-large" :class="overdue ? 'text-error' : 'text-medium-emphasis'">{{ when }}</span>
        <SnoozeMenu v-if="card.due_at && !card.completed_at" :due-at="card.due_at" icon size="small" @snooze="$emit('snooze', $event)" />
      </div>
    </template>
  </v-list-item>
</template>

<style scoped>
.planner-swatch {
  display: inline-block;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  flex: none;
}
</style>
