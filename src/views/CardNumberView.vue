<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api/http'
import type { Card } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'

/** /b/:boardId/:number (#42): abre la tarjeta con ese número en el tablero. */
const props = defineProps<{ boardId: string; number: string }>()
const replica = useReplicaStore()
const router = useRouter()
const missing = ref(false)

onMounted(async () => {
  const number = Number(props.number)
  try {
    const known = Object.values(replica.cards).find((c) => c.board_id === props.boardId && c.number === number)
    const card = known ?? (await api<{ data: Card }>(`/boards/${props.boardId}/cards/${number}`)).data
    await router.replace({ name: 'board-card', params: { boardId: props.boardId, cardId: card.id } })
  } catch {
    missing.value = true
  }
})
</script>

<template>
  <div class="pa-12 text-center">
    <template v-if="missing">
      <p class="text-title-large mb-4">{{ $t('card.notFound') }}</p>
      <v-btn :to="{ name: 'board', params: { boardId } }">{{ $t('common.back') }}</v-btn>
    </template>
    <v-progress-circular v-else indeterminate color="primary" />
  </div>
</template>
