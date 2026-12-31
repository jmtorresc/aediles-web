import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppNotification } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import NotificationsMenu from './NotificationsMenu.vue'

vi.mock('@/config', () => ({ config: { apiUrl: 'https://api.example.org' } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, d: () => 'fecha' }),
}))

function notification(data: Partial<AppNotification>): AppNotification {
  return {
    id: 'n1', type: 'card.mention', actor: null, board: null, card: null, excerpt: null, due_at: null, read_at: null,
    created_at: '2026-12-22T10:00:00Z', ...data,
  }
}

const slot = { template: '<div><slot name="activator" :props="{}" /><slot name="prepend" /><slot /><slot name="append" /></div>' }
const button = { template: '<button><slot /></button>' }
const confirmDialog = { props: ['modelValue'], emits: ['confirm'], template: '<button v-if="modelValue" class="confirm" @click="$emit(\'confirm\')" />' }

function stubs(extra: Record<string, object> = {}): Record<string, object> {
  return {
    ...Object.fromEntries(['v-menu', 'v-btn', 'v-badge', 'v-card', 'v-card-title', 'v-list', 'v-list-item', 'v-list-item-title', 'v-list-item-subtitle', 'v-avatar', 'v-card-text']
      .map((name) => [name, slot])),
    'v-icon': { template: '<i />' }, 'v-spacer': { template: '<i />' }, UserAvatar: { template: '<i />' }, ConfirmDialog: confirmDialog, ...extra,
  }
}

/** Monta el menú con botones de verdad, para poder pulsarlos. */
function menu(items: AppNotification[]): VueWrapper {
  useReplicaStore().notifications = Object.fromEntries(items.map((item) => [item.id, item]))
  return mount(NotificationsMenu, { global: { mocks: { $t: (key: string) => key }, stubs: stubs({ 'v-btn': button }) } })
}

function response(status: number): Response {
  return new Response(status === 204 ? null : JSON.stringify({ message: 'No se pudo' }), { status, headers: { 'Content-Type': 'application/json' } })
}

function text(item: AppNotification): string {
  useReplicaStore().notifications = { [item.id]: item }
  return mount(NotificationsMenu, { global: { mocks: { $t: (key: string) => key }, stubs: stubs() } }).text()
}

describe('NotificationsMenu', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.unstubAllGlobals())

  it('enseña el título y el mensaje enteros de un comunicado del servidor', () => {
    const shown = text(notification({
      type: 'server.announcement', excerpt: 'Mantenimiento. Hoy a las 22:00.', announcement: { title: 'Mantenimiento', message: 'Hoy a las 22:00.\nUna hora.' },
    }))
    expect(shown).toContain('Mantenimiento')
    expect(shown).toContain('Hoy a las 22:00.\nUna hora.\nfecha')
    expect(shown).not.toContain('Mantenimiento. Hoy')
    expect(shown).not.toContain('notifications.server')
  })

  it('compone el texto de los demás a partir de su tipo', () => {
    expect(text(notification({ excerpt: 'Mira esto' }))).toContain('notifications.card_mention')
  })

  describe('descartar', () => {
    const dismissButton = (wrapper: VueWrapper) => wrapper.find('button[aria-label="notifications.dismiss"]')
    const dismissAllButton = (wrapper: VueWrapper) => wrapper.findAll('button').find((b) => b.text() === 'notifications.dismissAll')

    it('quita el aviso al instante y lo borra en el servidor sin abrirlo', async () => {
      const fetchMock = vi.fn(async () => response(204))
      vi.stubGlobal('fetch', fetchMock)
      const wrapper = menu([notification({ id: 'n1' }), notification({ id: 'n2', created_at: '2026-12-21T10:00:00Z' })])

      await dismissButton(wrapper).trigger('click')
      expect(Object.keys(useReplicaStore().notifications)).toEqual(['n2'])
      await flushPromises()

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
      expect(String(url)).toBe('https://api.example.org/api/v1/notifications/n1')
      expect(init.method).toBe('DELETE')
      expect(useUiStore().toasts).toEqual([])
    })

    it('restaura el aviso y avisa del error si el servidor no lo borra', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => response(500)))
      const item = notification({ id: 'n1' })
      const wrapper = menu([item])

      await dismissButton(wrapper).trigger('click')
      expect(useReplicaStore().notifications).toEqual({})
      await flushPromises()

      expect(useReplicaStore().notifications).toEqual({ n1: item })
      expect(useUiStore().toasts).toMatchObject([{ text: 'No se pudo', color: 'error' }])
    })

    it('no restaura un aviso que el servidor ya no tiene', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => response(404)))
      const wrapper = menu([notification({ id: 'n1' })])

      await dismissButton(wrapper).trigger('click')
      await flushPromises()

      expect(useReplicaStore().notifications).toEqual({})
      expect(useUiStore().toasts).toEqual([])
    })

    it('pide confirmación antes de descartarlos todos', async () => {
      const fetchMock = vi.fn(async () => response(204))
      vi.stubGlobal('fetch', fetchMock)
      const wrapper = menu([notification({ id: 'n1' }), notification({ id: 'n2', read_at: '2026-12-22T11:00:00Z' })])

      expect(wrapper.find('.confirm').exists()).toBe(false)
      await dismissAllButton(wrapper)!.trigger('click')
      expect(fetchMock).not.toHaveBeenCalled()
      expect(Object.keys(useReplicaStore().notifications)).toHaveLength(2)

      await wrapper.find('.confirm').trigger('click')
      expect(useReplicaStore().notifications).toEqual({})
      await flushPromises()

      const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
      expect(String(url)).toBe('https://api.example.org/api/v1/notifications')
      expect(init.method).toBe('DELETE')
    })

    it('restaura todos los avisos si el servidor no los borra', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => response(500)))
      const wrapper = menu([notification({ id: 'n1' }), notification({ id: 'n2' })])

      await dismissAllButton(wrapper)!.trigger('click')
      await wrapper.find('.confirm').trigger('click')
      await flushPromises()

      expect(Object.keys(useReplicaStore().notifications).sort()).toEqual(['n1', 'n2'])
      expect(useUiStore().toasts).toMatchObject([{ text: 'No se pudo', color: 'error' }])
    })

    it('no ofrece descartarlos todos si no hay avisos', () => {
      expect(dismissAllButton(menu([]))).toBeUndefined()
    })
  })
})
