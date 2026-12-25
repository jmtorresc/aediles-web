import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('@/api/http', () => {
  class ApiError extends Error {
    constructor(public status: number, message: string, public errors: Record<string, string[]> = {}, public code?: string) {
      super(message)
    }
  }
  return { api: vi.fn(), ApiError, isTermsRequired: () => false }
})
vi.mock('@/plugins/i18n', () => ({ i18n: { global: { t: (k: string) => k } } }))

import { api, ApiError } from '@/api/http'
import type { Me, ServerConfig } from '@/api/types'
import { loadServerConfig, resetServerConfig } from '@/composables/useServerConfig'
import { moderationError } from '@/lib/moderation'
import { useModerationStore } from './moderation'
import { useReplicaStore } from './replica'

const me = (overrides: Partial<Me> = {}): Me => ({ id: 'yo', name: 'Yo', username: 'yo', terms_accepted: true, blocked_user_ids: [], ...overrides }) as Me
const ana = { id: 'ana', name: 'Ana', username: 'ana', avatar_url: null }
const config = (overrides: Partial<ServerConfig> = {}): ServerConfig => ({
  registration: 'open', register_url: null, terms_version: '2026-12-25', terms_url: 'https://x/terminos', privacy_url: 'https://x/privacidad', ...overrides,
})

/** Respuestas de la API por método y ruta; lo no previsto falla. */
function serve(routes: Record<string, (body: unknown) => unknown>): void {
  vi.mocked(api).mockImplementation(async (path: string, options: { method?: string; body?: unknown } = {}) => {
    const handler = routes[`${options.method ?? 'GET'} ${path}`]
    if (!handler) throw new Error(`Sin respuesta para ${options.method ?? 'GET'} ${path}`)
    return handler(options.body)
  })
}

describe('términos de uso', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api).mockReset()
    resetServerConfig()
  })

  it('pide aceptarlos solo si el servidor los tiene y el perfil dice que faltan', async () => {
    serve({ 'GET /config': () => config() })
    await loadServerConfig()
    const replica = useReplicaStore()
    const moderation = useModerationStore()
    expect(moderation.termsPending).toBe(false)
    replica.me = me({ terms_accepted: false })
    expect(moderation.termsPending).toBe(true)
    replica.me = me({ terms_accepted: true })
    expect(moderation.termsPending).toBe(false)
  })

  it('con un servidor antiguo (sin términos) no hay puerta ni se ofrece denunciar', async () => {
    serve({ 'GET /config': () => ({ registration: 'open', register_url: null }) })
    await loadServerConfig()
    const replica = useReplicaStore()
    const moderation = useModerationStore()
    replica.me = { id: 'yo', name: 'Yo', username: 'yo' } as Me
    expect(moderation.termsPending).toBe(false)
    expect(moderation.available).toBe(false)
    // Aunque el perfil dijera que faltan, sin versión que aceptar no se bloquea la aplicación
    replica.me = me({ terms_accepted: false })
    expect(moderation.termsPending).toBe(false)
  })

  it('acepta la versión vigente y guarda el perfil que devuelve el servidor', async () => {
    const sent: unknown[] = []
    serve({
      'GET /config': () => config(),
      'POST /me/terms': (body) => {
        sent.push(body)
        return { data: me({ terms_accepted: true }) }
      },
    })
    await loadServerConfig()
    const replica = useReplicaStore()
    replica.me = me({ terms_accepted: false })
    const moderation = useModerationStore()
    await moderation.acceptTerms()
    expect(sent).toEqual([{ version: '2026-12-25' }])
    expect(moderation.termsPending).toBe(false)
  })

  it('si la versión ya no es la vigente (422), vuelve a pedir la configuración y acepta la nueva', async () => {
    const sent: unknown[] = []
    let version = '2026-12-25'
    serve({
      'GET /config': () => config({ terms_version: version }),
      'POST /me/terms': (body) => {
        sent.push(body)
        if ((body as { version: string }).version !== '2027-01-10') throw new ApiError(422, 'Versión antigua')
        return { data: me({ terms_accepted: true }) }
      },
    })
    await loadServerConfig()
    version = '2027-01-10'
    useReplicaStore().me = me({ terms_accepted: false })
    await useModerationStore().acceptTerms()
    expect(sent).toEqual([{ version: '2026-12-25' }, { version: '2027-01-10' }])
    expect(useReplicaStore().me?.terms_accepted).toBe(true)
  })

  it('sin red, aceptar falla y la puerta sigue puesta', async () => {
    serve({
      'GET /config': () => config(),
      'POST /me/terms': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    await loadServerConfig()
    useReplicaStore().me = me({ terms_accepted: false })
    const moderation = useModerationStore()
    const failure = await moderation.acceptTerms().catch((e: unknown) => e)
    expect(moderationError(failure, (key) => key)).toBe('moderation.offline')
    expect(moderation.termsPending).toBe(true)
  })

  it('vuelve a leer el perfil cuando el servidor responde «terms_required»: aparece la puerta', async () => {
    let calls = 0
    serve({
      'GET /config': () => config(),
      'GET /me': () => {
        calls++
        return { data: me({ terms_accepted: false }) }
      },
    })
    await loadServerConfig()
    useReplicaStore().me = me()
    const moderation = useModerationStore()
    // Varias escrituras rechazadas a la vez: una sola petición
    await Promise.all([moderation.refreshMe(), moderation.refreshMe()])
    expect(calls).toBe(1)
    expect(moderation.termsPending).toBe(true)
  })
})

