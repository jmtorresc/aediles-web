import { defineStore } from 'pinia'
import { ref, toRaw } from 'vue'
import { api, ApiError, isTermsRequired } from '@/api/http'
import { i18n } from '@/plugins/i18n'
import { uuid7 } from '@/lib/uuid'
import type { ChangeItem } from '@/api/types'
import { useReplicaStore } from './replica'
import { useUiStore } from './ui'

/**
 * Cola de operaciones (docs/sincronizacion.md): cada cambio se aplica al momento en la réplica
 * (optimista), se envía por /sync/ops en orden y, si el servidor lo rechaza, se revierte al
 * estado que devuelve el servidor. Ante fallos de red se reintenta con espera creciente. Si el
 * servidor pide aceptar antes los términos de uso (403 «terms_required»), la cola se conserva.
 *
 * Mientras una entidad tiene operaciones pendientes, los cambios que llegan del servidor para
 * ella (tiempo real o /sync, incluido el eco de los propios) se aplazan: aplicarlos pisaría la
 * edición local. Al confirmarse la última operación se aplica el más reciente si es más nuevo.
 */
type EntityName = 'board' | 'list' | 'card' | 'label' | 'custom_field' | 'checklist' | 'checklist_item' | 'comment'

interface PendingOp {
  op_id: string
  type: string
  entity_id?: string
  data: Record<string, unknown>
  entity: EntityName
  target: string
  before: unknown
  /** Veces que el servidor ha respondido «error» a esta operación. */
  attempts?: number
}

/** Tras tantos errores del servidor con la misma operación, se da por rechazada. */
const MAX_ATTEMPTS = 5

interface OpResult {
  op_id: string
  status: 'applied' | 'duplicate' | 'rejected' | 'error'
  entity?: Record<string, unknown> | null
  error?: { code: string; message: string }
  conflict?: boolean
}

/**
 * Operaciones por petición: la API admite 200 (SyncController::MAX_OPS); con lotes más pequeños,
 * una acción sobre muchas tarjetas (ordenar o archivar una lista) se confirma por partes.
 */
export const BATCH_SIZE = 50

const ENTITY_DICTS = {
  board: 'boards', list: 'lists', card: 'cards', label: 'labels', custom_field: 'customFields', checklist: 'checklists', checklist_item: 'checklistItems',
} as const

