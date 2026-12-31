<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { mdiAlarmSnooze, mdiBellOutline, mdiBullhornOutline, mdiCheck, mdiCheckAll, mdiClose, mdiDeleteOutline } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { AppNotification } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useOpsStore } from '@/stores/ops'
import { useUiStore } from '@/stores/ui'
import { useActions } from '@/composables/useActions'
import { useClock } from '@/composables/useClock'
import { invitationState } from '@/lib/invitations'
import { remindAgain, snoozeDue } from '@/lib/snooze'
import UserAvatar from '@/components/common/UserAvatar.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'

const replica = useReplicaStore()
const router = useRouter()
const { t, d } = useI18n()
const actions = useActions()
const ops = useOpsStore()
const ui = useUiStore()
const now = useClock()
const menu = ref(false)
const answering = ref<string | null>(null)
const dismissingAll = ref(false)
const items = computed(() => Object.values(replica.notifications).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 30))

function text(n: AppNotification): string {
  if (n.announcement) return n.announcement.title
  const key = `notifications.${n.type.replace('.', '_')}`
  return t(key, { actor: n.actor?.name ?? '', card: n.card?.title ?? '', board: n.board?.name ?? '', target: n.invitation?.target_name ?? '' })
}

function subtitle(n: AppNotification): string {
  if (n.announcement) return `${n.announcement.message}\n${d(new Date(n.created_at), 'long')}`
  const state = invitationState(n, now.value)
  return state && state !== 'pending' ? t(`notifications.invitation.${state}`) : n.excerpt ?? d(new Date(n.created_at), 'long')
}

async function open(n: AppNotification): Promise<void> {
  if (!n.read_at) {
    replica.notifications[n.id] = { ...n, read_at: new Date().toISOString() }
    void api(`/notifications/${n.id}/read`, { method: 'POST' })
  }
  if (n.card) await router.push({ name: 'card', params: { cardId: n.card.id } })
  else if (n.board) await router.push({ name: 'board', params: { boardId: n.board.id } })
}

function markRead(n: AppNotification): void {
  if (n.read_at) return
  replica.notifications[n.id] = { ...n, read_at: new Date().toISOString() }
  void api(`/notifications/${n.id}/read`, { method: 'POST' })
}

/**
 * Avisos de vencimiento y de recordatorio con acciones (docs/notificaciones.md): completar la
 * tarjeta o posponerla un día (el vencimiento, o el recordatorio personal). La tarjeta puede no
 * estar en la réplica: entonces se manda la operación sin más.
 */
function actionable(n: AppNotification): boolean {
  if (!n.card || (n.type !== 'card.due_soon' && n.type !== 'card.reminder')) return false
  return !replica.cards[n.card.id]?.completed_at
}

function complete(n: AppNotification): void {
  const live = replica.cards[n.card!.id]
  if (live) actions.completeCard(live, true)
  else ops.run('card.complete', { entityId: n.card!.id, data: { completed: true } })
  markRead(n)
  ui.notify(t('notifications.completedCard', { card: n.card!.title }), { color: 'success' })
}

function postpone(n: AppNotification): void {
  const id = n.card!.id
  const live = replica.cards[id]
  if (n.type === 'card.reminder') {
    actions.setReminder(id, remindAgain())
  } else {
    const due = live?.due_at ?? n.due_at
    if (!due) return
    const next = snoozeDue(due, 'day')
    if (live) actions.updateCard(live, { due_at: next })
    else ops.run('card.update', { entityId: id, data: { due_at: next } })
  }
  markRead(n)
  ui.notify(n.type === 'card.reminder' ? t('notifications.remindAgain') : t('notifications.postponed', { card: n.card!.title }))
}

/** Responde a una invitación desde su aviso; el servidor deja el aviso leído y con el resultado. */
async function answer(n: AppNotification, accept: boolean): Promise<void> {
  const invitation = n.invitation!
  answering.value = n.id
  try {
    const result = await api<{ data: { type: string; id: string } } | undefined>(`/invitations/${invitation.id}/${accept ? 'accept' : 'decline'}`, { method: 'POST' })
    await replica.sync()
    if (accept && result) {
      menu.value = false
      await router.push(result.data.type === 'board' ? { name: 'board', params: { boardId: result.data.id } } : { name: 'home' })
    }
  } catch (error) {
    ui.error(error instanceof ApiError ? error.message : t('errors.generic'))
    void replica.sync()
  } finally {
    answering.value = null
  }
}

async function markAll(): Promise<void> {
  const now = new Date().toISOString()
  for (const n of Object.values(replica.notifications)) if (!n.read_at) replica.notifications[n.id] = { ...n, read_at: now }
  await api('/notifications/read', { method: 'POST' })
}

/**
 * Descarta un aviso: desaparece al instante y, si el servidor no lo borra, vuelve a la lista. Un
 * 404 significa que ya no existía (descartado desde otro dispositivo), así que no se restaura.
 */
