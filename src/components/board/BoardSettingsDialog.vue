<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiCheck, mdiImageOutline } from '@mdi/js'
import { api } from '@/api/http'
import type { Board, BoardVisibility } from '@/api/types'
import { BOARD_BACKGROUNDS, backgroundImageName, isHexColor } from '@/lib/palette'
import { MAX_BACKGROUND_BYTES, uploadErrorMessage } from '@/lib/uploads'
import { useActions } from '@/composables/useActions'
import { boardBackgroundStyle } from '@/composables/useBoardBackground'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import CustomColorButton from './CustomColorButton.vue'
import { useGallery, type GalleryImage } from '@/composables/useGallery'

const props = defineProps<{ modelValue: boolean; board: Board }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const ui = useUiStore()
const actions = useActions()
const { t } = useI18n()
const description = ref('')
const settings = ref<Record<string, boolean>>({})
const isTemplate = ref(false)
watch(() => props.modelValue, (open) => {
  if (open) {
    description.value = props.board.description ?? ''
    settings.value = { ...props.board.settings }
    isTemplate.value = props.board.is_template
    imageError.value = null
  }
})

const imageInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const imageError = ref<string | null>(null)
const hasImage = computed(() => backgroundImageName(props.board.background) !== null)
const customColor = computed(() => (props.board.background.type === 'color' && isHexColor(props.board.background.value) ? props.board.background.value : null))

/** Clave de la paleta o color libre: quitar la imagen es elegir un color. */
function setBackground(value: string): void {
  imageError.value = null
  actions.updateBoard(props.board, { background: { type: value.startsWith('gradient') ? 'gradient' : 'color', value } })
}

/** Imagen propia (docs/personalizacion.md#fondos-de-tablero): solo con conexión. */
async function uploadImage(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  imageError.value = null
  if (file.size > MAX_BACKGROUND_BYTES) {
    imageError.value = t('board.imageTooBig')
    return
  }
  uploading.value = true
  try {
    const body = new FormData()
    body.append('image', file)
    const { data } = await api<{ data: Board }>(`/boards/${props.board.id}/background`, { method: 'POST', body })
    replica.put(replica.boards, data, true)
  } catch (error) {
    imageError.value = uploadErrorMessage(error, t, 'image')
  } finally {
    uploading.value = false
  }
}

// Galería de ilustraciones incluidas en el servidor: se copian como una imagen subida
const gallery = useGallery()
const applying = ref<string | null>(null)
async function applyGallery(image: GalleryImage): Promise<void> {
  imageError.value = null
  applying.value = image.id
  try {
    const { data } = await api<{ data: Board }>(`/boards/${props.board.id}/background`, { method: 'POST', body: { gallery: image.id } })
    replica.put(replica.boards, data, true)
  } catch (error) {
    imageError.value = uploadErrorMessage(error, t, 'gallery')
  } finally {
    applying.value = null
  }
}

async function save(changes: { visibility?: BoardVisibility; settings?: Record<string, boolean>; is_template?: boolean }): Promise<void> {
  const { data } = await api<{ data: Board }>(`/boards/${props.board.id}`, { method: 'PATCH', body: changes })
  replica.put(replica.boards, data, true)
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="560" :aria-label="$t('board.settings')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('board.settings')">
      <v-card-text>
        <v-textarea
          v-model="description" :label="$t('common.description')" rows="2" auto-grow maxlength="2000"
          @blur="description !== (board.description ?? '') && actions.updateBoard(board, { description: description || null })"
        />
        <p class="text-body-medium mb-2">{{ $t('board.background') }}</p>
        <div class="preview mb-3" :style="boardBackgroundStyle(board, 'thumbnail')" aria-hidden="true">
          <div v-for="h in [40, 26, 52]" :key="h" class="preview-list" :style="{ height: `${h}px` }"></div>
        </div>
        <div class="swatches mb-3">
          <button
            v-for="(value, key) in BOARD_BACKGROUNDS" :key="key" type="button" class="swatch" :aria-label="$t(`backgrounds.${key}`)"
            :aria-pressed="board.background.type !== 'image' && board.background.value === key" :style="{ background: value }" @click="setBackground(String(key))"
          >
            <v-icon v-if="board.background.type !== 'image' && board.background.value === key" :icon="mdiCheck" color="white" size="18" />
          </button>
        </div>
        <template v-if="gallery?.length">
          <p class="text-body-small text-medium-emphasis mb-2">{{ $t('board.gallery') }}</p>
          <div class="gallery mb-3" role="group" :aria-label="$t('board.gallery')">
            <button
              v-for="image in gallery" :key="image.id" type="button" class="gallery-item" :aria-label="image.name" :title="image.name"
              :disabled="!ui.online || applying !== null" :style="{ backgroundColor: image.color, backgroundImage: `url(&quot;${image.thumbnail_url}&quot;)` }"
              @click="applyGallery(image)"
            >
              <v-progress-circular v-if="applying === image.id" indeterminate size="20" width="2" color="white" />
            </button>
          </div>
        </template>
        <div class="d-flex flex-wrap ga-2 mb-2">
          <CustomColorButton :selected="customColor" @pick="setBackground" />
          <v-btn
            variant="tonal" class="text-none" :prepend-icon="mdiImageOutline" :loading="uploading" :disabled="!ui.online" :aria-pressed="hasImage"
            @click="imageInput?.click()"
          >
            {{ hasImage ? $t('board.changeImage') : $t('board.image') }}
          </v-btn>
          <input ref="imageInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden @change="uploadImage" />
        </div>
        <p class="text-body-small text-medium-emphasis mb-3">{{ hasImage ? $t('board.imageHint') : $t('board.imageFormats') }}</p>
        <v-alert v-if="imageError" type="error" variant="tonal" density="compact" class="mb-3">{{ imageError }}</v-alert>
        <v-select
          :model-value="board.visibility" :label="$t('workspace.visibility')"
          :items="(['private', 'workspace', 'public'] as const).map((v) => ({ value: v, title: $t(`visibility.${v}`), subtitle: $t(`visibility.${v}Hint`) }))"
          item-props @update:model-value="(v) => save({ visibility: v as BoardVisibility })"
        />
        <v-switch
          v-for="key in ['observers_can_comment', 'members_can_invite', 'show_covers']" :key="key" v-model="settings[key]" color="primary" hide-details density="compact"
          :label="$t(`board.${key.replace(/_(\w)/g, (_, c) => c.toUpperCase())}`)" @update:model-value="save({ settings: { [key]: !!$event } })"
        />
        <v-switch
          v-model="isTemplate" color="primary" density="compact" :label="$t('template.boardSwitch')" :hint="$t('template.boardSwitchHint')"
          persistent-hint @update:model-value="save({ is_template: !!$event })"
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.preview { display: flex; gap: 6px; padding: 10px; border-radius: 12px; height: 84px; align-items: flex-start; }
.preview-list { width: 44px; border-radius: 6px; background: rgba(255, 255, 255, .85); }
.swatches { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
.swatch { height: 34px; border-radius: 8px; border: 0; cursor: pointer; display: grid; place-items: center; }
.swatch:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.gallery { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
.gallery-item { aspect-ratio: 16 / 10; border-radius: 8px; border: 0; cursor: pointer; background-size: cover; background-position: center; display: grid; place-items: center; }
.gallery-item:disabled { cursor: default; opacity: .7; }
.gallery-item:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
</style>