export const useOpsStore = defineStore('ops', () => {
  const queue = ref<PendingOp[]>([])
  const sending = ref(false)
  const deferred = new Map<string, ChangeItem>()
  let retryDelay = 1000
  let batchSize = BATCH_SIZE
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  /**
   * Encola una operación. `target` es el id de la entidad afectada (la nueva, al crear) y
   * `optimistic` aplica el cambio en la réplica antes de enviarlo.
   */
  function run(type: string, options: { entityId?: string; data?: Record<string, unknown>; target?: string; optimistic?: () => void }): string {
    const replica = useReplicaStore()
    const entity = type.split('.')[0] as EntityName
    const target = options.target ?? options.entityId ?? (options.data?.id as string)
    const dict = entity in ENTITY_DICTS ? replica[ENTITY_DICTS[entity as keyof typeof ENTITY_DICTS]] as Record<string, unknown> : null
    // Copia del estado previo para revertir. Por JSON (las entidades lo son): structuredClone no
    // admite proxies reactivos, y tras un cambio optimista anterior las listas de dentro lo son
    const current = dict && target ? toRaw(dict[target] ?? null) : null
    const before = current === null ? null : JSON.parse(JSON.stringify(current)) as unknown
    options.optimistic?.()
    queue.value.push({ op_id: uuid7(), type, entity_id: options.entityId, data: options.data ?? {}, entity, target, before })
    void flush()
    return target
  }

  function isPending(entity: string, id: string): boolean {
    return queue.value.some((op) => op.entity === entity && op.target === id)
  }

  /** Aplaza un cambio del servidor si la entidad tiene operaciones pendientes. */
  function defer(item: ChangeItem): boolean {
    if (item.op !== 'upsert' || !item.data || !isPending(item.entity, item.id)) return false
    const key = `${item.entity}|${item.id}`
    const previous = deferred.get(key)
    if (!previous || ((item.data.version as number) ?? 0) >= ((previous.data?.version as number) ?? 0)) deferred.set(key, item)
    return true
  }

  function releaseDeferred(entity: string, id: string): void {
    const key = `${entity}|${id}`
    const item = deferred.get(key)
    if (!item || isPending(entity, id)) return
    deferred.delete(key)
    useReplicaStore().applyChange(item)
  }

  async function flush(): Promise<void> {
    if (sending.value || queue.value.length === 0) return
    sending.value = true
    const ui = useUiStore()
    const batch = queue.value.slice(0, batchSize)
    let wait = false
    let held = false
    try {
      const response = await api<{ results: OpResult[] }>('/sync/ops', {
        method: 'POST',
        body: { ops: batch.map(({ op_id, type, entity_id, data }) => ({ op_id, type, entity_id, data })) },
      })
      queue.value.splice(0, batch.length)
      ui.online = true
      // Tras un lote que no cabía, el tamaño reducido vale hasta vaciar la cola
      if (queue.value.length === 0) batchSize = BATCH_SIZE
      response.results.forEach((result, index) => settle(batch[index]!, result))
      // Las que han dado error en el servidor vuelven a la cola: se espera antes de repetirlas
      wait = response.results.some((result) => result.status === 'error')
      if (!wait) retryDelay = 1000
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0
      if (status === 413 && batch.length > 1) {
        // El lote no cabe: se envía en trozos más pequeños
        batchSize = Math.ceil(batch.length / 2)
      } else if (isTermsRequired(error)) {
        // Faltan por aceptar los términos de uso: las operaciones valen, así que se quedan en la cola
        // (y lo hecho, en pantalla) hasta que se acepten; entonces la puerta de términos la reanuda
        ui.online = true
        held = true
      } else if (status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
        // El servidor no lo va a aceptar por mucho que se repita: se deshace y se avisa, en vez de
        // dejar la cola atascada para siempre
        queue.value.splice(0, batch.length)
        const message = error instanceof ApiError ? error.message : undefined
        // Del último al primero: queda el estado anterior a la más antigua
        for (const op of [...batch].reverse()) settle(op, { op_id: op.op_id, status: 'rejected' }, true)
        ui.error(message || i18n.global.t('sync.rejected'))
      } else {
        // Sin red o servidor caído: se conserva la cola y se reintenta
        if (status !== 401) ui.online = false
        wait = true
      }
    } finally {
      sending.value = false
    }
    if (wait) {
      clearTimeout(retryTimer)
      retryTimer = setTimeout(() => void flush(), retryDelay)
      retryDelay = Math.min(retryDelay * 2, 60_000)
    } else if (!held && queue.value.length > 0) void flush()
  }

  function settle(op: PendingOp, result: OpResult, quiet = false): void {
    const replica = useReplicaStore()
    if (result.status === 'applied' || result.status === 'duplicate') {
      // Si quedan más operaciones sobre la misma entidad, su respuesta traerá un estado más nuevo
      if (result.entity && !isPending(op.entity, op.target)) replica.upsert(op.entity, result.entity)
      if (result.conflict) useUiStore().notify(i18n.global.t('sync.conflict'), { color: 'info' })
      releaseDeferred(op.entity, op.target)
      return
    }
    if (result.status === 'error' && (op.attempts ?? 0) + 1 < MAX_ATTEMPTS) {
      queue.value.push({ ...op, attempts: (op.attempts ?? 0) + 1 })
      return
    }
    // Rechazada: se vuelve al estado del servidor (o se deshace la creación)
    if (result.entity) {
      const dictName = ENTITY_DICTS[op.entity as keyof typeof ENTITY_DICTS]
      if (dictName) replica.put(replica[dictName] as Record<string, { id: string }>, result.entity as { id: string }, true)
      else replica.upsert(op.entity, result.entity)
    } else if (op.before) {
      const dictName = ENTITY_DICTS[op.entity as keyof typeof ENTITY_DICTS]
      if (dictName) replica.put(replica[dictName] as Record<string, { id: string }>, op.before as { id: string }, true)
    } else if (op.target) {
      replica.remove(op.entity, op.target)
    }
    if (!quiet) useUiStore().error(result.error?.message ?? i18n.global.t('sync.rejected'))
    releaseDeferred(op.entity, op.target)
  }

  return { queue, sending, run, flush, defer }
})
