import { ref } from 'vue'
import { api, ApiError } from '@/api/http'
import type { Automation, Board } from '@/api/types'

/**
 * Botones de automatización (docs/automatizaciones.md#botones): las reglas activas con
 * disparador `button`, de tarjeta o de tablero. Las ven y las pulsan los administradores y
 * miembros, con conexión. Se guardan un minuto por tablero; el diálogo de reglas las refresca
 * al cambiarlas.
 */
const rulesByBoard = ref<Record<string, Automation[]>>({})
const loadedAt = new Map<string, number>()
const loading = new Map<string, Promise<void>>()
const TTL_MS = 60_000

export type ButtonScope = 'card' | 'board'

export function canUseButtons(board: Board | null | undefined): boolean {
  return !!board && !board.closed_at && (board.my_role === 'admin' || board.my_role === 'member')
}

/** Pide las reglas del tablero si no se tienen o han caducado. */
export function loadButtons(boardId: string, force = false): Promise<void> {
  const fresh = Date.now() - (loadedAt.get(boardId) ?? 0) < TTL_MS
  if (!force && fresh && rulesByBoard.value[boardId]) return Promise.resolve()
  const pending = loading.get(boardId)
  if (pending) return pending
  const request = api<{ data: Automation[] }>(`/boards/${boardId}/automations`)
    .then(({ data }) => setRules(boardId, data))
    .catch(() => {
      // Sin permiso (observadores) o sin conexión: sin botones
      rulesByBoard.value[boardId] ??= []
    })
    .finally(() => loading.delete(boardId))
  loading.set(boardId, request)
  return request
}

/** Las reglas del tablero tal como las tiene ya quien las gestiona (diálogo de automatizaciones). */
export function setRules(boardId: string, rules: Automation[]): void {
  rulesByBoard.value[boardId] = rules
  loadedAt.set(boardId, Date.now())
}

/** Botones activos del tablero para ese ámbito. */
export function buttonsOf(boardId: string, scope: ButtonScope): Automation[] {
  return (rulesByBoard.value[boardId] ?? []).filter((r) => r.enabled && r.trigger.type === 'button' && (r.trigger.scope ?? 'card') === scope)
}

/** Pulsa un botón; devuelve en cuántas tarjetas se ha ejecutado o lanza el error de la API. */
export async function pressButton(rule: Automation, cardId?: string): Promise<number> {
  const result = await api<{ runs: number }>(`/automations/${rule.id}/press`, { method: 'POST', body: cardId ? { card_id: cardId } : {} })
  return result.runs
}

export function pressErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? Object.values(error.errors)[0]?.[0] ?? (error.message || fallback) : fallback
}
