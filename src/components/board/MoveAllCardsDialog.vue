<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { BoardList } from '@/api/types'
import { useListActions } from '@/composables/useListActions'
import { useReplicaStore } from '@/stores/replica'

/**
 * Mover todas las tarjetas de una lista a otra, de este o de otro tablero
 * (docs/personalizacion.md#acciones-de-lista). Van al final de la de destino, en su orden.
 */
const props = defineProps<{ modelValue: boolean; list: BoardList }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const listActions = useListActions()
const boardId = ref('')
const listId = ref<string | null>(null)
const count = computed(() => replica.cardsOfList(props.list.id).length)

watch(() => props.modelValue, (open) => {
  if (!open) return
  boardId.value = props.list.board_id
  listId.value = null
}, { immediate: true })
watch(boardId, async (id, before) => {
  if (!id) return
  if (id !== props.list.board_id) await replica.loadBoard(id)
  if (before !== undefined && id !== before) listId.value = null
})

const boards = computed(() => Object.values(replica.boards)
  .filter((b) => !b.closed_at && (b.my_role === 'admin' || b.my_role === 'member'))
  .sort((a, b) => a.name.localeCompare(b.name)).map((b) => ({ value: b.id, title: b.name })))
const lists = computed(() => replica.listsOf(boardId.value).filter((l) => l.id !== props.list.id).map((l) => ({ value: l.id, title: l.name })))
const crossesBoard = computed(() => boardId.value !== props.list.board_id)

function submit(): void {
  if (!listId.value) return
  listActions.moveAllCards(props.list, listId.value)
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="460" :aria-label="$t('listActions.moveAllTitle')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('listActions.moveAllTitle')" :subtitle="$t('listActions.moveAllSubtitle', { n: count, name: list.name }, count)">
      <v-card-text>
        <v-select v-model="boardId" :items="boards" :label="$t('table.board')" />
        <v-select v-model="listId" :items="lists" :label="$t('table.list')" :no-data-text="$t('listActions.noOtherList')" />
        <v-alert v-if="crossesBoard" type="info" variant="tonal" density="compact" class="text-body-small">{{ $t('listActions.moveAllOtherBoard') }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!listId || !count" @click="submit">{{ $t('listActions.moveAllButton') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
