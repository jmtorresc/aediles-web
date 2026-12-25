import { mdiCalendarOutline, mdiCheckboxMarkedOutline, mdiFormatListBulleted, mdiFormTextbox, mdiNumeric } from '@mdi/js'
import type { Card, CustomField, CustomFieldType, CustomFieldValue } from '@/api/types'

/*
 * Campos personalizados (docs/personalizacion.md): lectura, presentación y lectura de lo que
 * escribe el usuario. La API valida de nuevo cada valor.
 */

export const MAX_TEXT = 1000

export const FIELD_TYPES: CustomFieldType[] = ['text', 'number', 'date', 'checkbox', 'list']

export const FIELD_ICONS: Record<CustomFieldType, string> = {
  text: mdiFormTextbox, number: mdiNumeric, date: mdiCalendarOutline, checkbox: mdiCheckboxMarkedOutline, list: mdiFormatListBulleted,
}

export function valueOf(card: Pick<Card, 'custom_fields'>, fieldId: string): CustomFieldValue | null {
  return card.custom_fields.find((f) => f.field_id === fieldId)?.value ?? null
}

/** Campos con valor que se ven en el frontal, en el orden del tablero. */
export function frontFields(card: Pick<Card, 'custom_fields'>, fields: CustomField[]): { field: CustomField; value: CustomFieldValue }[] {
  return fields
    .filter((f) => f.show_on_front)
    .map((field) => ({ field, value: valueOf(card, field.id) }))
    .filter((f): f is { field: CustomField; value: CustomFieldValue } => f.value !== null)
}

/**
 * Número escrito por el usuario en su idioma («1.234,5» en español, «1,234.5» en inglés).
 * Devuelve null si no es un número.
 */
export function parseNumber(input: string, locale: string): number | null {
  const text = input.trim()
  if (!text) return null
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6)
  const group = parts.find((p) => p.type === 'group')?.value ?? ','
  const decimal = parts.find((p) => p.type === 'decimal')?.value ?? '.'
  // Espacios de agrupación (incluidos los finos) y el separador de miles del idioma
  const normalized = text.replace(/[\s  ]/g, '').split(group).join('').replace(decimal, '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalized)) return null
  const value = Number(normalized)
  return Number.isFinite(value) && Math.abs(value) <= 1e15 ? value : null
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 10 }).format(value)
}

/**
 * Texto de un valor. Las fechas se dan con `formatDate` (vue-i18n) para respetar los formatos
 * de la aplicación.
 */
export function formatValue(field: CustomField, value: CustomFieldValue, locale: string, formatDate: (date: Date) => string): string {
  switch (field.type) {
    case 'number': return typeof value === 'number' ? formatNumber(value, locale) : String(value)
    case 'date': return formatDate(new Date(String(value)))
    case 'checkbox': return field.name
    case 'list': return field.options.find((o) => o.id === value)?.name ?? ''
    default: return String(value)
  }
}
