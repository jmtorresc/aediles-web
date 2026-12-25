<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { renderMarkdown } from '@/lib/markdown'
import { inlineImageUrl } from '@/composables/useInlineImages'

/**
 * Único sitio con v-html: el contenido ya está saneado con DOMPurify (src/lib/markdown.ts). Con
 * `boardId`, `#42` enlaza a la tarjeta con ese número en el tablero y se abre aquí mismo. Con
 * `cardId` e `images`, `![texto](attachment:id)` muestra esa imagen adjunta de la tarjeta.
 */
const props = defineProps<{ source: string; boardId?: string | null; cardId?: string; images?: string[] }>()
const router = useRouter()
const html = computed(() => renderMarkdown(props.source, {
  ...(props.boardId
    ? { cardHref: (number: number) => router.resolve({ name: 'board-number', params: { boardId: props.boardId!, number: String(number) } }).href }
    : {}),
  ...(props.cardId && props.images?.length
    ? { images: props.images, imageUrl: (id: string) => inlineImageUrl(props.cardId!, id) }
    : {}),
}))

function onClick(event: MouseEvent): void {
  const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[data-card-number]')
  if (!link || !props.boardId || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return
  event.preventDefault()
  void router.push({ name: 'board-number', params: { boardId: props.boardId, number: link.dataset.cardNumber ?? '' } })
}
</script>

<template>
  <div class="markdown" @click="onClick" v-html="html"></div>
</template>

<style scoped>
/* Imágenes adjuntas en el texto: a lo ancho como mucho, con un hueco mientras llegan */
.markdown :deep(img[data-attachment-id]) {
  display: block; max-width: 100%; max-height: 480px; margin: 8px 0; border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), .06);
}
.markdown :deep(img[data-attachment-id]:not([src])) { width: 240px; height: 140px; }
</style>
