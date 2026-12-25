<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { VueDraggable } from 'vue-draggable-plus'
import { mdiInboxArrowDown } from '@mdi/js'
import type { Card } from '@/api/types'
import { positionBetween, useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import CardTile from '@/components/board/CardTile.vue'
import CardDialog from '@/components/card/CardDialog.vue'
import { watch } from 'vue'

const replica = useReplicaStore()
const actions = useActions()
const route = useRoute()
const router = useRouter()
const draft = ref('')
const cards = ref<Card[]>([])
watch(() => replica.inboxCards, (v) => (cards.value = [...v]), { immediate: true })
const openCard = computed(() => (typeof route.query.card === 'string' ? route.query.card : undefined))

function add(): void {
  const title = draft.value.trim()
  if (title) actions.createCard({ inbox: true }, title, positionBetween(undefined, replica.inboxCards[0]))
  draft.value = ''
}

function onEnd(event: { item: HTMLElement; newIndex?: number }): void {
  const card = replica.cards[event.item.dataset.cardId ?? '']
  if (!card || event.newIndex === undefined) return
  const siblings = replica.inboxCards.filter((c) => c.id !== card.id)
  actions.moveCard(card, { inbox: true, position: positionBetween(siblings[event.newIndex - 1], siblings[event.newIndex]) })
}
</script>

<template>
  <v-container max-width="720" class="py-8">
    <h1 class="text-headline-small font-weight-bold d-flex align-center mb-1"><v-icon :icon="mdiInboxArrowDown" class="mr-2" />{{ $t('inbox.title') }}</h1>
    <p class="text-body-medium text-medium-emphasis mb-6">{{ $t('inbox.hint') }}</p>
    <v-text-field v-model="draft" :placeholder="$t('inbox.add')" maxlength="512" autofocus hide-details class="mb-6" @keydown.enter="add" />
    <VueDraggable v-model="cards" class="d-flex flex-column ga-2" :animation="150" @end="onEnd">
      <CardTile v-for="card in cards" :key="card.id" :card="card" @open="router.push({ name: 'inbox', query: { card: card.id } })" />
    </VueDraggable>
    <v-empty-state v-if="!cards.length" :icon="mdiInboxArrowDown" :headline="$t('inbox.empty')" />
    <CardDialog v-if="openCard" :key="openCard" :card-id="openCard" @close="router.push({ name: 'inbox' })" />
  </v-container>
</template>