async function dismiss(n: AppNotification): Promise<void> {
  delete replica.notifications[n.id]
  try {
    await api(`/notifications/${n.id}`, { method: 'DELETE' })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return
    replica.notifications[n.id] = n
    ui.error(error instanceof ApiError ? error.message : t('errors.generic'))
  }
}

/** Descarta todos los avisos de la cuenta, también los que no caben en la lista. */
async function dismissAll(): Promise<void> {
  const previous = { ...replica.notifications }
  replica.notifications = {}
  try {
    await api('/notifications', { method: 'DELETE' })
  } catch (error) {
    // Los que hayan llegado mientras tanto se conservan junto a los restaurados.
    replica.notifications = { ...previous, ...replica.notifications }
    ui.error(error instanceof ApiError ? error.message : t('errors.generic'))
  }
}
</script>

<template>
  <v-menu v-model="menu" location="bottom end" :close-on-content-click="false" max-width="420">
    <template #activator="{ props }">
      <v-btn v-bind="props" icon :aria-label="replica.unreadCount ? $t('nav.notificationsUnread', replica.unreadCount) : $t('nav.notifications')">
        <v-badge :model-value="replica.unreadCount > 0" :content="replica.unreadCount" color="primary" aria-hidden="true">
          <v-icon :icon="mdiBellOutline" />
        </v-badge>
      </v-btn>
    </template>
    <v-card min-width="340">
      <v-card-title class="d-flex align-center">
        {{ $t('notifications.title') }}
        <v-spacer />
        <v-btn v-if="replica.unreadCount" size="small" variant="text" :prepend-icon="mdiCheckAll" @click="markAll">{{ $t('notifications.markAll') }}</v-btn>
        <v-btn v-if="items.length" size="small" variant="text" :prepend-icon="mdiDeleteOutline" @click="dismissingAll = true">{{ $t('notifications.dismissAll') }}</v-btn>
      </v-card-title>
      <v-list v-if="items.length" role="menu" lines="two" max-height="460" class="overflow-y-auto">
        <template v-for="n in items" :key="n.id">
          <v-list-item role="menuitem" :class="{ unread: !n.read_at }" @click="open(n)">
            <template #prepend>
              <v-avatar v-if="n.announcement" :size="36" color="primary" variant="tonal" class="mr-3"><v-icon :icon="mdiBullhornOutline" size="20" /></v-avatar>
              <UserAvatar v-else :user="n.actor ? { ...n.actor, avatar_url: null } : null" :size="36" class="mr-3" />
            </template>
            <v-list-item-title class="text-wrap">{{ text(n) }}</v-list-item-title>
            <v-list-item-subtitle :class="{ announcement: n.announcement }">{{ subtitle(n) }}</v-list-item-subtitle>
            <template #append>
              <v-btn icon size="x-small" variant="text" class="ml-1" :aria-label="$t('notifications.dismiss')" :title="$t('notifications.dismiss')" @click.stop="dismiss(n)">
                <v-icon :icon="mdiClose" />
              </v-btn>
            </template>
          </v-list-item>
          <div v-if="actionable(n)" class="d-flex ga-1 pl-16 pb-2" :class="{ unread: !n.read_at }">
            <v-btn role="menuitem" size="small" variant="tonal" class="text-none" :prepend-icon="mdiCheck" @click="complete(n)">{{ $t('notifications.complete') }}</v-btn>
            <v-btn
              role="menuitem" size="small" variant="text" class="text-none" :prepend-icon="mdiAlarmSnooze"
              :title="n.type === 'card.reminder' ? $t('notifications.remindAgainHint') : undefined" @click="postpone(n)"
            >
              {{ $t('notifications.postpone') }}
            </v-btn>
          </div>
          <div v-if="invitationState(n, now) === 'pending'" class="d-flex ga-1 pl-16 pb-2" :class="{ unread: !n.read_at }">
            <v-btn
              role="menuitem" size="small" variant="tonal" color="primary" class="text-none" :prepend-icon="mdiCheck"
              :loading="answering === n.id" :disabled="answering !== null || !ui.online" @click="answer(n, true)"
            >
              {{ $t('notifications.accept') }}
            </v-btn>
            <v-btn role="menuitem" size="small" variant="text" class="text-none" :prepend-icon="mdiClose" :disabled="answering !== null || !ui.online" @click="answer(n, false)">
              {{ $t('notifications.decline') }}
            </v-btn>
          </div>
        </template>
      </v-list>
      <v-card-text v-else class="text-medium-emphasis">{{ $t('notifications.empty') }}</v-card-text>
      <ConfirmDialog
        v-model="dismissingAll" :title="$t('notifications.dismissAllTitle')" :text="$t('notifications.dismissAllText')" :confirm-label="$t('notifications.dismissAll')"
        @confirm="dismissAll"
      />
    </v-card>
  </v-menu>
</template>

<style scoped>
.announcement { display: block; white-space: pre-line; overflow-wrap: anywhere; }
.unread { background: rgba(var(--v-theme-primary), .08); }
</style>
