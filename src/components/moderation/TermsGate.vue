<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiFlagOutline, mdiHandBackRightOffOutline, mdiLockOutline, mdiOpenInNew } from '@mdi/js'
import { useServerConfig } from '@/composables/useServerConfig'
import { moderationError } from '@/lib/moderation'
import { endSession } from '@/session'
import { useModerationStore } from '@/stores/moderation'
import AppLogo from '@/components/common/AppLogo.vue'

/**
 * Puerta de términos: antes de usar Aediles (y cada vez que cambian los términos) hay que
 * aceptarlos. No se puede cerrar: solo aceptar o cerrar la sesión. Mientras tanto se puede leer,
 * pero el servidor rechaza cualquier escritura.
 */
const moderation = useModerationStore()
const server = useServerConfig()
const { t } = useI18n()
const accepting = ref(false)
const leaving = ref(false)
const error = ref('')

const RULES = [
  { icon: mdiLockOutline, text: 'terms.ruleYours' },
  { icon: mdiHandBackRightOffOutline, text: 'terms.ruleRespect' },
  { icon: mdiFlagOutline, text: 'terms.ruleReport' },
] as const

async function accept(): Promise<void> {
  if (accepting.value) return
  error.value = ''
  accepting.value = true
  try {
    await moderation.acceptTerms()
  } catch (failure) {
    error.value = moderationError(failure, t)
  } finally {
    accepting.value = false
  }
}

async function signOut(): Promise<void> {
  leaving.value = true
  try {
    await endSession()
  } catch {
    leaving.value = false
    error.value = t('moderation.offline')
  }
}
</script>

<template>
  <v-dialog :model-value="moderation.termsPending" persistent no-click-animation max-width="520" scrollable opacity="0.72" aria-labelledby="terms-gate-title">
    <v-card rounded="xl" class="terms-gate">
      <v-card-text class="pa-6 pa-sm-8">
        <div class="text-center">
          <AppLogo :size="56" class="mb-4" />
          <h2 id="terms-gate-title" class="text-headline-small font-weight-bold mb-2">{{ $t('terms.title') }}</h2>
          <p class="text-body-large text-medium-emphasis mb-6">{{ $t('terms.intro') }}</p>
        </div>

        <ul class="rules">
          <li v-for="rule in RULES" :key="rule.text" class="d-flex align-center ga-4">
            <v-avatar color="primary" variant="tonal" size="44" rounded="lg" aria-hidden="true"><v-icon :icon="rule.icon" size="24" /></v-avatar>
            <span class="text-body-large">{{ $t(rule.text) }}</span>
          </li>
        </ul>

        <div class="d-flex flex-wrap justify-center ga-1 mb-6">
          <v-btn v-if="server?.terms_url" :href="server.terms_url" target="_blank" rel="noopener" variant="text" color="primary" class="text-none" :append-icon="mdiOpenInNew">
            {{ $t('terms.read') }}
          </v-btn>
          <v-btn v-if="server?.privacy_url" :href="server.privacy_url" target="_blank" rel="noopener" variant="text" color="primary" class="text-none" :append-icon="mdiOpenInNew">
            {{ $t('terms.privacy') }}
          </v-btn>
        </div>

        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-4" role="alert">{{ error }}</v-alert>

        <v-btn color="primary" variant="flat" size="large" block class="text-none mb-2" :loading="accepting" :disabled="leaving" @click="accept">
          {{ $t('terms.accept') }}
        </v-btn>
        <v-btn variant="text" block class="text-none" :loading="leaving" :disabled="accepting" @click="signOut">{{ $t('nav.logout') }}</v-btn>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.rules { list-style: none; padding: 0; margin: 0 0 24px; display: grid; gap: 16px; }
</style>
