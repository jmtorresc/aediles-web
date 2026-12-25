<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiPin, mdiRobotOutline } from '@mdi/js'
import { api } from '@/api/http'
import type { Activity, Attachment, Card } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { canBeCover } from '@/lib/covers'
import { threadComments } from '@/lib/comments'
import { loadDraft, saveDraft } from '@/lib/drafts'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import MarkdownField from '@/components/common/MarkdownField.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import CommentItem from './CommentItem.vue'

/**
 * Comentarios de la tarjeta (docs/personalizacion.md#comentarios): en hilo (un nivel), el fijado
 * arriba y los borradores guardados en el navegador; y la actividad.
 */
const props = defineProps<{ card: Card; canComment: boolean; canPin?: boolean; attachments?: Attachment[] }>()
const emit = defineEmits<{ uploaded: [] }>()
const replica = useReplicaStore()
const actions = useActions()
const ui = useUiStore()
const { t, d } = useI18n()
const tab = ref<'comments' | 'activity'>('comments')
const draft = ref('')
const replying = ref<string | null>(null)
const replyDraft = ref('')
// Una sola caja de respuesta abierta a la vez (dentro de un v-for: ref por función)
let replyField: { focus: () => void } | null = null
function setReplyField(el: unknown): void {
  replyField = (el as { focus: () => void } | null) ?? null
}
const activity = ref<Activity[]>([])
const images = computed(() => (props.attachments ?? []).filter(canBeCover).map((a) => a.id))
const thread = computed(() => threadComments(replica.commentsOf(props.card.id)))
const me = computed(() => replica.me?.id)

onMounted(() => void replica.loadComments(props.card.id).then(restoreReplyDraft))
watch(tab, async (v) => {
  if (v === 'activity') activity.value = (await api<{ data: Activity[] }>(`/cards/${props.card.id}/activity`)).data
})

// Borradores: lo escrito se guarda al momento y se recupera al volver a la tarjeta
watch(() => props.card.id, (id) => {
  draft.value = loadDraft(me.value, id)
  replying.value = null
}, { immediate: true })
watch(draft, (text) => saveDraft(me.value, props.card.id, text))
watch(replyDraft, (text) => {
  if (replying.value) saveDraft(me.value, props.card.id, text, replying.value)
})

/** Si se dejó una respuesta a medias, se vuelve a abrir en su hilo. */
function restoreReplyDraft(): void {
  if (replying.value) return
  const open = thread.value.threads.find((th) => loadDraft(me.value, props.card.id, th.root.id))
  if (open) {
    replying.value = open.root.id
    replyDraft.value = loadDraft(me.value, props.card.id, open.root.id)
  }
}

async function startReply(rootId: string): Promise<void> {
  replying.value = rootId
  replyDraft.value = loadDraft(me.value, props.card.id, rootId)
  await nextTick()
  replyField?.focus()
}

function send(): void {
  const body = draft.value.trim()
  if (!body) return
  actions.comment(props.card.id, body)
  draft.value = ''
}

function sendReply(): void {
  const body = replyDraft.value.trim()
  if (!body || !replying.value) return
  actions.comment(props.card.id, body, replying.value)
  saveDraft(me.value, props.card.id, '', replying.value)
  replyDraft.value = ''
  replying.value = null
}

/** Escape cierra la caja pero guarda lo escrito: al volver a la tarjeta se recupera. */
function closeReply(): void {
  replying.value = null
  replyDraft.value = ''
}

/** «Cancelar» descarta la respuesta. */
function cancelReply(): void {
  if (replying.value) saveDraft(me.value, props.card.id, '', replying.value)
  replyDraft.value = ''
  replying.value = null
}

function describe(a: Activity): string {
  return t(`activity.${a.type.replace('.', '_')}`, a.data as Record<string, string>) || t('activity.unknown')
}
</script>

