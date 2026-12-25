<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiFileDocumentOutline, mdiKeyboardOutline, mdiNewBox, mdiOpenInNew, mdiScaleBalance, mdiShieldLockOutline, mdiSourceBranch } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { BlockedUser, Device, Me } from '@/api/types'
import { config } from '@/config'
import { useServerConfig } from '@/composables/useServerConfig'
import { tintEnabled } from '@/composables/useTint'
import { deviceIcon, deviceTitle } from '@/lib/devices'
import { APP_VERSION } from '@/lib/releases'
import { moderationError } from '@/lib/moderation'
import { uploadErrorMessage } from '@/lib/uploads'
import { useModerationStore } from '@/stores/moderation'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import UserAvatar from '@/components/common/UserAvatar.vue'

// «Licencias de terceros»: el diálogo y su inventario se descargan al abrirlo por primera vez
const LicensesDialog = defineAsyncComponent(() => import('@/components/layout/LicensesDialog.vue'))
const licensesOpen = ref(false)
const licensesWanted = ref(false)

const replica = useReplicaStore()
const ui = useUiStore()
const { t, d } = useI18n()
const me = replica.me!
const form = ref({ name: me.name, username: me.username, bio: me.bio ?? '' })
const errors = ref<Record<string, string[]>>({})
const devices = ref<Device[]>([])
const prefs = ref<Record<string, boolean>>({ mentions: true, comments: true, assigned: true, due_soon: true, card_moved: false, ...me.notification_prefs })
const avatarInput = ref<HTMLInputElement | null>(null)
const server = useServerConfig()

// Personas bloqueadas (se desbloquean aquí) y los textos legales del servidor
const moderation = useModerationStore()
const blockedState = ref<'loading' | 'ready' | 'failed'>('loading')
const unblocking = ref<string | null>(null)
/** El código de esta aplicación (GPL-3.0-or-later). */
const SOURCE_CODE_URL = 'https://github.com/jmtorresc/aediles-web'
const legalLinks = computed(() => [
  { title: t('terms.termsOfUse'), href: server.value?.terms_url, icon: mdiFileDocumentOutline },
  { title: t('terms.privacy'), href: server.value?.privacy_url, icon: mdiShieldLockOutline },
  // GPL: quien usa la web tiene que saber dónde está su código
  { title: t('settings.sourceCode'), href: SOURCE_CODE_URL, icon: mdiSourceBranch },
].filter((link): link is { title: string; href: string; icon: string } => !!link.href))

async function loadBlocked(): Promise<void> {
  if (!moderation.available) return
  blockedState.value = 'loading'
  try {
    await moderation.loadBlocked()
    blockedState.value = 'ready'
  } catch {
    blockedState.value = 'failed'
  }
}

async function unblock(person: BlockedUser): Promise<void> {
  unblocking.value = person.id
  try {
    await moderation.unblock(person)
    ui.notify(t('moderation.unblocked', { name: person.name }), { color: 'success' })
  } catch (failure) {
    ui.error(moderationError(failure, t))
  } finally {
    unblocking.value = null
  }
}

onMounted(async () => {
  void loadBlocked()
  devices.value = (await api<{ data: Device[] }>('/me/devices')).data
})

async function save(changes: Record<string, unknown>): Promise<void> {
  errors.value = {}
  try {
    replica.me = (await api<{ data: Me }>('/me', { method: 'PATCH', body: changes })).data
    ui.notify(t('settings.saved'), { color: 'success' })
  } catch (error) {
    if (error instanceof ApiError) errors.value = error.errors
  }
}

async function uploadAvatar(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const body = new FormData()
  body.append('avatar', file)
  try {
    replica.me = (await api<{ data: Me }>('/me/avatar', { method: 'POST', body })).data
  } catch (error) {
    ui.error(uploadErrorMessage(error, t, 'avatar'))
  }
}

async function closeDevice(device: Device): Promise<void> {
  await api(`/me/devices/${device.id}`, { method: 'DELETE' })
  devices.value = devices.value.filter((d) => d.id !== device.id)
}

