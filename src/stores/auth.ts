import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { config } from '@/config'
import { challengeFor, randomString } from '@/auth/pkce'
import { i18n } from '@/plugins/i18n'

/**
 * Sesión OAuth de la web (docs/seguridad.md):
 *  - Authorization Code + PKCE S256 con el cliente público «web».
 *  - Los tokens viven SOLO en memoria. Al recargar se pide un código en silencio
 *    (prompt=none) usando la sesión del servidor de autorización.
 *  - El verificador y el `state` se guardan en sessionStorage solo durante la redirección.
 *  - En localStorage solo hay un identificador aleatorio del navegador (no es un token ni da
 *    acceso): la API lo usa para que recargar no cree otra sesión con su aviso por correo.
 */
interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
}

const PENDING_KEY = 'aediles.oauth.pending'
const SILENT_KEY = 'aediles.oauth.silent-tried'
const SILENT_RETRY_MS = 30_000

interface PendingAuth {
  verifier: string
  state: string
  returnTo: string
  silent: boolean
}

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null)
  const refreshToken = ref<string | null>(null)
  const expiresAt = ref(0)
  const status = ref<'unknown' | 'authenticated' | 'anonymous'>('unknown')
  let refreshing: Promise<boolean> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const isAuthenticated = computed(() => status.value === 'authenticated')

  /** Redirige al servidor de autorización. Con `silent` no muestra pantallas (prompt=none). */
  async function login(options: { silent?: boolean; returnTo?: string; register?: boolean } = {}): Promise<never> {
    if (!options.silent) sessionStorage.removeItem(SILENT_KEY)
    const pending: PendingAuth = {
      verifier: randomString(48),
      state: randomString(24),
      returnTo: options.returnTo ?? window.location.pathname + window.location.search,
      silent: options.silent ?? false,
    }
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: '',
      state: pending.state,
      code_challenge: await challengeFor(pending.verifier),
      code_challenge_method: 'S256',
      // Las pantallas de cuenta (inicio de sesión, registro…) salen en el idioma de la web
      ui_locales: i18n.global.locale.value,
    })
    if (pending.silent) params.set('prompt', 'none')
    else if (options.register) params.set('prompt', 'create')
    window.location.assign(`${config.apiUrl}/oauth/authorize?${params}`)
    return new Promise<never>(() => {})
  }

  /** Procesa /auth/callback. Devuelve la ruta a la que volver. */
  async function handleCallback(query: URLSearchParams): Promise<string> {
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as PendingAuth | null
    sessionStorage.removeItem(PENDING_KEY)
    // Sin petición pendiente: la página se ha recargado después de canjear el código
    if (!pending) throw new Error('stale')
    if (query.get('state') !== pending.state) throw new Error('state')
    if (query.get('error')) {
      // login_required tras prompt=none: no hay sesión en el servidor; se muestra la bienvenida
      status.value = 'anonymous'
      return pending.returnTo
    }
    const tokens = await tokenRequest({
      grant_type: 'authorization_code',
      code: query.get('code') ?? '',
      redirect_uri: config.redirectUri,
      code_verifier: pending.verifier,
      device_name: deviceName(),
      device_key: deviceKey(),
    })
    store(tokens)
    sessionStorage.removeItem(SILENT_KEY)
    return pending.returnTo
  }

  /**
   * Al arrancar sin token: intenta una autorización silenciosa (prompt=none). La marca de
   * tiempo evita repetirla en la misma cadena de redirecciones si el servidor responde
   * que no hay sesión; pasado ese margen (p. ej. al recargar) se vuelve a intentar.
   */
  async function restore(returnTo?: string): Promise<void> {
    if (accessToken.value) return
    const triedAt = Number(sessionStorage.getItem(SILENT_KEY) ?? 0)
    if (Date.now() - triedAt < SILENT_RETRY_MS) {
      status.value = 'anonymous'
      return
    }
    sessionStorage.setItem(SILENT_KEY, String(Date.now()))
    await login({ silent: true, returnTo })
  }

  async function getToken(): Promise<string | null> {
    if (accessToken.value && Date.now() > expiresAt.value - 30_000) await refresh()
    return accessToken.value
  }

  /** Renueva el token (rotación de refresh token). Una sola renovación a la vez. */
  function refresh(): Promise<boolean> {
    if (!refreshToken.value) return Promise.resolve(false)
    refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken.value })
      .then((tokens) => {
        store(tokens)
        return true
      })
      .catch((error: unknown) => {
        // Solo si el servidor la rechaza (revocada o caducada). Sin red se conserva y se reintenta
        if (error instanceof TokenRejected) clear()
        else {
          clearTimeout(timer)
          timer = setTimeout(() => void refresh(), 30_000)
        }
        return false
      })
      .finally(() => {
        refreshing = null
      })
    return refreshing
  }

  /** Cierra la sesión de este dispositivo en la API y olvida los tokens. */
  async function logout(revoke: () => Promise<void>): Promise<void> {
    try {
      await revoke()
    } finally {
      clear()
      sessionStorage.setItem(SILENT_KEY, String(Date.now()))
    }
  }

  function store(tokens: TokenResponse): void {
    accessToken.value = tokens.access_token
    refreshToken.value = tokens.refresh_token
    expiresAt.value = Date.now() + tokens.expires_in * 1000
    status.value = 'authenticated'
    clearTimeout(timer)
    timer = setTimeout(() => void refresh(), Math.max(10_000, tokens.expires_in * 1000 - 60_000))
  }

  function clear(): void {
    clearTimeout(timer)
    accessToken.value = null
    refreshToken.value = null
    expiresAt.value = 0
    status.value = 'anonymous'
  }

  return { accessToken, status, isAuthenticated, login, handleCallback, restore, getToken, refresh, logout, clear }
})

/** El servidor no admite el código o el refresh token: la sesión ha terminado. */
class TokenRejected extends Error {}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch(`${config.apiUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: config.clientId, ...body }),
    credentials: 'omit',
  })
  if (response.status === 400 || response.status === 401) throw new TokenRejected()
  if (!response.ok) throw new Error(`token ${response.status}`)
  return (await response.json()) as TokenResponse
}

const DEVICE_KEY = 'aediles.device'

/**
 * Identificador aleatorio de este navegador, el mismo entre recargas. Sin almacenamiento
 * disponible se genera uno cada vez (y cada inicio de sesión cuenta como una sesión nueva).
 */
function deviceKey(): string {
  try {
    let key = localStorage.getItem(DEVICE_KEY)
    if (!key || !/^[A-Za-z0-9_-]{32,128}$/.test(key)) {
      key = randomString(32)
      localStorage.setItem(DEVICE_KEY, key)
    }
    return key
  } catch {
    return randomString(32)
  }
}

/** Nombre legible de la sesión («Firefox en Linux»), visible en «Sesiones abiertas». */
function deviceName(): string {
  const ua = navigator.userAgent
  const browser = /Firefox\//.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} en ${os}` : browser
}
