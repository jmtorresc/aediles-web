<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { mdiHistory, mdiTextLong } from '@mdi/js'
import type { Attachment, Card } from '@/api/types'
import { canBeCover } from '@/lib/covers'
import { useActions } from '@/composables/useActions'
import MarkdownView from '@/components/common/MarkdownView.vue'
import MarkdownField from '@/components/common/MarkdownField.vue'
import { usePresenceStore } from '@/stores/presence'
import { useUiStore } from '@/stores/ui'
import DescriptionHistoryDialog from './DescriptionHistoryDialog.vue'

const props = defineProps<{ card: Card; editable: boolean; attachments?: Attachment[] }>()
const emit = defineEmits<{ uploaded: [] }>()
const actions = useActions()
const ui = useUiStore()
const editing = ref(false)
const draft = ref('')
const area = ref<{ focus: () => void } | null>(null)
const history = ref(false)
// Imágenes de la tarjeta que se pueden mostrar en el texto (docs/personalizacion.md#imágenes-en-el-texto)
const images = computed(() => (props.attachments ?? []).filter(canBeCover).map((a) => a.id))

// Mientras se edita, los demás lo ven en la tarjeta (docs/sincronizacion.md#presencia)
const presence = usePresenceStore()
watch(editing, (on) => presence.setEditing(on ? 'description' : null))
onBeforeUnmount(() => {
  if (editing.value) presence.setEditing(null)
})

async function start(): Promise<void> {
  if (!props.editable) return
  draft.value = props.card.description ?? ''
  editing.value = true
  await nextTick()
  area.value?.focus()
}

function save(): void {
  const value = draft.value.trim()
  if (value !== (props.card.description ?? '')) actions.updateCard(props.card, { description: value || null })
  editing.value = false
}
</script>

<template>
  <section>
    <div class="d-flex align-center mb-2 ga-2">
      <v-icon :icon="mdiTextLong" class="mr-0" size="20" />
      <h3 class="text-title-medium font-weight-bold">{{ $t('card.description') }}</h3>
      <v-spacer />
      <v-btn
        v-if="card.description || card.description_version > 0" size="small" variant="text" class="text-none" :prepend-icon="mdiHistory" :disabled="!ui.online"
        :title="ui.online ? undefined : $t('history.offline')" @click="history = true"
      >
        {{ $t('history.open') }}
      </v-btn>
      <v-btn v-if="editable && !editing && card.description" size="small" variant="tonal" class="text-none" @click="start">{{ $t('card.editDescription') }}</v-btn>
    </div>
    <div v-if="editing">
      <MarkdownField
        ref="area" v-model="draft" :card-id="card.id" :attachments="attachments" :can-upload="ui.online"
        :placeholder="$t('card.descriptionPlaceholder')" auto-grow rows="5" maxlength="32768" hide-details
        @keydown.ctrl.enter="save" @keydown.esc="editing = false" @uploaded="emit('uploaded')"
      />
      <div class="d-flex ga-2 mt-2">
        <v-btn color="primary" variant="flat" size="small" @click="save">{{ $t('common.save') }}</v-btn>
        <v-btn size="small" variant="text" @click="editing = false">{{ $t('common.cancel') }}</v-btn>
      </div>
    </div>
    <MarkdownView v-else-if="card.description" :source="card.description" :board-id="card.board_id" :card-id="card.id" :images="images" class="description" @dblclick="start" />
    <button v-else-if="editable" type="button" class="placeholder" @click="start">{{ $t('card.descriptionPlaceholder') }}</button>
    <DescriptionHistoryDialog v-if="history" v-model="history" :card="card" :editable="editable" />
  </section>
</template>

<style scoped>
.placeholder {
  width: 100%; min-height: 64px; text-align: left; padding: 10px 12px; border-radius: 10px; border: 0; cursor: text; font: inherit;
  background: rgba(var(--v-theme-on-surface), .05); color: rgba(var(--v-theme-on-surface), .6);
}
.description { overflow-wrap: anywhere; }
</style>
