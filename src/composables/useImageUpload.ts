import { ref } from 'vue'
import { api } from '@/api/http'
import type { Attachment } from '@/api/types'
import { imageReference } from '@/lib/textImages'

/**
 * Imágenes dentro del texto (docs/personalizacion.md#imágenes-en-el-texto): pegar, soltar o elegir
 * una imagen la adjunta a la tarjeta y devuelve su referencia `![nombre](attachment:id)`.
 */
export function useImageUpload(cardId: () => string) {
  const uploading = ref(false)

  /** Sube las imágenes a la tarjeta y devuelve sus referencias, en orden. */
  async function upload(files: File[]): Promise<string[]> {
    uploading.value = true
    try {
      const references: string[] = []
      for (const file of files) {
        const form = new FormData()
        // Las capturas pegadas llegan como «image.png»: se les da un nombre con la fecha
        const name = file.name && file.name !== 'image.png' ? file.name : `captura-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`
        form.append('file', file, name)
        // Para el texto: no pasa a ser la portada (docs/personalizacion.md#imágenes-en-el-texto)
        form.append('inline', '1')
        const { data } = await api<{ data: Attachment }>(`/cards/${cardId()}/attachments`, { method: 'POST', body: form })
        references.push(imageReference(data))
      }
      return references
    } finally {
      uploading.value = false
    }
  }

  return { uploading, upload }
}