<template>
  <v-tabs v-model="tab" density="compact" class="mb-3">
    <v-tab value="comments" class="text-none">{{ $t('card.comments') }}</v-tab>
    <v-tab value="activity" class="text-none">{{ $t('card.activity') }}</v-tab>
  </v-tabs>

  <template v-if="tab === 'comments'">
    <div v-if="canComment" class="d-flex ga-2 mb-4">
      <UserAvatar :user="replica.me" :size="32" />
      <div class="flex-grow-1 min-w-0">
        <MarkdownField
          v-model="draft" :card-id="card.id" :attachments="attachments" :can-upload="ui.online" :placeholder="$t('card.writeComment')"
          rows="1" auto-grow hide-details maxlength="16384" density="compact" @keydown.ctrl.enter="send" @uploaded="emit('uploaded')"
        />
        <div v-if="draft.trim()" class="d-flex align-center ga-2 mt-2">
          <v-btn color="primary" variant="flat" size="small" @click="send">{{ $t('card.send') }}</v-btn>
          <span class="text-body-small text-medium-emphasis">{{ $t('comments.draftSaved') }}</span>
        </div>
      </div>
    </div>

    <section v-if="thread.pinned" class="pinned pa-3 mb-4" :aria-label="$t('comments.pinnedTitle')">
      <div class="text-label-medium text-primary mb-2 d-flex align-center ga-1"><v-icon :icon="mdiPin" size="16" />{{ $t('comments.pinnedTitle') }}</div>
      <CommentItem
        :comment="thread.pinned" :board-id="card.board_id" :images="images" :attachments="attachments" :can-comment="canComment" :can-pin="!!canPin"
        @uploaded="emit('uploaded')"
      />
    </section>

    <div v-for="th in thread.threads" :key="th.root.id" class="mb-4">
      <CommentItem
        :comment="th.root" :board-id="card.board_id" :images="images" :attachments="attachments" :can-comment="canComment" :can-pin="!!canPin" reply
        @reply="startReply(th.root.id)" @uploaded="emit('uploaded')"
      />
      <div v-if="th.replies.length || replying === th.root.id" class="replies mt-2">
        <CommentItem
          v-for="r in th.replies" :key="r.id" :comment="r" :board-id="card.board_id" :images="images" :attachments="attachments" :can-comment="canComment"
          :can-pin="!!canPin" small reply class="mb-3" @reply="startReply(th.root.id)" @uploaded="emit('uploaded')"
        />
        <div v-if="replying === th.root.id" class="d-flex ga-2">
          <UserAvatar :user="replica.me" :size="26" />
          <div class="flex-grow-1 min-w-0">
            <MarkdownField
              :ref="setReplyField" v-model="replyDraft" :card-id="card.id" :attachments="attachments" :can-upload="ui.online"
              :placeholder="$t('comments.replyTo', { name: th.root.user?.name ?? '' })" :aria-label="$t('comments.replyTo', { name: th.root.user?.name ?? '' })"
              rows="1" auto-grow hide-details maxlength="16384" density="compact" @keydown.ctrl.enter="sendReply" @keydown.esc="closeReply"
              @uploaded="emit('uploaded')"
            />
            <div class="d-flex ga-2 mt-1">
              <v-btn size="small" color="primary" variant="flat" :disabled="!replyDraft.trim()" @click="sendReply">{{ $t('comments.reply') }}</v-btn>
              <v-btn size="small" variant="text" @click="cancelReply">{{ $t('common.cancel') }}</v-btn>
            </div>
          </div>
        </div>
      </div>
    </div>
  </template>

  <v-timeline v-else density="compact" side="end" truncate-line="both">
    <v-timeline-item v-for="a in activity" :key="a.id" size="small" dot-color="surface-variant">
      <template #icon>
        <v-avatar v-if="!a.user && a.automation" size="24" color="secondary-container"><v-icon :icon="mdiRobotOutline" size="16" /></v-avatar>
        <UserAvatar v-else :user="a.user" :size="24" />
      </template>
      <div class="text-body-medium">
        <strong>{{ a.user?.name ?? (a.automation ? $t('automations.by', { name: a.automation.name ?? '' }) : '') }}</strong> {{ describe(a) }}
      </div>
      <div class="text-body-small text-medium-emphasis">{{ d(new Date(a.created_at), 'long') }}</div>
    </v-timeline-item>
  </v-timeline>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
.replies { margin-left: 40px; padding-left: 12px; border-left: 2px solid rgba(var(--v-theme-on-surface), .12); }
.pinned { border-radius: 12px; background: rgba(var(--v-theme-primary), .07); border: 1px solid rgba(var(--v-theme-primary), .25); }
</style>
