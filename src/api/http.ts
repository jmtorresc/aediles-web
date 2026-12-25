import { config } from '@/config'

/** Error de la API con el mensaje y los errores de validación que devuelve Laravel. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: Record<string, string[]> = {},
    public code?: string,
  ) {
    super(message)
  }
}

/** Código del 403 de cualquier escritura mientras no se acepten los términos de uso vigentes. */
export const TERMS_REQUIRED = 'terms_required'

/** ¿Es el rechazo por no haber aceptado los términos? (La operación sigue siendo válida.) */
export function isTermsRequired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === TERMS_REQUIRED
}

interface AuthHooks {
  getToken: () => Promise<string | null>
  onUnauthorized: () => Promise<boolean>
  /** El servidor ha rechazado una escritura porque faltan por aceptar los términos de uso. */
  onTermsRequired?: () => void
}

let hooks: AuthHooks = {
  getToken: async () => null,
  onUnauthorized: async () => false,
}

export function configureHttp(next: AuthHooks): void {
  hooks = next
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | undefined | null>
  signal?: AbortSignal
  /** Reintento tras renovar el token (uso interno). */
  retried?: boolean
}

/** Segmento de ruta de la API: una palabra («cards») o un identificador (UUID, token). */
const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/

/**
 * URL de la API v1. La ruta solo admite palabras e identificadores (sin «..», «?» ni «#») y la
 * consulta va en `query`: un parámetro de la dirección de la web (/b/:boardId, /invitaciones/:token)
 * no puede llevar la petición, con el token, a otra ruta ni añadirle parámetros.
 */
export function apiUrl(path: string, query: RequestOptions['query'] = {}): URL {
  const segments = path.replace(/^\/+|\/+$/g, '').split('/')
  if (!segments.every((segment) => SAFE_SEGMENT.test(segment))) {
    throw new ApiError(400, `Ruta de la API no válida: ${path}`)
  }
  const url = new URL(`${config.apiUrl}/api/v1/${segments.join('/')}`)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
  }
  return url
}

/** Petición a la API v1 con el token Bearer; renueva el token una vez ante un 401. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = apiUrl(path, options.query)
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = await hooks.getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let body: BodyInit | undefined
  if (options.body instanceof FormData) body = options.body
  else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  const response = await fetch(url, { method: options.method ?? 'GET', headers, body, signal: options.signal, credentials: 'omit' })

  if (response.status === 401 && !options.retried && (await hooks.onUnauthorized())) {
    return api<T>(path, { ...options, retried: true })
  }
  if (response.status === 204) return undefined as T
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 403 && payload.code === TERMS_REQUIRED) hooks.onTermsRequired?.()
    throw new ApiError(response.status, payload.message ?? response.statusText, payload.errors ?? {}, payload.code)
  }
  return payload as T
}

/**
 * Descarga binaria con el token Bearer (las imágenes de fondo de los tableros, que no tienen URL
 * firmada); renueva el token una vez ante un 401.
 */
export async function apiBlob(path: string, options: Pick<RequestOptions, 'query' | 'signal' | 'retried'> = {}): Promise<Blob> {
  const url = apiUrl(path, options.query)
  const headers: Record<string, string> = {}
  const token = await hooks.getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(url, { headers, signal: options.signal, credentials: 'omit' })
  if (response.status === 401 && !options.retried && (await hooks.onUnauthorized())) {
    return apiBlob(path, { ...options, retried: true })
  }
  if (!response.ok) throw new ApiError(response.status, response.statusText)
  return response.blob()
}

/**
 * Descarga de un fichero con el token Bearer (exportar un tablero), con el nombre que propone el
 * servidor en `Content-Disposition` si el navegador deja leerlo (en el mismo origen sí; entre
 * orígenes distintos, solo si la API lo expone por CORS).
 */
export async function apiDownload(path: string, options: Pick<RequestOptions, 'query' | 'signal' | 'retried'> = {}): Promise<{ blob: Blob; filename: string | null }> {
  const url = apiUrl(path, options.query)
  const headers: Record<string, string> = {}
  const token = await hooks.getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(url, { headers, signal: options.signal, credentials: 'omit' })
  if (response.status === 401 && !options.retried && (await hooks.onUnauthorized())) {
    return apiDownload(path, { ...options, retried: true })
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new ApiError(response.status, payload.message ?? response.statusText, payload.errors ?? {}, payload.code)
  }
  return { blob: await response.blob(), filename: filenameOf(response.headers.get('Content-Disposition')) }
}

/** Nombre de fichero de `Content-Disposition` (`filename*=UTF-8''…` o `filename="…"`), sin rutas. */
export function filenameOf(header: string | null): string | null {
  if (!header) return null
  const extended = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header)
  let name: string | null = null
  if (extended?.[1]) {
    try {
      name = decodeURIComponent(extended[1].trim())
    } catch {
      name = null
    }
  }
  name ??= /filename\s*=\s*"([^"]*)"/.exec(header)?.[1] ?? /filename\s*=\s*([^;]+)/.exec(header)?.[1]?.trim() ?? null
  // Solo el nombre: nada de carpetas ni caracteres de control
  const clean = name?.split(/[/\\]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return clean ? clean : null
}