async function closeOthers(): Promise<void> {
  await api('/me/devices', { method: 'DELETE' })
  devices.value = devices.value.filter((d) => d.current)
}
</script>

<template>
  <v-container max-width="760" class="py-8">
    <h1 class="text-headline-small font-weight-bold mb-6">{{ $t('settings.title') }}</h1>

    <v-card class="mb-6" :title="$t('settings.profile')">
      <v-card-text>
        <div class="d-flex align-center ga-4 mb-6">
          <UserAvatar :user="replica.me" :size="72" />
          <v-btn variant="tonal" class="text-none" @click="avatarInput?.click()">{{ $t('settings.changeAvatar') }}</v-btn>
          <input ref="avatarInput" type="file" accept="image/png,image/jpeg,image/webp" hidden @change="uploadAvatar" />
        </div>
        <v-text-field v-model="form.name" :label="$t('common.name')" :error-messages="errors.name" maxlength="120" />
        <v-text-field v-model="form.username" :label="$t('settings.username')" :error-messages="errors.username" prefix="@" maxlength="32" />
        <v-textarea v-model="form.bio" :label="$t('settings.bio')" rows="2" auto-grow maxlength="500" />
        <v-btn color="primary" variant="flat" @click="save({ name: form.name, username: form.username, bio: form.bio || null })">{{ $t('common.save') }}</v-btn>
      </v-card-text>
    </v-card>

    <v-card class="mb-6" :title="$t('settings.appearance')">
      <v-card-text>
        <v-select
          :model-value="replica.me?.locale" :label="$t('settings.language')"
          :items="[{ value: 'es', title: 'Español' }, { value: 'en', title: 'English' }]" @update:model-value="(locale) => save({ locale })"
        />
        <v-select
          :model-value="replica.me?.theme" :label="$t('nav.theme')"
          :items="(['system', 'light', 'dark'] as const).map((v) => ({ value: v, title: $t(`theme.${v}`) }))" @update:model-value="(theme) => save({ theme })"
        />
        <v-switch
          :model-value="replica.me?.colorblind_mode" color="primary" :label="$t('settings.colorblind')" :hint="$t('settings.colorblindHint')" persistent-hint
          @update:model-value="(v) => save({ colorblind_mode: !!v })"
        />
        <v-switch v-model="tintEnabled" color="primary" :label="$t('settings.tint')" :hint="$t('settings.tintHint')" persistent-hint class="mt-2" />
      </v-card-text>
    </v-card>

    <v-card class="mb-6" :title="$t('settings.notifications')">
      <v-card-text>
        <v-select
          :model-value="replica.me?.email_notifications" :label="$t('settings.emailFrequency')"
          :items="(['never', 'periodic', 'instant'] as const).map((v) => ({ value: v, title: $t(`settings.${v}`) }))"
          @update:model-value="(v) => save({ email_notifications: v })"
        />
        <v-switch
          v-for="key in ['mentions', 'comments', 'assigned', 'due_soon', 'card_moved']" :key="key" v-model="prefs[key]" color="primary"
          :label="$t(`settings.${key}`)" hide-details density="compact" @update:model-value="save({ notification_prefs: prefs })"
        />
      </v-card-text>
    </v-card>

    <v-card class="mb-6" :title="$t('settings.sessions')" :subtitle="$t('settings.sessionsHint')">
      <v-list>
        <v-list-item
          v-for="dev in devices" :key="dev.id" :title="deviceTitle(dev, t)" :prepend-icon="deviceIcon(dev)"
          :subtitle="`${dev.last_ip ?? ''}${dev.last_seen_at ? ' · ' + d(new Date(dev.last_seen_at), 'long') : ''}`"
        >
          <template #append>
            <v-chip v-if="dev.current" size="small" color="success" variant="tonal">{{ $t('settings.current') }}</v-chip>
            <v-btn v-else variant="text" color="error" size="small" @click="closeDevice(dev)">{{ $t('settings.closeSession') }}</v-btn>
          </template>
        </v-list-item>
      </v-list>
      <v-card-actions v-if="devices.length > 1"><v-btn variant="text" @click="closeOthers">{{ $t('settings.closeOthers') }}</v-btn></v-card-actions>
    </v-card>

    <v-card v-if="moderation.available" class="mb-6" :title="$t('moderation.blockedPeople')" :subtitle="$t('moderation.blockedHint')">
      <v-progress-linear v-if="blockedState === 'loading' && !moderation.blockedPeople" indeterminate color="primary" :aria-label="$t('common.loading')" />
      <v-card-text v-if="blockedState === 'failed'" class="d-flex align-center flex-wrap ga-3">
        <span class="text-medium-emphasis">{{ $t('moderation.loadFailed') }}</span>
        <v-btn variant="tonal" size="small" class="text-none" @click="loadBlocked">{{ $t('common.retry') }}</v-btn>
      </v-card-text>
      <template v-else-if="moderation.blockedPeople">
        <v-list v-if="moderation.blockedPeople.length">
          <v-list-item v-for="person in moderation.blockedPeople" :key="person.id" :title="person.name" :subtitle="`@${person.username}`">
            <template #prepend><UserAvatar :user="person" :size="36" class="mr-3" /></template>
            <template #append>
              <v-btn
                variant="text" size="small" class="text-none" :loading="unblocking === person.id" :aria-label="$t('moderation.unblock', { name: person.name })"
                @click="unblock(person)"
              >
                {{ $t('moderation.unblockShort') }}
              </v-btn>
            </template>
          </v-list-item>
        </v-list>
        <v-card-text v-else class="text-medium-emphasis">{{ $t('moderation.noneBlocked') }}</v-card-text>
      </template>
    </v-card>

    <v-card class="mb-6" :title="$t('settings.security')" :subtitle="$t('settings.securityHint')">
      <v-card-actions>
        <v-btn :href="`${config.apiUrl}/cuenta`" target="_blank" rel="noopener" :append-icon="mdiOpenInNew" variant="tonal" class="text-none">{{ $t('nav.account') }}</v-btn>
        <v-btn :href="`${config.apiUrl}/cuenta#borrar-datos`" target="_blank" rel="noopener" :append-icon="mdiOpenInNew" variant="text" color="error" class="text-none">{{ $t('settings.eraseData') }}</v-btn>
        <v-btn :href="`${config.apiUrl}/cuenta#eliminar-cuenta`" target="_blank" rel="noopener" :append-icon="mdiOpenInNew" variant="text" color="error" class="text-none">{{ $t('settings.deleteAccount') }}</v-btn>
      </v-card-actions>
    </v-card>

    <v-card :title="$t('settings.about')">
      <v-list density="compact">
        <v-list-item :title="$t('settings.webVersion')" :subtitle="APP_VERSION" />
        <v-list-item :title="$t('settings.serverVersion')" :subtitle="server?.server_version ?? '—'" />
      </v-list>
      <!-- Fuera de la lista: una lista de datos no admite enlaces dentro (aria-required-children) -->
      <div v-if="legalLinks.length" class="d-flex flex-wrap ga-2 px-4 pb-2">
        <v-btn
          v-for="link in legalLinks" :key="link.href" variant="text" class="text-none" :href="link.href" target="_blank" rel="noopener"
          :prepend-icon="link.icon" :append-icon="mdiOpenInNew"
        >
          {{ link.title }}
        </v-btn>
      </div>
      <v-card-actions>
        <v-btn variant="tonal" class="text-none" :prepend-icon="mdiNewBox" @click="ui.releaseNotesOpen = true">{{ $t('releases.title') }}</v-btn>
        <v-btn variant="text" class="text-none" :prepend-icon="mdiKeyboardOutline" @click="ui.shortcutsOpen = true">{{ $t('shortcuts.title') }}</v-btn>
        <v-btn variant="text" class="text-none" :prepend-icon="mdiScaleBalance" @click="licensesWanted = licensesOpen = true">{{ $t('licenses.title') }}</v-btn>
      </v-card-actions>
    </v-card>
    <LicensesDialog v-if="licensesWanted" v-model="licensesOpen" />
  </v-container>
</template>
