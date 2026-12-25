<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BoardList } from '@/api/types'
import { useActions } from '@/composables/useActions'

/**
 * Límite de tarjetas de una lista (docs/personalizacion.md#límite-de-tarjetas-por-lista): solo
 * avisa al pasarse, nunca impide mover ni crear tarjetas.
 */
const props = defineProps<{ modelValue: boolean; list: BoardList }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const actions = useActions()
const MAX = 999
const value = ref('')

watch(() => props.modelValue, (open) => open && (value.value = props.list.card_limit ? String(props.list.card_limit) : ''), { immediate: true })
const parsed = computed(() => (/^\d{1,3}$/.test(value.value.trim()) ? Number(value.value.trim()) : null))
const valid = computed(() => parsed.value !== null && parsed.value >= 1 && parsed.value <= MAX)

function save(limit: number | null): void {
  if (limit !== (props.list.card_limit ?? null)) actions.updateList(props.list, { card_limit: limit })
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="420" :aria-label="$t('listActions.limitTitle')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('listActions.limitTitle')" :subtitle="list.name">
      <v-card-text>
        <p class="text-body-medium mb-4">{{ $t('listActions.limitHint') }}</p>
        <v-text-field
          v-model="value" type="number" inputmode="numeric" min="1" :max="MAX" :label="$t('listActions.limitLabel')" autofocus
          :error-messages="value.trim() && !valid ? [$t('listActions.limitInvalid', { max: MAX })] : []" @keydown.enter="valid && save(parsed)"
        />
      </v-card-text>
      <v-card-actions>
        <v-btn v-if="list.card_limit" color="error" @click="save(null)">{{ $t('listActions.limitRemove') }}</v-btn>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!valid" @click="save(parsed)">{{ $t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
