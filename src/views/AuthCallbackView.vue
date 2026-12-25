<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

onMounted(async () => {
  let returnTo: string
  try {
    returnTo = await auth.handleCallback(new URLSearchParams(window.location.search))
  } catch (error) {
    // Recarga de una vuelta ya procesada: si la sesión del servidor sigue abierta, se recupera
    // en silencio (restore no lo repite si acaba de intentarlo)
    if (error instanceof Error && error.message === 'stale') {
      await auth.restore('/')
      await router.replace({ name: 'welcome' })
      return
    }
    // Fallo de OAuth (state distinto, código caducado…): se vuelve a la bienvenida
    auth.clear()
    await router.replace({ name: 'welcome', query: { error: '1' } })
    return
  }
  // Un fallo al cargar la página de destino no es un fallo de inicio de sesión
  await router.replace(auth.isAuthenticated ? returnTo : { name: 'welcome', query: { redirect: returnTo } })
})
</script>

<template>
  <v-main class="d-flex align-center justify-center fill-height">
    <v-progress-circular indeterminate color="primary" :aria-label="$t('common.loading')" />
  </v-main>
</template>
