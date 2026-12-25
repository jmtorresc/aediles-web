import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppNotification } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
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

const slot = { template: '<div><slot name="activator" :props="{}" /><slot name="prepend" /><slot /></div>' }

function text(item: AppNotification): string {
  useReplicaStore().notifications = { [item.id]: item }
  return mount(NotificationsMenu, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: Object.fromEntries(['v-menu', 'v-btn', 'v-badge', 'v-card', 'v-card-title', 'v-list', 'v-list-item', 'v-list-item-title', 'v-list-item-subtitle', 'v-avatar', 'v-card-text']
        .map((name) => [name, slot]).concat([['v-icon', { template: '<i />' }], ['v-spacer', { template: '<i />' }], ['UserAvatar', { template: '<i />' }]]) as [string, object][]),
    },
  }).text()
}

describe('NotificationsMenu', () => {
  beforeEach(() => setActivePinia(createPinia()))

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
})
