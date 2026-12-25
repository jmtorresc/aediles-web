import type { LabelColor } from '@/api/types'

/** Paleta común de etiquetas (docs/diseno.md#paletas-comunes), con texto oscuro (contraste AA). */
export const LABEL_COLORS: Record<LabelColor, { light: string; dark: string; pattern: string }> = {
  green: { light: '#5DBB72', dark: '#3F9A54', pattern: '▲' },
  yellow: { light: '#E8C547', dark: '#C9A52A', pattern: '●' },
  orange: { light: '#F0954F', dark: '#D27A35', pattern: '■' },
  red: { light: '#E5604F', dark: '#C84836', pattern: '◆' },
  purple: { light: '#A77BDB', dark: '#8A5FC0', pattern: '★' },
  blue: { light: '#4F8FE0', dark: '#3A74C2', pattern: '▼' },
  sky: { light: '#5BC0DE', dark: '#3EA2C0', pattern: '◐' },
  lime: { light: '#9BC74D', dark: '#7FA935', pattern: '✚' },
  pink: { light: '#E06AA9', dark: '#C24F8C', pattern: '♥' },
  gray: { light: '#97A0AF', dark: '#788293', pattern: '○' },
}

export const LABEL_COLOR_NAMES = Object.keys(LABEL_COLORS) as LabelColor[]

/** Fondos de tablero (colores y degradados suaves de la misma familia). */
export const BOARD_BACKGROUNDS: Record<string, string> = {
  blue: '#1F6FB2',
  teal: '#1B7F79',
  green: '#3A7D44',
  yellow: '#A87C12',
  orange: '#C8601E',
  red: '#B23A2B',
  purple: '#6A4C9C',
  slate: '#4A5568',
  'gradient-dawn': 'linear-gradient(135deg, #F29A6E 0%, #C2411F 100%)',
  'gradient-ocean': 'linear-gradient(135deg, #1279D0 0%, #0B3D6B 100%)',
  'gradient-forest': 'linear-gradient(135deg, #3A7D44 0%, #1B4D3E 100%)',
  'gradient-dusk': 'linear-gradient(135deg, #6A4C9C 0%, #2D1B4E 100%)',
  'gradient-aurora': 'linear-gradient(135deg, #1B7F79 0%, #6A4C9C 100%)',
  'gradient-ember': 'linear-gradient(135deg, #D24A26 0%, #7A1F12 100%)',
}

/** Lo que hace falta de un fondo de tablero para pintarlo (docs/personalizacion.md#fondos-de-tablero). */
export interface BackgroundLike {
  type?: string
  value?: string
  color?: string | null
}

const HEX = /^#[0-9a-f]{6}$/i
const IMAGE_NAME = /^[0-9a-f]{32}$/

/** ¿Es un color libre (`#rrggbb`)? */
export function isHexColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && HEX.test(value)
}

/**
 * CSS del fondo de un tablero: el de la paleta, el color libre o, para las imágenes, su tono
 * medio (lo que se pinta mientras la imagen se descarga y donde no cabe). Lo desconocido, de
 * una versión más nueva de la API, se pinta en azul.
 */
export function boardBackground(background: BackgroundLike | null | undefined): string {
  const fallback = BOARD_BACKGROUNDS.blue!
  if (!background) return fallback
  if (background.type === 'image') return isHexColor(background.color) ? background.color.toLowerCase() : fallback
  if (isHexColor(background.value)) return background.value.toLowerCase()
  return (background.value && Object.hasOwn(BOARD_BACKGROUNDS, background.value) ? BOARD_BACKGROUNDS[background.value] : undefined) ?? fallback
}

/**
 * ¿Pide texto oscuro? La paleta está pensada para texto blanco, pero un color libre o el tono
 * medio de una imagen pueden ser muy claros: por encima de esta luminancia relativa (WCAG), el
 * blanco ya no llega a 4,5:1 ni con el velo oscuro de la cabecera.
 */
export function isLightBackground(background: BackgroundLike | null | undefined): boolean {
  const hex = background?.type === 'image' ? background.color : background?.value
  if (!isHexColor(hex)) return false
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3
}

/** Nombre de la imagen de un fondo de tipo imagen, o null. */
export function backgroundImageName(background: BackgroundLike | null | undefined): string | null {
  return background?.type === 'image' && typeof background.value === 'string' && IMAGE_NAME.test(background.value) ? background.value : null
}

/** Color estable para el avatar de un usuario sin foto. */
export function avatarColor(seed: string): string {
  const palette = ['#C2411F', '#1267B3', '#3A7D44', '#6A4C9C', '#1B7F79', '#A87C12', '#B23A2B', '#4A5568']
  let hash = 0
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return palette[hash % palette.length]!
}

export function initials(name: string): string {
  // Primera y última palabra, como AdwAvatar en el escritorio
  const words = name.split(/\s+/).filter(Boolean)
  const picked = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words
  return picked.map((p) => p[0]!.toUpperCase()).join('') || '?'
}
