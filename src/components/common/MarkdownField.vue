<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiImagePlus, mdiUpload } from '@mdi/js'
import type { Attachment } from '@/api/types'
import { canBeCover } from '@/lib/covers'
import { useImageUpload } from '@/composables/useImageUpload'
import { imageFiles, imageReference, insertText } from '@/lib/textImages'
import { uploadErrorMessage } from '@/lib/uploads'
import { useUiStore } from '@/stores/ui'

/**
 * Campo de texto con Markdown de una tarjeta (descripción y comentarios): pegar o soltar una
 * imagen la adjunta a la tarjeta e inserta su referencia, y «Insertar imagen» ofrece las ya
 * adjuntas (docs/personalizacion.md#imágenes-en-el-texto). Con `cardId` vacío es un campo normal.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ modelValue: string; cardId?: string; attachments?: Attachment[]; canUpload?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; uploaded: [] }>()
const { t } = useI18n()
const ui = useUiStore()
const field = ref<{ $el: HTMLElement; focus: () => void } | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const { uploading, upload } = useImageUpload(() => props.cardId ?? '')
const images = computed(() => (props.attachments ?? []).filter(canBeCover))
const enabled = computed(() => !!props.cardId && props.canUpload !== false)

function textarea(): HTMLTextAreaElement | null {
  return field.value?.$el.querySelector('textarea') ?? null
}

async function insert(text: string): Promise<void> {
  const el = textarea()
  const { value, caret } = insertText(props.modelValue, text, el?.selectionStart ?? props.modelValue.length, el?.selectionEnd ?? props.modelValue.length)
  emit('update:modelValue', value)
  await nextTick()
  el?.focus()
  el?.setSelectionRange(caret, caret)
}

async function uploadAndInsert(files: File[]): Promise<void> {
  if (!files.length || !enabled.value) return
  try {
    const references = await upload(files)
    await insert(references.join('\n'))
    emit('uploaded')
  } catch (error) {
    ui.error(uploadErrorMessage(error, t, 'file'))
  }
}

function onPaste(event: ClipboardEvent): void {
  const files = imageFiles(event.clipboardData?.files)
  if (!files.length || !enabled.value) return
  event.preventDefault()
  void uploadAndInsert(files)
}

function onDrop(event: DragEvent): void {
  const files = imageFiles(event.dataTransfer?.files)
  if (!files.length || !enabled.value) return
  event.preventDefault()
  void uploadAndInsert(files)
}

function onFiles(event: Event): void {
  const input = event.target as HTMLInputElement
  void uploadAndInsert(imageFiles(input.files))
  input.value = ''
}

defineExpose({ focus: () => field.value?.focus() })
</script>

<template>
  <v-textarea
    ref="field" v-bind="$attrs" :model-value="modelValue" :loading="uploading" @update:model-value="emit('update:modelValue', $event)"
    @paste="onPaste" @drop="onDrop" @dragover.prevent
  >
    <template v-if="enabled" #append-inner>
      <v-menu location="bottom end">
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" icon size="x-small" variant="text" :aria-label="$t('images.insert')" :title="$t('images.insert')" class="align-self-start">
            <v-icon :icon="mdiImagePlus" />
          </v-btn>
        </template>
        <v-card width="280">
          <v-card-subtitle class="pt-3">{{ $t('images.insertHint') }}</v-card-subtitle>
          <div v-if="images.length" class="image-grid pa-3" role="list">
            <button
              v-for="a in images" :key="a.id" type="button" class="image-thumb" role="listitem" :aria-label="$t('images.insertNamed', { name: a.name })" :title="a.name"
              @click="insert(imageReference(a))"
            >
              <img :src="a.thumbnail_url ?? ''" alt="" />
            </button>
          </div>
          <v-card-actions>
            <v-btn :prepend-icon="mdiUpload" class="text-none" @click="fileInput?.click()">{{ $t('images.upload') }}</v-btn>
          </v-card-actions>
        </v-card>
      </v-menu>
    </template>
  </v-textarea>
  <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="onFiles" />
</template>

<style scoped>
.image-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.image-thumb { height: 56px; padding: 0; border: 0; border-radius: 6px; overflow: hidden; cursor: pointer; background: rgba(var(--v-theme-on-surface), .06); }
.image-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.image-thumb:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
</style>
