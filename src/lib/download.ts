/**
 * Guarda un blob como fichero con el diálogo de descargas del navegador. La URL `blob:` se
 * libera en cuanto el navegador ha empezado la descarga.
 */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** Texto apto para un nombre de fichero: sin acentos, en minúsculas y con guiones. */
export function slugify(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/** Nombre del fichero exportado si el servidor no lo dice (como el de la API). */
export function exportFilename(boardName: string, format: 'json' | 'csv', date = new Date()): string {
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return `aediles-${slugify(boardName) || 'tablero'}-${day}.${format}`
}
