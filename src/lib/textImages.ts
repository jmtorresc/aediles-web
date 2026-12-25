import type { Attachment } from '@/api/types'

/** Imágenes dentro del texto de una tarjeta (docs/personalizacion.md#imágenes-en-el-texto). */

/** Referencia Markdown a una imagen adjunta, con su nombre sin extensión ni corchetes. */
export function imageReference(attachment: Pick<Attachment, 'id' | 'name'>): string {
  const alt = attachment.name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[[\]]/g, ' ').replace(/\s+/g, ' ').trim()
  return `![${alt}](attachment:${attachment.id})`
}

/** Las imágenes de una lista de ficheros (portapapeles o arrastre). */
export function imageFiles(files: FileList | File[] | null | undefined): File[] {
  return Array.from(files ?? []).filter((file) => file.type.startsWith('image/'))
}

/**
 * Inserta texto donde está el cursor de un `<textarea>` (o al final), en su propia línea si
 * hace falta. Devuelve el texto nuevo y dónde queda el cursor.
 */
export function insertText(current: string, text: string, start = current.length, end = start): { value: string; caret: number } {
  const before = current.slice(0, start)
  const after = current.slice(end)
  const lead = before && !before.endsWith('\n') ? '\n' : ''
  const trail = after && !after.startsWith('\n') ? '\n' : ''
  const value = `${before}${lead}${text}${trail}${after}`
  return { value, caret: before.length + lead.length + text.length }
}
