<script setup lang="ts">
import { mdiCogOutline, mdiKeyboardOutline, mdiLogout, mdiNewBox, mdiShieldLockOutline, mdiThemeLightDark } from '@mdi/js'
import { api } from '@/api/http'
import type { Me } from '@/api/types'
import { config } from '@/config'
import { endSession } from '@/session'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import UserAvatar from '@/components/common/UserAvatar.vue'

const replica = useReplicaStore()
const ui = useUiStore()

async function setTheme(theme: 'system' | 'light' | 'dark'): Promise<void> {
  if (replica.me) replica.me = { ...replica.me, theme }
  const updated = await api<{ data: Me }>('/me', { method: 'PATCH', body: { theme } })
  replica.me = updated.data
}
</script>

<template>
  <v-menu location="bottom end">
    <template #activator="{ props }">
      <v-btn v-bind="props" icon :aria-label="replica.me?.name">
        <UserAvatar :user="replica.me" :size="34" />
      </v-btn>
    </template>
    <v-list role="menu" min-width="260">
      <v-list-item role="presentation" :title="replica.me?.name" :subtitle="replica.me?.email">
        <template #prepend><UserAvatar :user="replica.me" :size="40" class="mr-3" /></template>
      </v-list-item>
      <v-divider class="my-1" />
      <v-list-item role="menuitem" :prepend-icon="mdiCogOutline" :title="$t('nav.preferences')" :to="{ name: 'settings' }" />
      <v-list-item role="menuitem" :prepend-icon="mdiShieldLockOutline" :title="$t('nav.account')" :href="`${config.apiUrl}/cuenta`" target="_blank" rel="noopener" />
      <v-menu location="start" open-on-hover>
        <template #activator="{ props }">
          <v-list-item v-bind="props" role="menuitem" aria-haspopup="menu" :prepend-icon="mdiThemeLightDark" :title="$t('nav.theme')" />
        </template>
        <v-list role="menu" density="compact">
          <v-list-item
            v-for="theme in (['system', 'light', 'dark'] as const)" :key="theme" role="menuitemradio" :aria-checked="replica.me?.theme === theme"
            :active="replica.me?.theme === theme" :title="$t(`theme.${theme}`)" @click="setTheme(theme)"
          />
        </v-list>
      </v-menu>
      <v-list-item role="menuitem" :prepend-icon="mdiKeyboardOutline" :title="$t('shortcuts.title')" @click="ui.shortcutsOpen = true">
        <template #append><v-kbd>?</v-kbd></template>
      </v-list-item>
      <v-list-item role="menuitem" :prepend-icon="mdiNewBox" :title="$t('releases.title')" @click="ui.releaseNotesOpen = true" />
      <v-divider class="my-1" />
      <v-list-item role="menuitem" :prepend-icon="mdiLogout" :title="$t('nav.logout')" @click="endSession" />
    </v-list>
  </v-menu>
</template>
