import { ref } from 'vue'
import { api } from '@/api/http'

/** Ilustración de la galería de fondos (docs/personalizacion.md#galería-de-fondos). */
export interface GalleryImage {
  id: string
  name: string
  color: string
  image_url: string
  thumbnail_url: string
}

const images = ref<GalleryImage[] | null>(null)
let loading: Promise<void> | null = null

/** La galería: se pide una vez por sesión (las direcciones no caducan). */
export function useGallery() {
  if (images.value === null && loading === null) {
    loading = api<{ data: GalleryImage[] }>('/board-backgrounds/gallery')
      .then(({ data }) => {
        images.value = data
      })
      .catch(() => {
        // Sin conexión: se vuelve a pedir la próxima vez
      })
      .finally(() => {
        loading = null
      })
  }
  return images
}
