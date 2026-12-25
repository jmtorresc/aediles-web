import type { AutomationStep } from '@/api/types'

/**
 * Catálogo de las automatizaciones (docs/automatizaciones.md): los disparadores, condiciones y
 * acciones que admite el esquema cerrado de la API, con sus parámetros. El editor se monta a
 * partir de aquí; la API vuelve a validar todo al guardar.
 */
export type StepKind = 'trigger' | 'condition' | 'action'

export type ParamKind =
  | 'list' | 'label' | 'user' | 'field' | 'fieldValue' | 'minutes' | 'every' | 'time'
  | 'weekday' | 'monthDay' | 'position' | 'days' | 'title' | 'items' | 'text' | 'scope'

export interface Param {
  key: string
  kind: ParamKind
  /** Si se puede dejar vacío (cualquier lista, etiqueta o persona). */
  optional?: boolean
}

export const TRIGGER_TYPES = [
  'card.created', 'card.moved', 'card.completed', 'card.label_added', 'card.member_added',
  'checklist.completed', 'due.approaching', 'schedule', 'button', 'card.unblocked',
] as const

export const CONDITION_TYPES = [
  'in_list', 'has_label', 'lacks_label', 'has_member', 'lacks_member', 'completed', 'not_completed', 'overdue', 'field_equals',
] as const

export const ACTION_TYPES = [
  'move', 'copy', 'add_label', 'remove_label', 'add_member', 'remove_member', 'complete', 'uncomplete',
  'set_due', 'remove_due', 'add_checklist', 'comment', 'archive',
] as const

export const MAX_CONDITIONS = 10
export const MAX_ACTIONS = 10
export const MAX_RULES = 50

const PARAMS: Record<StepKind, Record<string, Param[]>> = {
  trigger: {
    'card.created': [{ key: 'list_id', kind: 'list', optional: true }],
    'card.moved': [{ key: 'list_id', kind: 'list', optional: true }],
    'card.label_added': [{ key: 'label_id', kind: 'label', optional: true }],
    'card.member_added': [{ key: 'user_id', kind: 'user', optional: true }],
    'due.approaching': [{ key: 'minutes', kind: 'minutes' }],
    schedule: [
      { key: 'every', kind: 'every' }, { key: 'weekday', kind: 'weekday' }, { key: 'day', kind: 'monthDay' },
      { key: 'time', kind: 'time' }, { key: 'list_id', kind: 'list' },
    ],
    // Botón (docs/automatizaciones.md#botones): en cada tarjeta, o en el tablero para las de una lista
    button: [{ key: 'scope', kind: 'scope' }, { key: 'list_id', kind: 'list' }],
  },
  condition: {
    in_list: [{ key: 'list_id', kind: 'list' }],
    has_label: [{ key: 'label_id', kind: 'label' }],
    lacks_label: [{ key: 'label_id', kind: 'label' }],
    has_member: [{ key: 'user_id', kind: 'user' }],
    lacks_member: [{ key: 'user_id', kind: 'user' }],
    field_equals: [{ key: 'field_id', kind: 'field' }, { key: 'value', kind: 'fieldValue' }],
  },
  action: {
    move: [{ key: 'list_id', kind: 'list' }, { key: 'position', kind: 'position' }],
    copy: [{ key: 'list_id', kind: 'list' }],
    add_label: [{ key: 'label_id', kind: 'label' }],
    remove_label: [{ key: 'label_id', kind: 'label' }],
    add_member: [{ key: 'user_id', kind: 'user' }],
    remove_member: [{ key: 'user_id', kind: 'user' }],
    set_due: [{ key: 'days', kind: 'days' }, { key: 'time', kind: 'time' }],
    add_checklist: [{ key: 'title', kind: 'title' }, { key: 'items', kind: 'items' }],
    comment: [{ key: 'text', kind: 'text' }],
  },
}

/** Parámetros que se ven para un paso (en las programadas, según la frecuencia). */
export function paramsOf(kind: StepKind, step: AutomationStep): Param[] {
  const params = PARAMS[kind][step.type] ?? []
  if (kind === 'trigger' && step.type === 'schedule') {
    return params.filter((p) => (p.kind !== 'weekday' || step.every === 'week') && (p.kind !== 'monthDay' || step.every === 'month'))
  }
  if (kind === 'trigger' && step.type === 'button') {
    return params.filter((p) => p.kind !== 'list' || step.scope === 'board')
  }
  return params
}

/** Un paso nuevo de ese tipo, con valores de partida razonables. */
export function newStep(kind: StepKind, type: string): AutomationStep {
  const step: AutomationStep = { type }
  for (const p of PARAMS[kind][type] ?? []) {
    const initial = ({
      minutes: 1440, every: 'day', time: '09:00', weekday: 1, monthDay: 1, position: 'bottom', days: 1, items: [], scope: 'card',
    } as Partial<Record<ParamKind, unknown>>)[p.kind]
    step[p.key] = initial ?? null
  }
  return step
}

/** Si a un paso le falta algún parámetro obligatorio. */
export function isStepComplete(kind: StepKind, step: AutomationStep): boolean {
  return paramsOf(kind, step).every((p) => {
    if (p.optional || p.kind === 'items' || p.kind === 'fieldValue') return true
    const value = step[p.key]
    return typeof value === 'string' ? value.trim() !== '' : value !== null && value !== undefined
  })
}

/**
 * Lo que se envía a la API: solo los parámetros del tipo (sin los de otros tipos que quedaran
 * al cambiarlo) y sin los opcionales vacíos.
 */
export function cleanStep(kind: StepKind, step: AutomationStep): AutomationStep {
  const out: AutomationStep = { type: step.type }
  for (const p of paramsOf(kind, step)) {
    const value = step[p.key]
    if (p.optional && (value === null || value === undefined || value === '')) continue
    out[p.key] = p.kind === 'items' ? (value as string[]).map((t) => t.trim()).filter(Boolean) : value
  }
  return out
}

/** Minutos ↔ cantidad y unidad (minutos, horas o días), para el disparador por vencimiento. */
export type TimeUnit = 'minutes' | 'hours' | 'days'
const UNIT_MINUTES: Record<TimeUnit, number> = { minutes: 1, hours: 60, days: 1440 }

export function splitMinutes(minutes: number): { amount: number; unit: TimeUnit } {
  if (minutes > 0 && minutes % 1440 === 0) return { amount: minutes / 1440, unit: 'days' }
  if (minutes > 0 && minutes % 60 === 0) return { amount: minutes / 60, unit: 'hours' }
  return { amount: minutes, unit: 'minutes' }
}

export function joinMinutes(amount: number, unit: TimeUnit): number {
  return Math.round(amount) * UNIT_MINUTES[unit]
}

/** Variables fijas de los comentarios. */
export const COMMENT_VARIABLES = ['{card.title}', '{user.name}', '{date}'] as const
