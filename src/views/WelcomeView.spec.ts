import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.fn()
const login = vi.fn()
vi.mock('@/api/http', () => ({ api: (...args: unknown[]) => api(...args) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ login }) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))

import { resetServerConfig } from '@/composables/useServerConfig'
import WelcomeView from './WelcomeView.vue'

const slot = { template: '<div><slot /></div>' }
function render() {
  return mount(WelcomeView, {
    global: {
      stubs: { VMain: slot, VContainer: slot, VCard: slot, VAlert: slot, AppLogo: true, VBtn: { template: '<button><slot /></button>' } },
      mocks: { $t: (key: string) => key },
    },
  })
}

describe('WelcomeView', () => {
  afterEach(() => {
    resetServerConfig()
    api.mockReset()
  })

  it('ofrece crear una cuenta si el servidor admite altas', async () => {
    api.mockResolvedValue({ registration: 'open', register_url: 'https://api.example.org/register' })
    const view = render()
    await flushPromises()
    expect(view.findAll('button').map((b) => b.text())).toEqual(['welcome.login', 'welcome.register'])
  })

  it('con el alta cerrada no ofrece crear una cuenta y explica cómo conseguirla', async () => {
    api.mockResolvedValue({ registration: 'closed', register_url: null })
    const view = render()
    // Mientras no se sabe, tampoco
    expect(view.text()).not.toContain('welcome.register')
    await flushPromises()
    expect(view.findAll('button').map((b) => b.text())).toEqual(['welcome.login'])
    expect(view.text()).toContain('welcome.registrationClosed')
  })
})
