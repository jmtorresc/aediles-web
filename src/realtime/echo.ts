import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import { config } from '@/config'
import type { ChangeItem } from '@/api/types'
import type { PresenceEvent } from '@/stores/presence'

/**
 * Tiempo real con Reverb (protocolo Pusher). Un único canal privado por usuario; la
 * autorización usa el token Bearer de la API (docs/sincronizacion.md#tiempo-real).
 */
interface RealtimeConfig { key: string; host: string; port: number; scheme: 'http' | 'https' }

let echo: Echo<'reverb'> | null = null

export async function connectRealtime(options: {
  userId: string
  getToken: () => Promise<string | null>
  onChange: (item: ChangeItem) => void
  /** Quién ve un tablero (docs/sincronizacion.md#presencia). */
  onPresence?: (event: PresenceEvent) => void
  onState: (state: 'connecting' | 'connected' | 'unavailable', reconnected: boolean) => void
}): Promise<void> {
  disconnectRealtime()
  const settings = (await (await fetch(`${config.apiUrl}/api/v1/config`)).json()).realtime as RealtimeConfig
  ;(window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher

  echo = new Echo({
    broadcaster: 'reverb',
    key: settings.key,
    wsHost: settings.host,
    wsPort: settings.port,
    wssPort: settings.port,
    forceTLS: settings.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel: { name: string }) => ({
      authorize: (socketId: string, callback: (error: Error | null, data: { auth: string } | null) => void) => {
        void (async () => {
          try {
            const token = await options.getToken()
            const response = await fetch(`${config.apiUrl}/broadcasting/auth`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({ socket_id: socketId, channel_name: channel.name }),
            })
            if (!response.ok) throw new Error(`auth ${response.status}`)
            callback(null, await response.json())
          } catch (error) {
            callback(error as Error, null)
          }
        })()
      },
    }),
  })

  let wasConnected = false
  const connection = echo.connector.pusher.connection
  connection.bind('state_change', ({ current }: { current: string }) => {
    if (current === 'connected') {
      options.onState('connected', wasConnected)
      wasConnected = true
    } else if (current === 'unavailable' || current === 'failed') {
      options.onState('unavailable', false)
    } else if (current === 'connecting') {
      options.onState('connecting', false)
    }
  })

  const channel = echo.private(`user.${options.userId}`).listen('.change', options.onChange)
  if (options.onPresence) channel.listen('.presence', options.onPresence)
}

export function disconnectRealtime(): void {
  echo?.disconnect()
  echo = null
}
