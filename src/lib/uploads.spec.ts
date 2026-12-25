import { describe, expect, it, vi } from 'vitest'

vi.mock('@/config', () => ({ config: { apiUrl: 'https://api.example.org' } }))

import { ApiError } from '@/api/http'
import { gzip, uploadErrorMessage } from './uploads'

const t = (key: string) => `«${key}»`

describe('uploadErrorMessage', () => {
  it('explica el 413 de un proxy o de PHP en vez de enseñar «Payload Too Large»', () => {
    expect(uploadErrorMessage(new ApiError(413, 'Payload Too Large'), t)).toBe('«errors.tooLarge»')
    expect(uploadErrorMessage(new ApiError(413, 'The POST data is too large.'), t)).toBe('«errors.tooLarge»')
    expect(uploadErrorMessage(new ApiError(413, ''), t)).toBe('«errors.tooLarge»')
  })

  it('prefiere el error del campo, luego cualquier otro y luego el mensaje', () => {
    const error = new ApiError(422, 'Datos no válidos', { name: ['Falta el nombre'], file: ['Demasiado grande'] })
    expect(uploadErrorMessage(error, t, 'file')).toBe('Demasiado grande')
    expect(uploadErrorMessage(error, t, 'image')).toBe('Falta el nombre')
    expect(uploadErrorMessage(new ApiError(500, 'Server Error'), t)).toBe('Server Error')
    expect(uploadErrorMessage(new ApiError(502, ''), t)).toBe('«errors.generic»')
    expect(uploadErrorMessage(new TypeError('Failed to fetch'), t)).toBe('«errors.generic»')
  })
})

function streamOf(text: string): Blob {
  return { stream: () => new Response(text).body! } as unknown as Blob
}

describe('gzip', () => {
  it('comprime con gzip y se puede descomprimir tal cual', async () => {
    const json = JSON.stringify({ name: 'Tablero', cards: Array.from({ length: 500 }, (_, i) => ({ id: i, name: `Tarjeta ${i}` })) })
    // El Blob de jsdom no tiene stream(), como el de los navegadores: basta con lo que usa gzip()
    const compressed = await gzip(streamOf(json))
    expect(compressed).not.toBeNull()
    const bytes = new Uint8Array(await compressed!.arrayBuffer())
    // Cabecera gzip, la que reconoce la API
    expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b])
    expect(compressed!.size).toBeLessThan(json.length / 4)
    expect(compressed!.type).toBe('application/gzip')
    const back = await new Response(new Response(bytes).body!.pipeThrough(new DecompressionStream('gzip'))).text()
    expect(back).toBe(json)
  })

  it('sin CompressionStream deja el fichero sin comprimir', async () => {
    vi.stubGlobal('CompressionStream', undefined)
    try {
      expect(await gzip(streamOf('{}'))).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
