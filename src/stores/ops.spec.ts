import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/http', () => {
  class ApiError extends Error {
    constructor(public status: number, message: string, public errors: Record<string, string[]> = {}, public code?: string) {
      super(message)
    }
  }
  return {
    api: vi.fn(),
    ApiError,
    isTermsRequired: (error: unknown) => error instanceof ApiError && error.status === 403 && error.code === 'terms_required',
  }
})
vi.mock('@/plugins/i18n', () => ({ i18n: { global: { t: (k: string) => k } } }))

import { api, ApiError } from '@/api/http'
import type { Card } from '@/api/types'
import { useOpsStore } from './ops'
import { useReplicaStore } from './replica'

function card(overrides: Partial<Card> = {}): Card {
  return {
    id: 'c1', board_id: 'b1', list_id: 'l1', inbox: false, title: 'Original', description: null, description_version: 0,
    position: 'a0', start_at: null, due_at: null, due_reminder_minutes: null, recurrence: null, completed_at: null, cover: null,
    is_template: false, mirror_of_id: null, archived_at: null, created_by: null, label_ids: [], member_ids: [],
    badges: { comments: 0, attachments: 0, checklist_items: 0, checklist_items_checked: 0 }, version: 1,
    created_at: '', updated_at: '', ...overrides,
  } as Card
}

