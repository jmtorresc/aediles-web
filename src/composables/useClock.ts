import { onScopeDispose, ref, type Ref } from 'vue'

/**
 * Hora actual compartida, que avanza cada minuto y al volver a la pestaña: lo que depende de
 * la hora (el filtro «Vencidas», el color de los vencimientos) se recalcula solo aunque nadie
 * toque nada. Solo corre mientras alguien la usa.
 */
const now = ref(Date.now())
let users = 0
let timer: ReturnType<typeof setInterval> | undefined

function tick(): void {
  now.value = Date.now()
}

function onVisible(): void {
  if (document.visibilityState === 'visible') tick()
}

export const CLOCK_INTERVAL_MS = 60_000

export function useClock(): Readonly<Ref<number>> {
  if (users++ === 0) {
    tick()
    timer = setInterval(tick, CLOCK_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisible)
  }
  onScopeDispose(() => {
    if (--users === 0) {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  })
  return now
}
