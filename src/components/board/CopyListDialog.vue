<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BoardList } from '@/api/types'
import { useListActions } from '@/composables/useListActions'
import { useReplicaStore } from '@/stores/replica'

/** Copiar una lista con sus tarjetas, justo a su derecha (docs/personalizacion.md#acciones-de-lista). */
const props = defineProps<{ modelValue: boolean; list: BoardList }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const listActions = useListActions()
const name = ref('')
const count = computed(() => replica.cardsOfList(props.list.id).length)

watch(() => props.modelValue, (open) => open && (name.value = props.list.name), { immediate: true })

function submit(): void {
  const value = name.value.trim()
  if (!value) return
  listActions.copyList(props.list, value)
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="440" :aria-label="$t('listActions.copyTitle')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('listActions.copyTitle')">
      <v-card-text>
        <v-text-field v-model="name" :label="$t('list.name')" maxlength="120" autofocus @keydown.enter="submit" />
        <p class="text-body-medium text-medium-emphasis">{{ $t('listActions.copyHint', { n: count }, count) }}</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!name.trim()" @click="submit">{{ $t('listActions.copyButton') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
