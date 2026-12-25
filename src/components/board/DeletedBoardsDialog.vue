<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiDeleteClockOutline } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Board, DeletedBoard } from '@/api/types'
import { boardBackground } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Papelera de tableros de un espacio (docs/personalizacion.md#papelera-de-tableros): los que la
 * cuenta puede restaurar, con los días que faltan para que se borren del todo. Al restaurar, el
 * tablero vuelve a la página de inicio al momento y la sincronización trae su contenido.
 */
const props = defineProps<{ modelValue: boolean; boards: DeletedBoard[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; restored: [id: string] }>()
const replica = useReplicaStore()
const ui = useUiStore()
const { t, d } = useI18n()
const busy = ref<string | null>(null)

/** Días enteros que faltan para la purga (0 si ya toca). */
function daysLeft(board: DeletedBoard, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(board.purge_at).getTime() - now) / 86_400_000))
}

async function restore(board: DeletedBoard): Promise<void> {
  busy.value = board.id
  try {
    const { data } = await api<{ data: Board }>(`/boards/${board.id}/restore`, { method: 'POST' })
    replica.put(replica.boards, data, true)
    void replica.sync()
    emit('restored', board.id)
    ui.notify(t('trash.restored', { name: board.name }), { color: 'success' })
    if (props.boards.length <= 1) emit('update:modelValue', false)
  } catch (error) {
    ui.error(error instanceof ApiError && error.message ? error.message : t('errors.generic'))
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="520" scrollable :aria-label="$t('trash.title')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('trash.title')" :subtitle="$t('trash.hint')">
      <v-list lines="two">
        <v-list-item v-for="board in boards" :key="board.id" :title="board.name">
          <template #prepend>
            <span class="swatch mr-4" :style="{ background: boardBackground(board.background) }" aria-hidden="true"></span>
          </template>
          <v-list-item-subtitle>
            <v-icon :icon="mdiDeleteClockOutline" size="14" class="mr-1" />
            <span :title="$t('trash.deletedAt', { date: d(new Date(board.deleted_at), 'long') })">{{ $t('trash.purgeIn', { n: daysLeft(board) }, daysLeft(board)) }}</span>
          </v-list-item-subtitle>
          <template #append>
            <v-btn variant="tonal" color="primary" class="text-none" :loading="busy === board.id" :disabled="busy !== null && busy !== board.id" @click="restore(board)">{{ $t('trash.restore') }}</v-btn>
          </template>
        </v-list-item>
      </v-list>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.swatch { display: inline-block; width: 40px; height: 28px; border-radius: 6px; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .12); }
</style>
