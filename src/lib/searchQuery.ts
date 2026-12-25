/**
 * Búsqueda con filtros en el cliente (docs/busqueda.md): el mismo análisis que la API
 * (`Api/app/Domain/SearchQuery.php`) para filtrar filas ya cargadas, como la vista de tabla, sin
 * pedir nada al servidor. Texto libre más `clave:valor` en español o inglés y `#42`.
 */

export const MAX_VALUES = 5

const KEYS: Record<string, 'label' | 'member' | 'list' | 'board' | 'due' | 'is'> = {
  etiqueta: 'label', label: 'label',
  miembro: 'member', member: 'member',
  lista: 'list', list: 'list',
  tablero: 'board', board: 'board',
  vence: 'due', due: 'due',
  es: 'is', is: 'is',
}

export type DueFilter = 'today' | 'tomorrow' | 'week' | 'month' | 'overdue' | 'none'
export type StateFilter = 'overdue' | 'completed' | 'open' | 'archived' | 'template' | 'blocked'

const DUE: Record<string, DueFilter> = {
  hoy: 'today', today: 'today',
  manana: 'tomorrow', tomorrow: 'tomorrow',
  semana: 'week', week: 'week',
  mes: 'month', month: 'month',
  vencida: 'overdue', vencidas: 'overdue', overdue: 'overdue',
  sin: 'none', ninguna: 'none', none: 'none',
}

const IS: Record<string, StateFilter> = {
  vencida: 'overdue', overdue: 'overdue',
  completada: 'completed', hecha: 'completed', complete: 'completed', completed: 'completed', done: 'completed',
  pendiente: 'open', abierta: 'open', open: 'open', incomplete: 'open',
  archivada: 'archived', archived: 'archived',
  plantilla: 'template', template: 'template',
  bloqueada: 'blocked', blocked: 'blocked',
}

/** Colores de etiqueta por su nombre en español (en inglés valen las claves). */
export const COLOR_NAMES: Record<string, string> = {
  verde: 'green', amarillo: 'yellow', naranja: 'orange', rojo: 'red', morado: 'purple',
  azul: 'blue', celeste: 'sky', lima: 'lime', rosa: 'pink', gris: 'gray',
  green: 'green', yellow: 'yellow', orange: 'orange', red: 'red', purple: 'purple',
  blue: 'blue', sky: 'sky', lime: 'lime', pink: 'pink', gray: 'gray',
}

export interface SearchQuery {
  words: string[]
  labels: string[]
  members: string[]
  lists: string[]
  boards: string[]
  due: DueFilter | null
  is: StateFilter[]
  numbers: number[]
}

/** Minúsculas y sin tildes, para comparar claves y valores. */
export function normalize(value: string): string {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

const TOKEN = /([^\s:"]+):(?:"([^"]*)"|(\S+))|"([^"]*)"|(\S+)/gu

export function parseQuery(query: string): SearchQuery {
  const q: SearchQuery = { words: [], labels: [], members: [], lists: [], boards: [], due: null, is: [], numbers: [] }
  for (const m of [...query].slice(0, 200).join('').matchAll(TOKEN)) {
    const key = m[1] ?? ''
    if (key !== '') {
      const value = (m[2] ? m[2] : (m[3] ?? '')).trim()
      if (!addFilter(q, normalize(key), value)) q.words.push(`${key} ${value}`)
      continue
    }
    const word = m[4] ? m[4] : (m[5] ?? '')
    const number = /^#(\d{1,9})$/.exec(word)
    if (number) q.numbers = [...q.numbers, Number(number[1])].slice(0, MAX_VALUES)
    else if (word !== '') q.words.push(word)
  }
  return q
}

function addFilter(q: SearchQuery, key: string, value: string): boolean {
  const type = KEYS[key]
  if (!type || value === '') return false
  const normal = normalize(value)
  if (type === 'due') {
    if (!DUE[normal]) return false
    q.due = DUE[normal]
    return true
  }
  if (type === 'is') {
    const state = IS[normal]
    if (!state) return false
    if (!q.is.includes(state)) q.is.push(state)
    return true
  }
  const field = `${type}s` as 'labels' | 'members' | 'lists' | 'boards'
  q[field] = [...q[field], value.slice(0, 120)].slice(0, MAX_VALUES)
  return true
}

export function hasFilters(q: SearchQuery): boolean {
  return q.labels.length > 0 || q.members.length > 0 || q.lists.length > 0 || q.boards.length > 0 || q.due !== null || q.is.length > 0 || q.numbers.length > 0
}

/** Lo que hace falta de una tarjeta y su entorno para comprobar los filtros. */
export interface MatchTarget {
  title: string
  description?: string | null
  number?: number | null
  due_at?: string | null
  completed_at?: string | null
  archived_at?: string | null
  is_template?: boolean
  blocked: boolean
  labels: { name: string | null; color: string }[]
  members: { name: string; username?: string; id: string }[]
  list: string | null
  board: string | null
}

/** Si una tarjeta cumple la consulta: cada palabra como prefijo de alguna del título o la descripción. */
export function matches(q: SearchQuery, target: MatchTarget, me: string | null, now: Date = new Date()): boolean {
  const startsWith = (haystack: string | null | undefined, needle: string) => normalize(haystack ?? '').startsWith(normalize(needle))
  const text = normalize(`${target.title} ${target.description ?? ''}`).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  for (const word of q.words) {
    const parts = normalize(word).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    if (!parts.every((p) => text.some((t) => t.startsWith(p)))) return false
  }
  for (const label of q.labels) {
    const color = COLOR_NAMES[normalize(label)]
    if (!target.labels.some((l) => startsWith(l.name, label) || (color !== undefined && l.color === color))) return false
  }
  for (const member of q.members) {
    const self = ['yo', 'me'].includes(normalize(member))
    const name = member.replace(/^@/, '')
    const found = target.members.some((m) => (self ? m.id === me : startsWith(m.username ?? '', name) || startsWith(m.name, name)))
    if (!found) return false
  }
  for (const list of q.lists) if (!startsWith(target.list, list)) return false
  for (const board of q.boards) if (!startsWith(target.board, board)) return false
  if (q.numbers.length && !q.numbers.includes(target.number ?? -1)) return false

  const due = target.due_at ? new Date(target.due_at) : null
  const overdue = !!due && due < now && !target.completed_at
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dayMs = 86_400_000
  switch (q.due) {
    case 'today': if (!due || startOfDay(due).getTime() !== startOfDay(now).getTime()) return false; break
    case 'tomorrow': if (!due || startOfDay(due).getTime() !== startOfDay(now).getTime() + dayMs) return false; break
    case 'week': if (!due || due < now || due.getTime() > now.getTime() + 7 * dayMs) return false; break
    case 'month': if (!due || due < now || due.getTime() > now.getTime() + 30 * dayMs) return false; break
    case 'overdue': if (!overdue) return false; break
    case 'none': if (due) return false; break
  }
  for (const state of q.is) {
    if (state === 'overdue' && !overdue) return false
    if (state === 'completed' && !target.completed_at) return false
    if (state === 'open' && target.completed_at) return false
    if (state === 'archived' && !target.archived_at) return false
    if (state === 'template' && !target.is_template) return false
    if (state === 'blocked' && !target.blocked) return false
  }
  // Las archivadas solo se ven si se piden
  if (target.archived_at && !q.is.includes('archived')) return false
  return true
}
