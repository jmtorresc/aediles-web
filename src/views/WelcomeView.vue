<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { loadServerConfig, registrationOpen } from '@/composables/useServerConfig'
import { useAuthStore } from '@/stores/auth'
import AppLogo from '@/components/common/AppLogo.vue'

const auth = useAuthStore()
const route = useRoute()
const returnTo = computed(() => (typeof route.query.redirect === 'string' && /^\/(?![/\\])/.test(route.query.redirect) ? route.query.redirect : '/'))
// «Crear una cuenta» solo si el servidor admite altas; hasta saberlo no se enseña nada
const registration = ref<'loading' | 'open' | 'closed'>('loading')
// Términos de uso y política de privacidad del servidor, si los publica
const legal = ref<{ terms?: string | null; privacy?: string | null }>({})
onMounted(async () => {
  const server = await loadServerConfig()
  registration.value = registrationOpen(server) ? 'open' : 'closed'
  legal.value = { terms: server?.terms_url, privacy: server?.privacy_url }
})
</script>

<template>
  <v-main class="welcome">
    <v-container class="fill-height d-flex align-center justify-center">
      <v-card max-width="520" class="pa-8 text-center" rounded="xl" elevation="2">
        <AppLogo :size="88" class="mb-6" />
        <h1 class="text-headline-medium font-weight-bold mb-3">{{ $t('welcome.title') }}</h1>
        <p class="text-body-large text-medium-emphasis mb-8">{{ $t('welcome.body') }}</p>
        <v-alert v-if="route.query.error" type="error" variant="tonal" class="mb-6 text-left">{{ $t('welcome.error') }}</v-alert>
        <div class="d-flex flex-column ga-3">
          <v-btn color="primary" size="large" variant="flat" @click="auth.login({ returnTo })">{{ $t('welcome.login') }}</v-btn>
          <v-btn v-if="registration === 'open'" size="large" variant="tonal" @click="auth.login({ returnTo, register: true })">{{ $t('welcome.register') }}</v-btn>
          <p v-else-if="registration === 'closed'" class="text-body-medium text-medium-emphasis mt-1">{{ $t('welcome.registrationClosed') }}</p>
        </div>
        <p v-if="legal.terms || legal.privacy" class="legal text-body-small text-medium-emphasis mt-8 mb-0">
          <a v-if="legal.terms" :href="legal.terms" target="_blank" rel="noopener">{{ $t('terms.termsOfUse') }}</a>
          <span v-if="legal.terms && legal.privacy" aria-hidden="true"> · </span>
          <a v-if="legal.privacy" :href="legal.privacy" target="_blank" rel="noopener">{{ $t('terms.privacy') }}</a>
        </p>
      </v-card>
    </v-container>
  </v-main>
</template>

<style scoped>
.legal a { color: inherit; }
.welcome { background: linear-gradient(160deg, rgba(var(--v-theme-secondary), .14), rgba(var(--v-theme-primary), .12)); }
</style>
