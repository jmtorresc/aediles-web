import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/config', () => ({ config: { apiUrl: 'https://api.example.org' } }))

import { api, ApiError, apiUrl, configureHttp, filenameOf, isTermsRequired } from './http'

describe('apiUrl', () => {
  it('no deja que un parámetro de la dirección cambie la ruta ni añada parámetros', () => {
    // Lo que podría traer /b/:boardId o /invitaciones/:token si alguien manipula el enlace
    for (const id of ['../me/devices', 'x?_method=DELETE', 'x#', '..', '%2e%2e']) {
      expect(() => apiUrl(`/boards/${id}`), id).toThrow(ApiError)
    }
  })

  it('construye la ruta y la consulta por separado', () => {
    const url = apiUrl('/planner', { from: '2026-12-01T00:00:00Z', scope: 'mine', none: undefined })
    expect(url.pathname).toBe('/api/v1/planner')
    expect(url.searchParams.get('from')).toBe('2026-12-01T00:00:00Z')
    expect(url.searchParams.has('none')).toBe(false)
    expect(apiUrl('/cards/01a24841-ac22-7f89-b2db-3883b4cb84e2/comments').href)
      .toBe('https://api.example.org/api/v1/cards/01a24841-ac22-7f89-b2db-3883b4cb84e2/comments')
  })
})

describe('filenameOf', () => {
  it('lee el nombre de Content-Disposition sin carpetas ni caracteres de control', () => {
    expect(filenameOf('attachment; filename=aediles-ventas-2026-12-16.csv')).toBe('aediles-ventas-2026-12-16.csv')
    expect(filenameOf('attachment; filename="aediles-x.json"')).toBe('aediles-x.json')
    expect(filenameOf("attachment; filename=\"a.json\"; filename*=UTF-8''dise%C3%B1o.json")).toBe('diseño.json')
    expect(filenameOf('attachment; filename="../../etc/passwd"')).toBe('passwd')
    expect(filenameOf('attachment')).toBeNull()
    expect(filenameOf(null)).toBeNull()
  })
})


describe('términos de uso sin aceptar', () => {
  const respond = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
  const hooks = (onTermsRequired: () => void) => configureHttp({ getToken: async () => 't', onUnauthorized: async () => false, onTermsRequired })

  afterEach(() => vi.unstubAllGlobals())

  it('avisa cuando el servidor rechaza una escritura con «terms_required»', async () => {
    const onTermsRequired = vi.fn()
    hooks(onTermsRequired)
    respond(403, { code: 'terms_required', message: 'Acepta los términos de uso.' })
    const error = await api('/sync/ops', { method: 'POST', body: { ops: [] } }).catch((e: unknown) => e)
    expect(isTermsRequired(error)).toBe(true)
    expect((error as ApiError).message).toBe('Acepta los términos de uso.')
    expect(onTermsRequired).toHaveBeenCalledTimes(1)
  })

  it('no confunde con él cualquier otro 403', async () => {
    const onTermsRequired = vi.fn()
    hooks(onTermsRequired)
    respond(403, { message: 'No tienes permiso.' })
    const error = await api('/boards/b1', { method: 'DELETE' }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(isTermsRequired(error)).toBe(false)
    expect(onTermsRequired).not.toHaveBeenCalled()
  })
})
