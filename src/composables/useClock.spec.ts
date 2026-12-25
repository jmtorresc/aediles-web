import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { CLOCK_INTERVAL_MS, useClock } from './useClock'

describe('reloj compartido', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-04T10:00:00Z') }))
  afterEach(() => vi.useRealTimers())

  it('avanza cada minuto y al volver a la pestaña, y se para sin nadie que lo use', () => {
    const scope = effectScope()
    const now = scope.run(() => useClock())!
    const start = now.value
    vi.advanceTimersByTime(CLOCK_INTERVAL_MS)
    expect(now.value - start).toBe(CLOCK_INTERVAL_MS)

    vi.setSystemTime(new Date('2027-01-04T12:00:00Z'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(new Date(now.value).toISOString()).toBe('2027-01-04T12:00:00.000Z')

    scope.stop()
    const stopped = now.value
    vi.advanceTimersByTime(5 * CLOCK_INTERVAL_MS)
    expect(now.value).toBe(stopped)
  })
})
