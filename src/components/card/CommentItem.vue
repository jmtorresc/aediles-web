<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiAccountCancelOutline, mdiEmoticonOutline, mdiPin, mdiPinOffOutline, mdiPinOutline, mdiReply } from '@mdi/js'
import type { Attachment, Comment } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { useModerationStore } from '@/stores/moderation'
import { useReplicaStore } from '@/stores/replica'
import MarkdownView from '@/components/common/MarkdownView.vue'
import MarkdownField from '@/components/common/MarkdownField.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import PersonMenu from '@/components/moderation/PersonMenu.vue'

/**
 * Un comentario: autor, texto, reacciones y sus acciones (responder, fijar, editar, borrar; en los
 * ajenos, denunciar y bloquear). Los de una persona bloqueada salen plegados hasta pulsar «Mostrar».
 */
const props = defineProps<{
  comment: Comment; boardId: string | null; images: string[]; attachments?: Attachment[]
  canComment: boolean; canPin: boolean; reply?: boolean; small?: boolean
}>()
const emit = defineEmits<{ reply: []; uploaded: [] }>()
const replica = useReplicaStore()
const actions = useActions()
const { d } = useI18n()
const editing = ref(false)
const editDraft = ref('')
const EMOJIS = ['👍', '🎉', '❤️', '👀', '✅', '😄']
const mine = computed(() => props.comment.user?.id === replica.me?.id)
const moderation = useModerationStore()
// Plegado si su autor está bloqueado; «Mostrar» lo despliega solo esta vez (no se recuerda)
const revealed = ref(false)
const folded = computed(() => !revealed.value && moderation.isBlocked(props.comment.user?.id))
watch(() => moderation.isBlocked(props.comment.user?.id), (blocked) => {
  if (blocked) revealed.value = false
})

function saveEdit(): void {
  if (editDraft.value.trim() && editDraft.value !== props.comment.body) actions.editComment(props.comment, editDraft.value.trim())
  editing.value = false
}

function toggleReaction(emoji: string): void {
  const reacted = props.comment.reactions.find((r) => r.emoji === emoji)?.user_ids.includes(replica.me?.id ?? '') ?? false
  actions.react(props.comment, emoji, !reacted)
}
</script>

<template>
  <div v-if="folded" class="d-flex align-center ga-2" :data-comment-id="comment.id">
    <v-avatar :size="small ? 26 : 32" class="folded-avatar" aria-hidden="true"><v-icon :icon="mdiAccountCancelOutline" :size="small ? 16 : 18" class="text-medium-emphasis" /></v-avatar>
    <v-sheet rounded="lg" class="comment folded d-flex align-center flex-grow-1 min-w-0 pl-3 pr-1">
      <span class="text-body-medium text-medium-emphasis flex-grow-1">{{ $t('moderation.blockedComment') }}</span>
      <v-btn size="small" variant="text" color="primary" class="text-none" @click="revealed = true">{{ $t('moderation.show') }}</v-btn>
    </v-sheet>
  </div>
  <div v-else class="d-flex ga-2" :data-comment-id="comment.id">
    <UserAvatar :user="comment.user" :size="small ? 26 : 32" />
    <div class="flex-grow-1 min-w-0">
      <div class="text-body-medium">
        <strong>{{ comment.user?.name }}</strong>
        <span class="text-body-small text-medium-emphasis ml-2">{{ comment.created_at ? d(new Date(comment.created_at), 'long') : '' }}<template v-if="comment.edited_at"> · {{ $t('card.edited') }}</template></span>
        <v-icon v-if="comment.pinned_at" :icon="mdiPin" size="14" color="primary" class="ml-1" :title="$t('comments.pinned')" :aria-label="$t('comments.pinned')" />
      </div>
      <div v-if="editing">
        <MarkdownField
          v-model="editDraft" :card-id="comment.card_id" :attachments="attachments" rows="1" auto-grow hide-details density="compact" maxlength="16384"
          @keydown.ctrl.enter="saveEdit" @keydown.esc="editing = false" @uploaded="emit('uploaded')"
        />
        <div class="d-flex ga-2 mt-1">
          <v-btn size="small" color="primary" variant="flat" @click="saveEdit">{{ $t('common.save') }}</v-btn>
          <v-btn size="small" variant="text" @click="editing = false">{{ $t('common.cancel') }}</v-btn>
        </div>
      </div>
      <v-sheet v-else rounded="lg" class="comment pa-2 mt-1"><MarkdownView :source="comment.body" :board-id="boardId" :card-id="comment.card_id" :images="images" /></v-sheet>
      <div class="d-flex align-center flex-wrap ga-1 mt-1">
        <v-chip
          v-for="r in comment.reactions" :key="r.emoji" size="small" :variant="r.user_ids.includes(replica.me?.id ?? '') ? 'flat' : 'outlined'"
          :color="r.user_ids.includes(replica.me?.id ?? '') ? 'secondary' : undefined" @click="canComment && toggleReaction(r.emoji)"
        >
          {{ r.emoji }} {{ r.count }}
        </v-chip>
        <v-menu v-if="canComment">
          <template #activator="{ props: menu }">
            <v-btn v-bind="menu" icon size="x-small" variant="text" :aria-label="$t('comments.react')"><v-icon :icon="mdiEmoticonOutline" /></v-btn>
          </template>
          <v-sheet class="d-flex pa-1">
            <v-btn v-for="e in EMOJIS" :key="e" variant="text" size="small" min-width="36" @click="toggleReaction(e)">{{ e }}</v-btn>
          </v-sheet>
        </v-menu>
        <v-btn v-if="canComment && reply" size="x-small" variant="text" class="text-none" :prepend-icon="mdiReply" @click="emit('reply')">{{ $t('comments.reply') }}</v-btn>
        <v-btn
          v-if="canPin" size="x-small" variant="text" class="text-none" :prepend-icon="comment.pinned_at ? mdiPinOffOutline : mdiPinOutline"
          @click="actions.pinComment(comment, !comment.pinned_at)"
        >
          {{ comment.pinned_at ? $t('comments.unpin') : $t('comments.pin') }}
        </v-btn>
        <template v-if="mine">
          <a href="#" class="text-body-small ml-1" @click.prevent="editing = true; editDraft = comment.body">{{ $t('common.edit') }}</a>
          <a href="#" class="text-body-small ml-2" @click.prevent="actions.deleteComment(comment)">{{ $t('common.delete') }}</a>
        </template>
        <PersonMenu v-else-if="comment.user" :person="comment.user" :subject="{ type: 'comment', id: comment.id }" size="x-small" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.comment { background: rgba(var(--v-theme-on-surface), .05); overflow-wrap: anywhere; }
.min-w-0 { min-width: 0; }
.folded { min-height: 36px; }
.folded-avatar { background: rgba(var(--v-theme-on-surface), .08); }
a { color: rgb(var(--v-theme-primary)); }
</style>
