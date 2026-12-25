import { afterEach, describe, expect, it, vi } from 'vitest'

const apiBlob = vi.fn()
vi.mock('@/api/http', () => ({ apiBlob: (...args: unknown[]) => apiBlob(...args) }))

import { clearCoverImages, coverImageUrl } from './useCardCover'

const card = '01a27d4f-bd01-733b-a955-158d35463b0d'
const attachment = '01a28329-b1bb-72d9-b9ff-a571d0507294'
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('coverImageUrl', () => {
  afterEach(() => {
    clearCoverImages()
    apiBlob.mockReset()
    vi.useRealTimers()
  })

  it('descarga la miniatura una vez con el token y la guarda por adjunto', async () => {
    const createObjectURL = vi.fn(() => 'blob:https://web.example.org/c')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
    apiBlob.mockResolvedValue(new Blob(['webp']))

    expect(coverImageUrl(card, attachment)).toBeNull()
    coverImageUrl(card, attachment)
    await flush()
    expect(apiBlob).toHaveBeenCalledTimes(1)
    expect(apiBlob).toHaveBeenCalledWith(`/cards/${card}/cover/${attachment}`)
    expect(coverImageUrl(card, attachment)).toBe('blob:https://web.example.org/c')
    // Otra tarjeta (una espejo) con el mismo adjunto no la vuelve a pedir
    expect(coverImageUrl('01a27d4f-0000-7000-8000-000000000000', attachment)).toBe('blob:https://web.example.org/c')
    expect(apiBlob).toHaveBeenCalledTimes(1)

    clearCoverImages()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:https://web.example.org/c')
  })

  it('vuelve a intentarlo pronto si falla (la portada nueva aún no ha llegado al servidor)', async () => {
    vi.useFakeTimers()
    apiBlob.mockRejectedValue(new Error('404'))
    expect(coverImageUrl(card, attachment)).toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    expect(apiBlob).toHaveBeenCalledTimes(1)
    // El primer reintento, a los 2 s; el segundo, a los 5 s más
    await vi.advanceTimersByTimeAsync(2_000)
    coverImageUrl(card, attachment)
    expect(apiBlob).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(4_000)
    coverImageUrl(card, attachment)
    expect(apiBlob).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1_000)
    coverImageUrl(card, attachment)
    expect(apiBlob).toHaveBeenCalledTimes(3)
  })
})
