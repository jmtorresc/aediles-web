<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '@/api/http'
import type { Card } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'

/** /c/:cardId (enlaces de correo y avisos): abre la tarjeta en su tablero o en la bandeja. */
const props = defineProps<{ cardId: string }>()
const replica = useReplicaStore()
const router = useRouter()
const missing = ref(false)

onMounted(async () => {
  try {
    const card = replica.cards[props.cardId] ?? (await api<{ data: Card }>(`/cards/${props.cardId}`)).data
    if (card.board_id) await router.replace({ name: 'board-card', params: { boardId: card.board_id, cardId: card.id } })
    else await router.replace({ name: 'inbox', query: { card: card.id } })
  } catch {
    missing.value = true
  }
})
</script>

<template>
  <div class="pa-12 text-center">
    <template v-if="missing">
      <p class="text-title-large mb-4">{{ $t('card.notFound') }}</p>
      <v-btn :to="{ name: 'home' }">{{ $t('common.back') }}</v-btn>
    </template>
    <v-progress-circular v-else indeterminate color="primary" />
  </div>
</template>
