import { ref, watch } from 'vue'
import type { BoardBackground } from '@/api/types'
import { boardBackground, isLightBackground } from '@/lib/palette'

/**
 * Teñir la interfaz con el fondo del tablero abierto (como la ventana teñida del escritorio,
 * docs/personalizacion.md#fondos-de-tablero). Es una preferencia de este navegador, desactivada
 * por defecto.
 */
const KEY = 'aediles.tintBoard'
const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
export const tintEnabled = ref(stored === '1')
watch(tintEnabled, (on) => {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // Sin almacenamiento (modo privado estricto): dura lo que la pestaña
  }
})

export interface Tint {
  /** CSS del fondo: el color o degradado del tablero, o el tono medio de su imagen. */
  background: string
  /** Color del texto con contraste suficiente sobre ese fondo. */
  foreground: string
  light: boolean
}

export function boardTint(background: BoardBackground | null | undefined): Tint {
  const light = isLightBackground(background)
  return { background: boardBackground(background), foreground: light ? 'rgba(0, 0, 0, 0.87)' : '#ffffff', light }
}
