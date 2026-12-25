<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { mdiArrowLeft } from '@mdi/js'
import { api } from '@/api/http'
import type { Card, Paginated, PlannerCard } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import CardTable from '@/components/board/CardTable.vue'

/**
 * Tabla de todas las tarjetas abiertas de un espacio (docs/personalizacion.md#vista-de-tabla). La
 * web no tiene todos los tableros en la réplica: pide las tarjetas a la API por páginas, las pone
 * en la réplica (así las acciones en bloque y el tiempo real funcionan como en un tablero) y
 * descarga en segundo plano los tableros para tener sus etiquetas, listas y personas.
 */
const props = defineProps<{ workspaceId: string }>()
const replica = useReplicaStore()
const router = useRouter()
const loading = ref(false)
const failed = ref(false)
const loaded = ref(false)

const workspace = computed(() => replica.workspaces[props.workspaceId])
const boardIds = computed(() => new Set(replica.boardsOf(props.workspaceId).map((b) => b.id)))
const cards = computed(() => Object.values(replica.cards)
  .filter((c) => !!c.board_id && boardIds.value.has(c.board_id) && !c.archived_at && !c.is_template && !c.mirror_of_id))

async function load(): Promise<void> {
  loading.value = true
  failed.value = false
  try {
    let cursor: string | null = null
    const boards = new Set<string>()
    do {
      const page: Paginated<PlannerCard> = await api(`/workspaces/${props.workspaceId}/cards`, { query: cursor ? { cursor } : {} })
      for (const item of page.data) {
        const { board, list, ...card } = item
        replica.put(replica.cards, card as Card)
        if (board) boards.add(board.id)
        void list
      }
      cursor = page.meta.next_cursor
    } while (cursor)
    loaded.value = true
    // Etiquetas, listas, campos y personas de cada tablero (y su tiempo real)
    // De tres en tres: cada uno puede pesar varios MB
    const pending = [...boards]
    const next = async (): Promise<void> => {
      for (let id = pending.shift(); id; id = pending.shift()) await replica.loadBoard(id).catch(() => undefined)
    }
    for (let i = 0; i < 3; i++) void next()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(() => props.workspaceId, () => void load(), { immediate: true })

function open(card: Card): void {
  if (card.board_id) void router.push({ name: 'board-card', params: { boardId: card.board_id, cardId: card.id }, query: { view: 'table' } })
}
</script>

<template>
  <v-container fluid class="py-6 px-6">
    <div class="d-flex align-center mb-4 ga-2">
      <v-btn icon variant="text" :to="{ name: 'home' }" :aria-label="$t('common.back')"><v-icon :icon="mdiArrowLeft" /></v-btn>
      <h1 class="text-headline-small font-weight-bold">{{ $t('table.workspaceTitle', { name: workspace?.name ?? '' }) }}</h1>
    </div>
    <v-alert v-if="failed" type="error" variant="tonal" class="mb-4">{{ $t('errors.generic') }}</v-alert>
    <div v-if="loading && !loaded" class="d-flex justify-center pa-12"><v-progress-circular indeterminate color="primary" /></div>
    <v-sheet v-else rounded="lg" class="pa-4">
      <CardTable :cards="cards" mode="workspace" @open="open" />
    </v-sheet>
  </v-container>
</template>
