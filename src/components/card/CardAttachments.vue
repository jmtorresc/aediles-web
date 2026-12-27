<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiDeleteOutline, mdiFileOutline, mdiFlagOutline, mdiLinkVariant, mdiPaperclip } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Attachment, Card } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { uploadErrorMessage } from '@/lib/uploads'
import { useModerationStore } from '@/stores/moderation'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{ card: Card; attachments: Attachment[]; editable: boolean; admin?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const actions = useActions()
const ui = useUiStore()
const { d, t } = useI18n()
const uploading = ref(false)

const replica = useReplicaStore()
// Como en la API: lo borra quien lo subió o quien administra el tablero
const moderation = useModerationStore()
// Denunciar: los adjuntos que ha subido otra persona
const canReport = (a: Attachment) => moderation.available && a.user_id !== replica.me?.id
/** Dominio de un enlace, o nada si no es una dirección http(s). */
function linkHost(url: string | null | undefined): string {
  try {
    const parsed = new URL(url ?? '')
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.hostname : ''
  } catch {
    return ''
  }
}
const canRemove = (a: Attachment) => props.editable && (props.admin || a.user_id === replica.me?.id)

async function remove(a: Attachment): Promise<void> {
  try {
    await api(`/attachments/${a.id}`, { method: 'DELETE' })
    emit('changed')
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : t('errors.generic'))
  }
}

function toggleCover(a: Attachment): void {
  const isCover = props.card.cover?.attachment_id === a.id
  actions.updateCard(props.card, { cover: isCover ? null : { attachment_id: a.id, size: 'normal' } })
}

async function upload(files: File[] | File | null): Promise<void> {
  const list = Array.isArray(files) ? files : files ? [files] : []
  uploading.value = true
  try {
    for (const file of list) {
      const form = new FormData()
      form.append('file', file)
      await api(`/cards/${props.card.id}/attachments`, { method: 'POST', body: form })
    }
    emit('changed')
  } catch (error) {
    ui.error(uploadErrorMessage(error, t, 'file'))
  } finally {
    uploading.value = false
  }
}

defineExpose({ upload })
</script>

<template>
  <section v-if="attachments.length || uploading" class="mb-6">
    <div class="d-flex align-center mb-2">
      <v-icon :icon="mdiPaperclip" class="mr-2" size="20" />
      <h3 class="text-title-medium font-weight-bold">{{ $t('card.attachments') }}</h3>
      <v-progress-circular v-if="uploading" indeterminate size="18" class="ml-3" />
    </div>
    <div v-for="a in attachments" :key="a.id" class="d-flex align-center ga-3 mb-2 attachment">
      <a :href="a.type === 'link' ? a.url ?? '#' : a.download_url ?? '#'" target="_blank" rel="noopener noreferrer" class="thumb" :aria-label="a.name">
        <img v-if="a.thumbnail_url" :src="a.thumbnail_url" :alt="a.name" />
        <v-icon v-else :icon="a.type === 'link' ? mdiLinkVariant : mdiFileOutline" size="28" />
      </a>
      <div class="flex-grow-1 min-w-0">
        <a :href="a.type === 'link' ? a.url ?? '#' : a.download_url ?? '#'" target="_blank" rel="noopener noreferrer" class="font-weight-medium text-truncate d-block">{{ a.name }}</a>
        <div class="text-body-small text-medium-emphasis">
          <!-- El nombre de un enlace lo elige quien lo crea: se enseña adónde lleva -->
          <template v-if="a.type === 'link' && linkHost(a.url)">{{ linkHost(a.url) }} · </template>
          {{ a.created_at ? d(new Date(a.created_at), 'long') : '' }}
          <template v-if="editable && a.thumbnail_url"> · <a href="#" @click.prevent="toggleCover(a)">{{ card.cover?.attachment_id === a.id ? $t('card.removeCover') : $t('card.makeCover') }}</a></template>
        </div>
      </div>
      <v-btn
        v-if="canReport(a)" icon size="small" variant="text" :aria-label="$t('moderation.reportAttachment')" :title="$t('moderation.reportAttachment')"
        @click="moderation.reporting = { type: 'attachment', id: a.id }"
      >
        <v-icon :icon="mdiFlagOutline" />
      </v-btn>
      <v-btn v-if="canRemove(a)" icon size="small" variant="text" :aria-label="$t('common.delete')" @click="remove(a)"><v-icon :icon="mdiDeleteOutline" /></v-btn>
    </div>
  </section>
</template>

<style scoped>
.thumb { width: 72px; height: 52px; border-radius: 8px; overflow: hidden; display: grid; place-items: center; background: rgba(var(--v-theme-on-surface), .06); flex: none; }
.thumb img { width: 100%; height: 100%; object-fit: cover; }
.min-w-0 { min-width: 0; }
a { color: inherit; }
</style>
