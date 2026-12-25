<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api, ApiError } from '@/api/http'
import type { Card, ChecklistItem } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Convertir un elemento de checklist en tarjeta (docs/personalizacion.md): la tarjeta nueva lleva
 * su texto, su vencimiento y su responsable, y el elemento desaparece de la checklist. Por
 * defecto va a la lista de la tarjeta de origen, justo detrás de ella; se puede elegir cualquier
 * lista de un tablero editable. Necesita conexión (va por REST).
 */
const props = defineProps<{ modelValue: boolean; item: ChecklistItem; card: Card }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; converted: [card: Card] }>()
const replica = useReplicaStore()
const ui = useUiStore()
const { t } = useI18n()
const boardId = ref('')
const listId = ref<string | null>(null)
const busy = ref(false)

const boards = computed(() => Object.values(replica.boards)
  .filter((b) => !b.closed_at && (b.my_role === 'admin' || b.my_role === 'member'))
  .sort((a, b) => a.name.localeCompare(b.name)).map((b) => ({ value: b.id, title: b.name })))
const lists = computed(() => replica.listsOf(boardId.value).map((l) => ({ value: l.id, title: l.name })))

watch(() => props.modelValue, (open) => {
  if (!open) return
  boardId.value = props.card.board_id ?? boards.value[0]?.value ?? ''
  listId.value = props.card.list_id ?? replica.listsOf(boardId.value)[0]?.id ?? null
}, { immediate: true })
watch(boardId, async (id) => {
  if (!id) return
  await replica.loadBoard(id)
  if (!replica.listsOf(id).some((l) => l.id === listId.value)) listId.value = replica.listsOf(id)[0]?.id ?? null
})

async function submit(): Promise<void> {
  if (!listId.value || busy.value) return
  busy.value = true
  try {
    const { data } = await api<{ data: Card }>(`/checklist-items/${props.item.id}/convert`, { method: 'POST', body: { list_id: listId.value } })
    replica.put(replica.cards, data, true)
    delete replica.checklistItems[props.item.id]
    // La insignia de la checklist de la tarjeta de origen llega con la sincronización
    void replica.sync()
    emit('converted', data)
    emit('update:modelValue', false)
    ui.notify(t('card.converted', { title: data.title }), { color: 'success' })
  } catch (error) {
    ui.error(error instanceof ApiError && error.message ? error.message : t('errors.generic'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="440" :aria-label="$t('card.convertItem')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('card.convertItem')" :subtitle="$t('card.convertItemHint')">
      <v-card-text>
        <p class="text-body-medium mb-4 item-text">{{ item.text }}</p>
        <v-select v-model="boardId" :items="boards" :label="$t('card.toBoard')" />
        <v-select v-model="listId" :items="lists" :label="$t('card.toList')" :disabled="!lists.length" />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!listId" :loading="busy" @click="submit">{{ $t('card.convert') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.item-text { overflow-wrap: anywhere; white-space: pre-wrap; }
</style>
