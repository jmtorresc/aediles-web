<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Card } from '@/api/types'
import { COPY_KEEP, type CopyKeep, positionBetween, useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'

/**
 * Elegir un destino (tablero, lista y posición) para una tarjeta. Sirve para mover (alternativa
 * accesible a arrastrar), copiar, crear a partir de una plantilla y crear una espejo
 * (docs/personalizacion.md). Las espejo no pueden ir a la bandeja.
 */
const props = withDefaults(defineProps<{ modelValue: boolean; card: Card; mode?: 'move' | 'copy' | 'template' | 'mirror' }>(), { mode: 'move' })
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; moved: []; created: [id: string, boardId: string | null] }>()
const replica = useReplicaStore()
const actions = useActions()
const { t } = useI18n()
const INBOX = '__inbox__'
const boardId = ref<string>('')
const listId = ref<string | null>(null)
const index = ref(0)
const title = ref('')
const keep = ref<CopyKeep[]>([...COPY_KEEP])

const creates = computed(() => props.mode !== 'move')
const heading = computed(() => ({ move: t('card.moveTo'), copy: t('card.copyTo'), template: t('template.create'), mirror: t('mirror.create') })[props.mode])

watch(() => props.modelValue, (open) => {
  if (!open) return
  boardId.value = props.card.board_id ?? INBOX
  listId.value = props.card.list_id
  title.value = props.mode === 'copy' ? props.card.title : ''
  keep.value = [...COPY_KEEP]
  index.value = creates.value ? siblings.value.length : currentIndex.value
  if (creates.value && props.card.list_id) index.value = cardIndex.value + 1
})
watch(boardId, async (id) => {
  if (id !== INBOX) await replica.loadBoard(id)
  if (id !== props.card.board_id) listId.value = replica.listsOf(id)[0]?.id ?? null
})
watch(listId, () => {
  if (listId.value !== props.card.list_id || !creates.value) return
  index.value = cardIndex.value + 1
})

const boards = computed(() => [
  ...(props.mode === 'mirror' ? [] : [{ value: INBOX, title: t('card.toInbox') }]),
  ...Object.values(replica.boards).filter((b) => !b.closed_at && (b.my_role === 'admin' || b.my_role === 'member'))
    .sort((a, b) => a.name.localeCompare(b.name)).map((b) => ({ value: b.id, title: b.name })),
])
const lists = computed(() => boardId.value === INBOX ? [] : replica.listsOf(boardId.value).map((l) => ({ value: l.id, title: l.name })))
const siblings = computed(() => (boardId.value === INBOX ? replica.inboxCards : listId.value ? replica.cardsOfList(listId.value) : [])
  .filter((c) => props.mode !== 'move' || c.id !== props.card.id))
const cardIndex = computed(() => siblings.value.findIndex((c) => c.id === props.card.id))
const currentIndex = computed(() => (props.card.list_id === listId.value ? (props.card.list_id ? replica.cardsOfList(props.card.list_id) : replica.inboxCards).findIndex((c) => c.id === props.card.id) : siblings.value.length))
const positions = computed(() => Array.from({ length: siblings.value.length + 1 }, (_, i) => ({ value: i, title: String(i + 1) })))
const ready = computed(() => (boardId.value === INBOX || !!listId.value) && (!creates.value || props.mode === 'mirror' || title.value.trim() !== ''))
const keepItems = computed(() => COPY_KEEP.map((k) => ({ value: k, title: t(`card.keep.${k}`) })))

function submit(): void {
  if (!ready.value) return
  const position = positionBetween(siblings.value[index.value - 1], siblings.value[index.value])
  const target: { listId: string } | { inbox: true } = boardId.value === INBOX ? { inbox: true } : { listId: listId.value! }
  if (props.mode === 'move') {
    actions.moveCard(props.card, { ...target, position })
    emit('moved')
  } else if (props.mode === 'mirror' && 'listId' in target) {
    emit('created', actions.mirrorCard(props.card, target.listId, position), boardId.value)
  } else {
    emit('created', actions.copyCard(props.card, target, title.value.trim(), keep.value, position), boardId.value === INBOX ? null : boardId.value)
  }
  emit('update:modelValue', false)
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="440" :aria-label="heading" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="heading" :subtitle="mode === 'mirror' ? $t('mirror.hint') : undefined">
      <v-card-text>
        <v-text-field
          v-if="mode === 'copy' || mode === 'template'" v-model="title" :label="$t('card.title')" maxlength="512" autofocus
          @keydown.enter="submit"
        />
        <v-select v-model="boardId" :items="boards" :label="$t('card.toBoard')" />
        <v-select v-if="boardId !== INBOX" v-model="listId" :items="lists" :label="$t('card.toList')" />
        <v-select v-model="index" :items="positions" :label="$t('card.position')" />
        <template v-if="mode === 'copy' || mode === 'template'">
          <p class="text-body-medium mb-1">{{ $t('card.keep.title') }}</p>
          <v-checkbox
            v-for="item in keepItems" :key="item.value" v-model="keep" :value="item.value" :label="item.title"
            density="compact" hide-details color="primary"
          />
          <p v-if="boardId !== card.board_id" class="text-body-small text-medium-emphasis mt-2">{{ $t('card.keep.otherBoard') }}</p>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!ready" @click="submit">
          {{ mode === 'move' ? $t('card.move').replace('…', '') : $t('common.create') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