describe('cola de operaciones', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api).mockReset()
  })

  it('aplica al momento y confirma con el estado del servidor', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card()
    vi.mocked(api).mockResolvedValue({ results: [{ op_id: 'x', status: 'applied', entity: card({ title: 'Nuevo', version: 2 }) }] })

    useOpsStore().run('card.update', { entityId: 'c1', data: { title: 'Nuevo' }, optimistic: () => (replica.cards.c1!.title = 'Nuevo') })
    expect(replica.cards.c1!.title).toBe('Nuevo')
    await vi.waitFor(() => expect(replica.cards.c1!.version).toBe(2))
  })

  it('revierte al estado anterior si el servidor la rechaza', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card({ label_ids: ['l-verde'] })
    vi.mocked(api).mockResolvedValue({ results: [{ op_id: 'x', status: 'rejected', error: { code: 'forbidden', message: 'No' } }] })

    useOpsStore().run('card.label', { entityId: 'c1', data: {}, optimistic: () => (replica.cards.c1!.label_ids = []) })
    expect(replica.cards.c1!.label_ids).toEqual([])
    await vi.waitFor(() => expect(replica.cards.c1!.label_ids).toEqual(['l-verde']))
  })

  it('deshace una creación rechazada', async () => {
    const replica = useReplicaStore()
    vi.mocked(api).mockResolvedValue({ results: [{ op_id: 'x', status: 'rejected', error: { code: 'validation', message: 'No' } }] })
    useOpsStore().run('card.create', { data: { id: 'nueva' }, optimistic: () => (replica.cards.nueva = card({ id: 'nueva' })) })
    await vi.waitFor(() => expect(replica.cards.nueva).toBeUndefined())
  })

  it('conserva la cola y reintenta si no hay red', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card()
    vi.mocked(api).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const ops = useOpsStore()
    ops.run('card.update', { entityId: 'c1', data: { title: 'Sin red' } })
    await vi.waitFor(() => expect(ops.sending).toBe(false))
    expect(ops.queue).toHaveLength(1)
  })

  it('deshace y avisa si el servidor no admite el lote, en vez de atascar la cola', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card()
    vi.mocked(api).mockRejectedValue(new ApiError(422, 'No vale'))
    const ops = useOpsStore()
    ops.run('card.update', { entityId: 'c1', data: { title: 'Mal' }, optimistic: () => (replica.cards.c1!.title = 'Mal') })
    await vi.waitFor(() => expect(ops.queue).toHaveLength(0))
    expect(replica.cards.c1!.title).toBe('Original')
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('conserva la cola, sin deshacer nada, si faltan por aceptar los términos de uso', async () => {
    vi.useFakeTimers()
    try {
      const replica = useReplicaStore()
      replica.cards.c1 = card()
      vi.mocked(api).mockRejectedValue(new ApiError(403, 'Acepta los términos', {}, 'terms_required'))
      const ops = useOpsStore()
      ops.run('card.update', { entityId: 'c1', data: { title: 'Pendiente' }, optimistic: () => (replica.cards.c1!.title = 'Pendiente') })
      await vi.advanceTimersByTimeAsync(0)
      expect(ops.sending).toBe(false)
      expect(ops.queue).toHaveLength(1)
      expect(replica.cards.c1!.title).toBe('Pendiente')
      // No insiste por su cuenta: espera a que se acepten
      await vi.advanceTimersByTimeAsync(120_000)
      expect(api).toHaveBeenCalledTimes(1)

      // Aceptados los términos, la puerta la reanuda y la operación llega
      vi.mocked(api).mockResolvedValue({ results: [{ op_id: 'x', status: 'applied', entity: card({ title: 'Pendiente', version: 2 }) }] })
      await ops.flush()
      expect(ops.queue).toHaveLength(0)
      expect(replica.cards.c1!.version).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('un 403 que no es por los términos sí deshace el lote', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card()
    vi.mocked(api).mockRejectedValue(new ApiError(403, 'No puedes', {}, 'forbidden'))
    const ops = useOpsStore()
    ops.run('card.update', { entityId: 'c1', data: { title: 'Mal' }, optimistic: () => (replica.cards.c1!.title = 'Mal') })
    await vi.waitFor(() => expect(ops.queue).toHaveLength(0))
    expect(replica.cards.c1!.title).toBe('Original')
  })

  it('parte el lote si el servidor dice que no cabe', async () => {
    const sizes: number[] = []
    vi.mocked(api).mockImplementation(async (_path: string, options?: { body?: unknown }) => {
      const sent = (options?.body as { ops: { op_id: string }[] }).ops
      sizes.push(sent.length)
      if (sent.length > 10) throw new ApiError(413, 'Demasiado grande')
      return { results: sent.map((op) => ({ op_id: op.op_id, status: 'applied' })) }
    })
    const ops = useOpsStore()
    for (let i = 0; i < 30; i++) {
      ops.queue.push({ op_id: `o${i}`, type: 'card.archive', entity_id: `c${i}`, data: {}, entity: 'card', target: `c${i}`, before: null })
    }
    void ops.flush()
    await vi.waitFor(() => expect(ops.queue).toHaveLength(0))
    expect(sizes).toEqual([30, 15, 8, 8, 8, 6])
  })

  it('una operación que da error en el servidor espera antes de repetirse y acaba rechazada', async () => {
    vi.useFakeTimers()
    try {
      const replica = useReplicaStore()
      replica.cards.c1 = card()
      vi.mocked(api).mockResolvedValue({ results: [{ op_id: 'x', status: 'error' }] })
      const ops = useOpsStore()
      ops.run('card.update', { entityId: 'c1', data: { title: 'Falla' }, optimistic: () => (replica.cards.c1!.title = 'Falla') })
      await vi.advanceTimersByTimeAsync(0)
      // No se repite al instante
      expect(api).toHaveBeenCalledTimes(1)
      expect(ops.queue).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(120_000)
      expect(api).toHaveBeenCalledTimes(5)
      expect(ops.queue).toHaveLength(0)
      expect(replica.cards.c1!.title).toBe('Original')
    } finally {
      vi.useRealTimers()
    }
  })

  it('manda una cola larga en lotes de 50 (la API admite 200) y en orden', async () => {
    const replica = useReplicaStore()
    const sizes: number[] = []
    const firstIds: string[] = []
    vi.mocked(api).mockImplementation(async (_path: string, options?: { body?: unknown }) => {
      const ops = (options?.body as { ops: { op_id: string; entity_id?: string }[] }).ops
      sizes.push(ops.length)
      firstIds.push(ops[0]!.entity_id ?? '')
      return { results: ops.map((op) => ({ op_id: op.op_id, status: 'applied' })) }
    })
    for (let i = 0; i < 121; i++) {
      replica.cards[`c${i}`] = card({ id: `c${i}` })
      useOpsStore().run('card.archive', { entityId: `c${i}`, data: { archived: true } })
    }
    await vi.waitFor(() => expect(useOpsStore().queue).toHaveLength(0))
    expect(sizes.every((n) => n <= 50)).toBe(true)
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(121)
    // La primera va sola (la cola estaba vacía); las demás, en lotes llenos y en orden
    expect(sizes).toEqual([1, 50, 50, 20])
    expect(firstIds).toEqual(['c0', 'c1', 'c51', 'c101'])
  })
})

describe('cambios del servidor con operaciones pendientes', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api).mockReset()
  })

  it('aplaza el eco mientras hay una operación pendiente y aplica después el más nuevo', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card()
    let respond!: (value: unknown) => void
    vi.mocked(api).mockReturnValue(new Promise((resolve) => (respond = resolve)))

    useOpsStore().run('card.update', { entityId: 'c1', data: { title: 'Mío' }, optimistic: () => (replica.cards.c1!.title = 'Mío') })
    // Llega un cambio de otra persona antes de la respuesta: no debe pisar la edición local
    replica.applyChange({ seq: 1, scope: { type: 'board', id: 'b1' }, entity: 'card', id: 'c1', op: 'upsert', data: { ...card({ title: 'Ajeno', version: 3 }) } })
    expect(replica.cards.c1!.title).toBe('Mío')

    respond({ results: [{ op_id: 'x', status: 'applied', entity: card({ title: 'Mío', version: 2 }) }] })
    // Al confirmarse, el cambio aplazado es más nuevo (versión 3) y se aplica
    await vi.waitFor(() => expect(replica.cards.c1!.version).toBe(3))
    expect(replica.cards.c1!.title).toBe('Ajeno')
  })

  it('descarta el eco aplazado si la respuesta es igual o más nueva', async () => {
    const replica = useReplicaStore()
    replica.cards.c1 = card()
    let respond!: (value: unknown) => void
    vi.mocked(api).mockReturnValue(new Promise((resolve) => (respond = resolve)))

    useOpsStore().run('card.update', { entityId: 'c1', data: { title: 'Mío' }, optimistic: () => (replica.cards.c1!.title = 'Mío') })
    replica.applyChange({ seq: 1, scope: { type: 'board', id: 'b1' }, entity: 'card', id: 'c1', op: 'upsert', data: { ...card({ title: 'Mío', version: 2 }) } })
    respond({ results: [{ op_id: 'x', status: 'applied', entity: card({ title: 'Mío', version: 2, badges: { comments: 0, attachments: 0, checklist_items: 1, checklist_items_checked: 0 } }) }] })
    await vi.waitFor(() => expect(replica.cards.c1!.badges.checklist_items).toBe(1))
    expect(replica.cards.c1!.version).toBe(2)
  })
})