describe('bloqueos y denuncias', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(api).mockReset()
    resetServerConfig()
  })

  it('bloquear y desbloquear actualizan la lista del perfil y la de los ajustes', async () => {
    serve({
      'GET /config': () => config(),
      'GET /me/blocks': () => ({ data: [] }),
      'PUT /me/blocks/ana': () => ({ data: ana }),
      'DELETE /me/blocks/ana': () => undefined,
    })
    useReplicaStore().me = me()
    const moderation = useModerationStore()
    await moderation.loadBlocked()
    expect(moderation.isBlocked('ana')).toBe(false)

    await moderation.block(ana)
    // Idempotente: repetirlo no la duplica
    await moderation.block(ana)
    expect(useReplicaStore().me?.blocked_user_ids).toEqual(['ana'])
    expect(moderation.isBlocked('ana')).toBe(true)
    expect(moderation.blockedPeople).toEqual([ana])

    await moderation.unblock(ana)
    expect(moderation.isBlocked('ana')).toBe(false)
    expect(moderation.blockedPeople).toEqual([])
  })

  it('si bloquear falla, no se da por bloqueada', async () => {
    serve({
      'GET /config': () => config(),
      'PUT /me/blocks/ana': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    useReplicaStore().me = me()
    const moderation = useModerationStore()
    await expect(moderation.block(ana)).rejects.toBeInstanceOf(TypeError)
    expect(moderation.isBlocked('ana')).toBe(false)
  })

  it('la lista del servidor corrige la del perfil', async () => {
    serve({ 'GET /config': () => config(), 'GET /me/blocks': () => ({ data: [ana] }) })
    useReplicaStore().me = me({ blocked_user_ids: ['otra'] })
    const moderation = useModerationStore()
    await moderation.loadBlocked()
    expect([...moderation.blockedIds]).toEqual(['ana'])
  })

  it('envía la denuncia con el motivo y, solo si hay, los detalles', async () => {
    const sent: unknown[] = []
    serve({
      'GET /config': () => config(),
      'POST /reports': (body) => {
        sent.push(body)
        return { data: { id: 'r1', created_at: '2026-12-25T10:00:00Z' } }
      },
    })
    const moderation = useModerationStore()
    await moderation.report({ type: 'comment', id: 'c1', person: ana }, 'harassment', '  Insultos  ')
    await moderation.report({ type: 'board', id: 'b1' }, 'spam', '   ')
    expect(sent).toEqual([
      { subject_type: 'comment', subject_id: 'c1', reason: 'harassment', details: 'Insultos' },
      { subject_type: 'board', subject_id: 'b1', reason: 'spam' },
    ])
  })

  it('el mensaje de un fallo es el del servidor, o que hace falta conexión', () => {
    const t = (key: string) => key
    expect(moderationError(new ApiError(429, 'Demasiadas denuncias. Espera un poco.'), t)).toBe('Demasiadas denuncias. Espera un poco.')
    expect(moderationError(new TypeError('Failed to fetch'), t)).toBe('moderation.offline')
  })
})
