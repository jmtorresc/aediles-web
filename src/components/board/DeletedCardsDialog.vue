<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiDeleteClockOutline, mdiInformationOutline } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Board, Card, DeletedCard } from '@/api/types'
import { cardNumberLabel } from '@/lib/cardNumbers'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { useRouter } from 'vue-router'

/**
 * Papelera de tarjetas de un tablero (docs/personalizacion.md#papelera-de-tarjetas): las borradas
 * hasta la purga, quién las borró y cuándo. Las restauran quien la creó, quien la borró o quien
 * administra el tablero; vuelven a su lista (o a la primera abierta) con lo que colgaba de ellas,
 * que trae la sincronización.
 */
const props = defineProps<{ modelValue: boolean; board: Board }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const ui = useUiStore()
const router = useRouter()
const { t, d } = useI18n()

const items = ref<DeletedCard[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
const failed = ref(false)
const busy = ref<string | null>(null)

async function load(more = false): Promise<void> {
  loading.value = true
  failed.value = false
  try {
    const page = await api<{ data: DeletedCard[]; next_cursor: string | null }>(`/boards/${props.board.id}/deleted-cards`, {
      query: more && cursor.value ? { cursor: cursor.value } : {},
    })
    items.value = more ? [...items.value, ...page.data] : page.data
    cursor.value = page.next_cursor
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  if (ui.online) void load()
})

/** Días enteros que faltan para la purga (0 si ya toca). */
function daysLeft(item: DeletedCard, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(item.purge_at).getTime() - now) / 86_400_000))
}

function deletedLine(item: DeletedCard): string {
  const date = d(new Date(item.deleted_at), 'short')
  return item.deleted_by ? t('cardTrash.deletedBy', { name: item.deleted_by.name, date }) : t('cardTrash.deletedOn', { date })
}

function destination(item: DeletedCard): string {
  return item.list_open && item.list_name ? t('cardTrash.backTo', { list: item.list_name }) : t('cardTrash.toFirstList')
}

async function restore(item: DeletedCard): Promise<void> {
  busy.value = item.id
  try {
    const { data } = await api<{ data: Card }>(`/cards/${item.id}/restore`, { method: 'POST' })
    replica.put(replica.cards, data, true)
    // Sus checklists, comentarios y adjuntos llegan con la sincronización
    void replica.sync()
    items.value = items.value.filter((i) => i.id !== item.id)
    ui.notify(t('cardTrash.restored', { title: item.title }), {
      color: 'success',
      action: { label: t('cardTrash.open'), handler: () => void router.push({ name: 'board-card', params: { boardId: props.board.id, cardId: item.id } }) },
    })
  } catch (error) {
    ui.error(error instanceof ApiError && error.message ? error.message : t('errors.generic'))
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="600" scrollable :aria-label="$t('cardTrash.title')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('cardTrash.title')" :subtitle="$t('cardTrash.hint')">
      <v-card-text class="pt-2">
        <v-alert v-if="!ui.online && !items.length" type="info" variant="tonal">{{ $t('cardTrash.offline') }}</v-alert>
        <v-alert v-else-if="failed && !items.length" type="error" variant="tonal">{{ $t('errors.generic') }}</v-alert>
        <div v-else-if="loading && !items.length" class="d-flex justify-center pa-8"><v-progress-circular indeterminate color="primary" /></div>
        <p v-else-if="!items.length" class="text-body-medium text-medium-emphasis text-center py-8">{{ $t('cardTrash.empty') }}</p>
        <v-list v-else lines="three" class="pa-0">
          <v-list-item v-for="item in items" :key="item.id" class="px-0">
            <v-list-item-title class="text-wrap">
              <span v-if="item.number" class="text-medium-emphasis mr-1">{{ cardNumberLabel(item.number) }}</span>{{ item.title }}
            </v-list-item-title>
            <v-list-item-subtitle class="d-block">{{ deletedLine(item) }} · {{ destination(item) }}</v-list-item-subtitle>
            <v-list-item-subtitle class="d-flex align-center mt-1">
              <v-icon :icon="mdiDeleteClockOutline" size="14" class="mr-1" />
              {{ $t('trash.purgeIn', { n: daysLeft(item) }, daysLeft(item)) }}
            </v-list-item-subtitle>
            <!-- Por qué no hay «Restaurar»: a la vista (un aviso al pasar el ratón no llega en el móvil) -->
            <v-list-item-subtitle v-if="!item.can_restore" class="d-flex align-start mt-1 cannot-restore">
              <v-icon :icon="mdiInformationOutline" size="14" class="mr-1 mt-1" />
              <span class="text-wrap">{{ $t('cardTrash.cannotRestore') }}</span>
            </v-list-item-subtitle>
            <template #append>
              <v-btn
                v-if="item.can_restore" variant="tonal" color="primary" class="text-none ml-2" :loading="busy === item.id"
                :disabled="!ui.online || (busy !== null && busy !== item.id)" @click="restore(item)"
              >
                {{ $t('trash.restore') }}
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <div v-if="cursor" class="d-flex justify-center mt-2">
          <v-btn variant="text" class="text-none" :loading="loading" :disabled="!ui.online" @click="load(true)">{{ $t('cardTrash.more') }}</v-btn>
        </div>
      </v-card-text>
      <v-card-actions><v-spacer /><v-btn @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn></v-card-actions>
    </v-card>
  </v-dialog>
</template>
