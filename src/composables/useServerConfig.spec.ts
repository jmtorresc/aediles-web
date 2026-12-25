import { afterEach, describe, expect, it, vi } from 'vitest'

const api = vi.fn()
vi.mock('@/api/http', () => ({ api: (...args: unknown[]) => api(...args) }))

import { loadServerConfig, registrationOpen, resetServerConfig, useServerConfig } from './useServerConfig'

describe('useServerConfig', () => {
  afterEach(() => {
    resetServerConfig()
    api.mockReset()
  })

  it('pide la configuración una sola vez y la comparte', async () => {
    api.mockResolvedValue({ registration: 'closed', register_url: null, server_version: '0.3.0' })
    const [a, b] = await Promise.all([loadServerConfig(), loadServerConfig()])
    expect(api).toHaveBeenCalledTimes(1)
    expect(api).toHaveBeenCalledWith('/config')
    expect(a).toBe(b)
    expect(useServerConfig().value?.server_version).toBe('0.3.0')
  })

  it('vuelve a pedirla si falló', async () => {
    api.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce({ registration: 'open', register_url: null })
    expect(await loadServerConfig()).toBeNull()
    expect((await loadServerConfig())?.registration).toBe('open')
  })

  it('solo oculta el alta cuando el servidor la tiene cerrada', () => {
    expect(registrationOpen({ registration: 'closed', register_url: null })).toBe(false)
    expect(registrationOpen({ registration: 'invitation', register_url: 'https://x/register' })).toBe(true)
    expect(registrationOpen(null)).toBe(true)
  })
})
