import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const push = vi.fn()
const back = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push, back }) }))

import es from '@/locales/es.json'
import en from '@/locales/en.json'
import NotFoundView from './NotFoundView.vue'

function render() {
  return mount(NotFoundView, {
    global: {
      stubs: { AppLogo: true, VBtn: { template: '<button><slot /></button>' } },
      mocks: { $t: (key: string) => key },
    },
  })
}

describe('NotFoundView', () => {
  it('cambia de excusa y nunca se sale de las que hay', async () => {
    const wrapper = render()
    const seen = new Set<string>()
    for (let i = 0; i < 12; i++) {
      seen.add(wrapper.find('.excuse').text())
      await wrapper.findAll('button')[2]!.trigger('click')
    }
    const keys = Object.keys(es.notFound.excuses).map((k) => `notFound.excuses.${k}`)
    expect([...seen].sort()).toEqual(keys.sort())
    // Las mismas en los dos idiomas
    expect(Object.keys(en.notFound.excuses)).toEqual(Object.keys(es.notFound.excuses))
  })

  it('«Volver» lleva al inicio cuando no hay historial propio', async () => {
    const wrapper = render()
    await wrapper.findAll('button')[1]!.trigger('click')
    expect(back).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({ name: 'home' })
  })
})
