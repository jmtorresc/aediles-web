/**
 * Atajos de teclado de la web (docs/personalizacion.md#atajos-de-teclado). Aquí está lo que no
 * depende de la página: qué orden corresponde a cada tecla, cuándo se está escribiendo (y los
 * atajos no deben actuar) y cómo moverse por las tarjetas del tablero con las flechas.
 */
export type ShortcutCommand =
  | 'search' | 'help' | 'switchBoard' | 'newCard'
  | 'up' | 'down' | 'left' | 'right'
  | 'title' | 'complete' | 'labels' | 'members' | 'dates'

/** Órdenes sobre una tarjeta (la abierta o la que tiene el foco). */
export const CARD_COMMANDS = ['title', 'complete', 'labels', 'members', 'dates'] as const
export type CardShortcut = (typeof CARD_COMMANDS)[number]
export const isCardCommand = (c: ShortcutCommand): c is CardShortcut => (CARD_COMMANDS as readonly string[]).includes(c)

export const ARROWS = ['up', 'down', 'left', 'right'] as const
export type Arrow = (typeof ARROWS)[number]
export const isArrow = (c: ShortcutCommand): c is Arrow => (ARROWS as readonly string[]).includes(c)

const KEYS: Record<string, ShortcutCommand> = {
  '/': 'search', '?': 'help', b: 'switchBoard', n: 'newCard',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  e: 'title', c: 'complete', l: 'labels', m: 'members', d: 'dates',
}

export interface KeyLike {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  isComposing?: boolean
  target?: EventTarget | null
}

/** Campos de texto y editores: mientras se escribe en ellos, las teclas son texto. */
export function isTypingTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false
  const element = target as HTMLElement
  if (element.isContentEditable) return true
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT') return true
  if (element.tagName === 'INPUT') {
    const type = (element as HTMLInputElement).type
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(type)
  }
  return !!element.closest('[contenteditable="true"], [role="textbox"], [role="combobox"], [role="searchbox"]')
}

/**
 * Orden de una pulsación, o null si no es un atajo. Ctrl+K (o ⌘K) vale siempre; las demás, solo
 * sin modificadores y cuando no se está escribiendo. Las letras, solo en minúscula: con
 * mayúsculas (Mayús) no se hace nada, para no chocar con lo que escribe la gente.
 */
export function commandFor(event: KeyLike): ShortcutCommand | null {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') return 'search'
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null
  if (isTypingTarget(event.target)) return null
  return KEYS[event.key] ?? null
}

export interface GridPosition { column: number; row: number }

/**
 * Siguiente tarjeta al moverse con las flechas por el tablero, dado cuántas tarjetas tiene cada
 * columna. Arriba y abajo, dentro de la columna (sin pasar del principio ni del final); a los
 * lados, a la columna siguiente que tenga tarjetas, a la misma altura o a su última. Sin foco,
 * cualquier flecha va a la primera tarjeta.
 */
export function moveInGrid(counts: number[], from: GridPosition | null, arrow: Arrow): GridPosition | null {
  const first = counts.findIndex((n) => n > 0)
  if (first === -1) return null
  if (!from || !(counts[from.column]! > 0)) return { column: first, row: 0 }
  const { column, row } = from
  switch (arrow) {
    case 'up': return { column, row: Math.max(0, row - 1) }
    case 'down': return { column, row: Math.min(counts[column]! - 1, row + 1) }
    default: {
      const step = arrow === 'left' ? -1 : 1
      for (let c = column + step; c >= 0 && c < counts.length; c += step) {
        if (counts[c]! > 0) return { column: c, row: Math.min(row, counts[c]! - 1) }
      }
      return from
    }
  }
}

/** Ayuda: las teclas de cada atajo, por grupos (los textos van en `shortcuts.items.*`). */
export const SHORTCUT_HELP: { group: 'general' | 'board' | 'card'; items: { id: string; keys: string[][] }[] }[] = [
  {
    group: 'general',
    items: [
      { id: 'search', keys: [['/'], ['Ctrl', 'K']] },
      { id: 'switchBoard', keys: [['b']] },
      { id: 'help', keys: [['?']] },
    ],
  },
  {
    group: 'board',
    items: [
      { id: 'newCard', keys: [['n']] },
      { id: 'move', keys: [['←'], ['↑'], ['→'], ['↓']] },
      { id: 'open', keys: [['Enter']] },
    ],
  },
  {
    group: 'card',
    items: [
      { id: 'title', keys: [['e']] },
      { id: 'complete', keys: [['c']] },
      { id: 'labels', keys: [['l']] },
      { id: 'members', keys: [['m']] },
      { id: 'dates', keys: [['d']] },
      { id: 'close', keys: [['Esc']] },
    ],
  },
]
