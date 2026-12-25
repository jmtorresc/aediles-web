import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const api = vi.fn()
vi.mock('@/api/http', () => ({ api: (...args: unknown[]) => api(...args), ApiError: class extends Error {} }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('vue-i18n', async (original) => ({ ...(await original<typeof import('vue-i18n')>()), useI18n: () => ({ t: (key: string) => key }) }))

import type { Me } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import SearchDialog from './SearchDialog.vue'

const slot = { template: '<div><slot /><slot name="title" /></div>' }
function render() {
  return mount(SearchDialog, {
    global: {
      stubs: {
        VDialog: slot, VCard: slot, VCardText: slot, VCardActions: slot, VList: slot, VListSubheader: slot, VIcon: true,
        VListItem: { props: ['title', 'subtitle'], emits: ['click'], template: '<button class="item" @click="$emit(\'click\')">{{ title }}<slot name="title" />{{ subtitle }}</button>' },
        VTextField: { props: ['modelValue'], emits: ['update:modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
        VBtn: { template: '<button class="btn"><slot /></button>' },
      },
      mocks: { $t: (key: string) => key },
    },
  })
}

describe('SearchDialog', () => {
  afterEach(() => api.mockReset())

  it('enseña los filtros y añade el que se pulsa a la consulta', async () => {
    setActivePinia(createPinia())
    useReplicaStore().me = { id: 'yo', saved_searches: [{ id: 's1', name: 'Lo mío', query: 'miembro:yo' }] } as Me
    const view = render()
    useUiStore().searchOpen = true
    await flushPromises()

    const items = view.findAll('.item')
    expect(items.map((i) => i.text())).toEqual(expect.arrayContaining([
      expect.stringContaining('search.filters.label.example'), expect.stringContaining('search.filters.number.example'), expect.stringContaining('Lo mío'),
    ]))
    await items.find((i) => i.text().includes('search.filters.due.example'))!.trigger('click')
    expect((view.find('input').element as HTMLInputElement).value).toBe('search.filters.due.example')
  })

  it('abre con la consulta de una búsqueda guardada', async () => {
    setActivePinia(createPinia())
    useReplicaStore().me = { id: 'yo' } as Me
    api.mockResolvedValue({ boards: [], cards: [] })
    const view = render()
    useUiStore().openSearch('miembro:yo vence:semana')
    await flushPromises()
    expect((view.find('input').element as HTMLInputElement).value).toBe('miembro:yo vence:semana')
    await new Promise((r) => setTimeout(r, 300))
    expect(api).toHaveBeenCalledWith('/search', expect.objectContaining({ query: { q: 'miembro:yo vence:semana' } }))
  })
})
