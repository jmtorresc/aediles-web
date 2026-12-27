import { watch } from 'vue'
import { api } from '@/api/http'
import { i18n, type Locale } from '@/plugins/i18n'
import { vuetify } from '@/plugins/vuetify'
import { clearBoardImages } from '@/composables/useBoardBackground'
import { clearBoardPrefs } from '@/composables/useBoardPrefs'
import { clearCoverImages } from '@/composables/useCardCover'
import { clearInlineImages } from '@/composables/useInlineImages'
import { clearDrafts } from '@/lib/drafts'
import { connectRealtime, disconnectRealtime } from '@/realtime/echo'
import { useAuthStore } from '@/stores/auth'
import { useModerationStore } from '@/stores/moderation'
import { useOpsStore } from '@/stores/ops'
import { usePresenceStore } from '@/stores/presence'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { config } from '@/config'

/**
 * Ciclo de vida de una sesión: arranque de la réplica, tiempo real y resincronización
 * al reconectar, al volver a la pestaña y cada 5 minutos (docs/sincronizacion.md).
 */
let periodic: ReturnType<typeof setInterval> | undefined
let started = false
let ending = false
let watchers: (() => void)[] = []

export async function startSession(): Promise<void> {
  if (started) return
  started = true
  try {
    await start()
  } catch (error) {
    // «Reintentar» tiene que poder empezar de nuevo
    stop()
    throw error
  }
}

async function start(): Promise<void> {
  const auth = useAuthStore()
  const replica = useReplicaStore()
  const ui = useUiStore()

  await replica.bootstrap()
  applyPreferences()
  watchers.push(watch(() => [replica.me?.locale, replica.me?.theme], applyPreferences))
  // Sesión cerrada desde otro dispositivo, contraseña cambiada o refresh token caducado: no se
  // quedan los datos en pantalla ni el tiempo real abierto
  watchers.push(watch(() => auth.status, (status) => {
    if (status === 'anonymous' && started && !ending) expireSession()
  }))

  await connectRealtime({
    userId: replica.me!.id,
    getToken: () => auth.getToken(),
    onChange: (item) => replica.applyChange(item),
    onPresence: (event) => usePresenceStore().applyEvent(event),
    onState: (state, reconnected) => {
      ui.realtime = state
      if (reconnected) void replica.sync()
    },
  }).catch(() => {
    ui.realtime = 'unavailable'
  })

  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onOnline)
  window.addEventListener('beforeunload', onBeforeUnload)
  periodic = setInterval(() => void replica.sync().catch(() => {}), 5 * 60_000)
}

function expireSession(): void {
  stop()
  // La sesión se ha cerrado desde fuera (otro dispositivo, cambio de contraseña): lo que la
  // cuenta dejó en el navegador se va con ella
  clearDrafts()
  clearBoardPrefs()
  const here = window.location.pathname + window.location.search
  window.location.assign(`/bienvenida?redirect=${encodeURIComponent(here)}`)
}

export async function endSession(): Promise<void> {
  const auth = useAuthStore()
  ending = true
  // Si la API no responde (sin red, límite de peticiones), la sesión se cierra igual en este
  // navegador: los tokens ya se han olvidado y /salir cierra la de la cuenta. Quedarse a medias
  // dejaría los datos en pantalla y la sesión del servidor abierta, sin forma de repetirlo.
  await auth.logout(() => api('/me/devices/current', { method: 'DELETE' })).catch(() => {})
  stop()
  // Los borradores de comentarios son de esta cuenta: no se quedan en el navegador
  clearDrafts()
  clearBoardPrefs()
  // Cierra también la sesión de la cuenta en este navegador y vuelve a la bienvenida
  const back = `${window.location.origin}/bienvenida`
  window.location.assign(`${config.apiUrl}/salir?return=${encodeURIComponent(back)}`)
}

function stop(): void {
  started = false
  watchers.forEach((unwatch) => unwatch())
  watchers = []
  clearInterval(periodic)
  window.removeEventListener('beforeunload', onBeforeUnload)
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('online', onOnline)
  usePresenceStore().reset()
  useModerationStore().reset()
  disconnectRealtime()
  useReplicaStore().reset()
  clearBoardImages()
  clearCoverImages()
  clearInlineImages()
}

function onVisible(): void {
  if (document.visibilityState === 'visible') void useReplicaStore().sync().catch(() => {})
}

/** Con cambios sin enviar (sin conexión), el navegador pregunta antes de cerrar o recargar. */
function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (useOpsStore().queue.length > 0) event.preventDefault()
}

function onOnline(): void {
  useUiStore().online = true
  void useOpsStore().flush()
  void useReplicaStore().sync().catch(() => {})
}

function applyPreferences(): void {
  const me = useReplicaStore().me
  if (!me) return
  const locale = (me.locale === 'en' ? 'en' : 'es') as Locale
  i18n.global.locale.value = locale
  vuetify.locale.current.value = locale
  document.documentElement.lang = locale
  vuetify.theme.change(me.theme === 'light' || me.theme === 'dark' ? me.theme : 'system')
}
