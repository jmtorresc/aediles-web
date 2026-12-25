<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { mdiAlarmSnooze } from '@mdi/js'
import { SNOOZE_OPTIONS, snoozeDue, type SnoozeOption } from '@/lib/snooze'

/** «Posponer» el vencimiento: mañana, el lunes o una semana, con la misma hora. */
const props = defineProps<{ dueAt: string; size?: 'x-small' | 'small'; icon?: boolean }>()
const emit = defineEmits<{ snooze: [option: SnoozeOption] }>()
const { d } = useI18n()
</script>

<template>
  <v-menu location="bottom end">
    <template #activator="{ props: menu }">
      <v-btn
        v-if="icon" v-bind="menu" icon :size="size ?? 'small'" variant="text" :aria-label="$t('snooze.button')" :title="$t('snooze.button')"
        @click.stop
      >
        <v-icon :icon="mdiAlarmSnooze" />
      </v-btn>
      <v-btn v-else v-bind="menu" :size="size ?? 'small'" variant="text" class="text-none" :prepend-icon="mdiAlarmSnooze">{{ $t('snooze.button') }}</v-btn>
    </template>
    <v-list density="compact" :aria-label="$t('snooze.button')" role="menu">
      <v-list-item
        v-for="o in SNOOZE_OPTIONS" :key="o" role="menuitem" :title="$t(`snooze.${o}`)" :subtitle="d(new Date(snoozeDue(props.dueAt, o)), 'long')"
        @click="emit('snooze', o)"
      />
    </v-list>
  </v-menu>
</template>
