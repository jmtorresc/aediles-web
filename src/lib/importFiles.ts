import type { ImportPreview, ImportResult, ImportSource } from '@/api/types'

/**
 * Importar un tablero (docs/importacion.md): la API acepta la exportación JSON de Trello, la de
 * Aediles y hojas de cálculo en CSV, comprimidas o no, y decide el formato por el contenido.
 */
export const IMPORT_ACCEPT = '.json,.gz,.csv,.tsv,.txt,application/json,application/gzip,text/csv,text/tab-separated-values'

/** Columnas del CSV que se reconocen, en el orden en que se explican (la de título es obligatoria). */
export const CSV_COLUMNS = ['title', 'list', 'description', 'labels', 'members', 'start', 'due', 'completed', 'archived'] as const

/** Recuentos que se enseñan del resumen y del informe, en este orden. */
export const IMPORT_COUNTS = ['lists', 'cards', 'checklists', 'comments', 'attachments', 'labels', 'custom_fields', 'dependencies'] as const
export type ImportCount = (typeof IMPORT_COUNTS)[number]

/** Los que traen algo (las listas y las tarjetas, siempre). */
export function countsToShow(data: Partial<Record<ImportCount, number>> | ImportPreview | ImportResult): { key: ImportCount; n: number }[] {
  const values = data as Partial<Record<ImportCount, number>>
  return IMPORT_COUNTS
    .map((key) => ({ key, n: typeof values[key] === 'number' ? values[key]! : 0 }))
    .filter(({ key, n }) => n > 0 || key === 'lists' || key === 'cards')
}

/**
 * Nombre con el que se sube: comprimido con gzip si se puede (ocupa unas diez veces menos y pasa
 * por los proxies con límite de tamaño). Si ya viene comprimido, tal cual. El nombre importa en
 * los CSV: sin su extensión es el nombre del tablero.
 */
export function uploadName(name: string, compressed: boolean): string {
  return compressed && !/\.gz$/i.test(name) ? `${name}.gz` : name
}

/** ¿Ya viene comprimido? (por el nombre; la API lo comprueba por el contenido) */
export function isGzipName(name: string): boolean {
  return /\.gz$/i.test(name)
}

export function sourceKey(source: ImportSource | string | undefined): 'trello' | 'aediles' | 'csv' {
  return source === 'aediles_json' ? 'aediles' : source === 'csv' ? 'csv' : 'trello'
}
