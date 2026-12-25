import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/http', () => ({
  api: vi.fn(),
  ApiError: class extends Error {
    constructor(public status: number, message: string) { super(message) }
  },
}))

import { api, ApiError } from '@/api/http'
import type { Board, Me } from '@/api/types'
import { usePresenceStore, type Viewer } from './presence'
import { useReplicaStore } from './replica'

function viewer(id: string, overrides: Partial<Viewer> = {}): Viewer {
  return { user_id: id, name: id, avatar_url: null, card_id: null, editing: null, seen_at: '', ...overrides }
}

describe('presencia', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    useReplicaStore().me = { id: 'yo' } as Me
    useReplicaStore().boards = { b1: { id: 'b1' } as Board }
    vi.mocked(api).mockReset()
    vi.mocked(api).mockResolvedValue({ data: [viewer('yo'), viewer('ana')], heartbeat: 25 })
  })
  afterEach(() => vi.useRealTimers())

  it('avisa al abrir el tablero y cada 25 s, y sabe quién más lo ve', async () => {
    const presence = usePresenceStore()
    presence.enter('b1')
    await vi.waitFor(() => expect(presence.viewersOf('b1').map((v) => v.user_id)).toEqual(['ana']))
    expect(api).toHaveBeenCalledWith('/boards/b1/presence', { method: 'POST', body: { card_id: null, editing: null } })

    await vi.advanceTimersByTimeAsync(25_000)
    expect(api).toHaveBeenCalledTimes(2)
  })

  it('dice qué tarjeta tiene abierta y si edita, y lo deja al salir', async () => {
    const presence = usePresenceStore()
    presence.enter('b1')
    presence.setCard('c1')
    presence.setEditing('description')
    // Se junta con el aviso de entrar: sale como mucho cada 2 s
    await vi.advanceTimersByTimeAsync(2_000)
    expect(api).toHaveBeenLastCalledWith('/boards/b1/presence', { method: 'POST', body: { card_id: 'c1', editing: 'description' } })

    presence.leave()
    expect(api).toHaveBeenLastCalledWith('/boards/b1/presence', { method: 'DELETE' })
    expect(presence.viewersOf('b1')).toEqual([])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(vi.mocked(api).mock.calls.filter(([, o]) => (o as { method: string }).method === 'POST').length).toBe(2)
  })

  it('aplica los eventos del tablero abierto sin contarse a sí mismo', () => {
    const presence = usePresenceStore()
    presence.enter('b1')
    presence.applyEvent({ board_id: 'b1', viewers: [viewer('yo'), viewer('ana', { card_id: 'c1', editing: 'title' }), viewer('luis', { card_id: 'c1' })] })
    presence.applyEvent({ board_id: 'otro', viewers: [viewer('eva')] })
    expect(presence.viewersOf('b1').map((v) => v.user_id)).toEqual(['ana', 'luis'])
    expect(presence.viewersOf('otro')).toEqual([])
    expect(presence.editorsOf('c1').map((v) => v.user_id)).toEqual(['ana'])
  })

  it('no avisa de que sale de un tablero que ya no existe', async () => {
    const presence = usePresenceStore()
    presence.enter('b1')
    await vi.advanceTimersByTimeAsync(10)
    delete useReplicaStore().boards.b1
    presence.leave()
    expect(vi.mocked(api).mock.calls.some(([, o]) => (o as { method: string }).method === 'DELETE')).toBe(false)
  })

  it('junta los avisos seguidos y se calla un minuto si la API dice que son demasiados', async () => {
    const presence = usePresenceStore()
    presence.enter('b1')
    await vi.advanceTimersByTimeAsync(10)
    for (const card of ['c1', 'c2', 'c3']) {
      presence.setCard(card)
      await vi.advanceTimersByTimeAsync(400)
    }
    // Abrir tres tarjetas en un segundo deja un solo aviso más, con la última
    const posts = () => vi.mocked(api).mock.calls.filter(([, o]) => (o as { method: string }).method === 'POST')
    await vi.advanceTimersByTimeAsync(2_000)
    expect(posts().length).toBe(2)
    expect(posts()[1]![1]).toEqual({ method: 'POST', body: { card_id: 'c3', editing: null } })

    vi.mocked(api).mockRejectedValueOnce(new ApiError(429, 'Too Many Requests'))
    presence.setCard('c4')
    await vi.advanceTimersByTimeAsync(2_500)
    expect(posts().length).toBe(3)
    presence.setCard('c5')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(posts().length).toBe(3)
    presence.leave()
    expect(vi.mocked(api).mock.calls.some(([, o]) => (o as { method: string }).method === 'DELETE')).toBe(false)
  })
})
