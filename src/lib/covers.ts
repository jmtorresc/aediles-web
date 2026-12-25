import type { Card } from '@/api/types'
import { LABEL_COLORS } from '@/lib/palette'

/**
 * Qué portada se pinta en la tarjeta del tablero (docs/personalizacion.md#portadas-con-imagen):
 * un color (siempre), o una imagen adjunta si el tablero muestra portadas (`show_covers`), en
 * tamaño normal (encima del título) o completa (de fondo de toda la tarjeta).
 */
export type TileCover =
  | { kind: 'none' }
  | { kind: 'color'; color: string }
  | { kind: 'image'; attachmentId: string; size: 'normal' | 'full' }

export function tileCover(card: Pick<Card, 'cover'>, showCovers: boolean): TileCover {
  const cover = card.cover
  if (!cover) return { kind: 'none' }
  if (cover.attachment_id) {
    return showCovers ? { kind: 'image', attachmentId: cover.attachment_id, size: cover.size === 'full' ? 'full' : 'normal' } : { kind: 'none' }
  }
  if (cover.color && LABEL_COLORS[cover.color]) return { kind: 'color', color: LABEL_COLORS[cover.color].light }
  return { kind: 'none' }
}

/** Si un adjunto es una imagen que puede ser portada (la API genera miniatura solo de las imágenes). */
export function canBeCover(attachment: { type: string; thumbnail_url?: string | null; mime?: string | null }): boolean {
  return attachment.type === 'file' && !!attachment.thumbnail_url && (attachment.mime ?? '').startsWith('image/')
}
