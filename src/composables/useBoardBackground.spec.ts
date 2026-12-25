import { afterEach, describe, expect, it, vi } from 'vitest'

const apiBlob = vi.fn()
vi.mock('@/api/http', () => ({ apiBlob: (...args: unknown[]) => apiBlob(...args) }))

import { boardBackgroundStyle, boardImageUrl, clearBoardImages } from './useBoardBackground'

const name = '0123456789abcdef0123456789abcdef'
const board = { id: '01a27d4f-bd01-733b-a955-158d35463b0d', background: { type: 'image', value: name, color: '#204060' } }
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('boardBackgroundStyle', () => {
  afterEach(() => {
    clearBoardImages()
    apiBlob.mockReset()
  })

  it('pinta el color o el degradado sin descargar nada', () => {
    expect(boardBackgroundStyle({ id: board.id, background: { type: 'color', value: '#ff66aa' } })).toEqual({ background: '#ff66aa' })
    expect(apiBlob).not.toHaveBeenCalled()
  })

  it('pinta el tono medio mientras descarga la imagen una sola vez y luego la imagen', async () => {
    const createObjectURL = vi.fn(() => 'blob:https://web.example.org/1')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
    apiBlob.mockResolvedValue(new Blob(['webp']))

    expect(boardBackgroundStyle(board, 'thumbnail')).toEqual({ background: '#204060' })
    boardBackgroundStyle(board, 'thumbnail')
    await flush()
    expect(apiBlob).toHaveBeenCalledTimes(1)
    expect(apiBlob).toHaveBeenCalledWith(`/boards/${board.id}/background/${name}`, { query: { size: 'thumbnail' } })
    expect(boardBackgroundStyle(board, 'thumbnail')).toMatchObject({
      backgroundColor: '#204060', backgroundImage: 'url("blob:https://web.example.org/1")', backgroundSize: 'cover',
    })

    // Al cerrar la sesión se liberan
    clearBoardImages()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:https://web.example.org/1')
    vi.unstubAllGlobals()
  })

  it('si la descarga falla se queda con el color y no insiste en cada pintado', async () => {
    apiBlob.mockRejectedValue(new Error('404'))
    expect(boardImageUrl(board)).toBeNull()
    await flush()
    expect(boardImageUrl(board)).toBeNull()
    expect(boardBackgroundStyle(board)).toEqual({ background: '#204060' })
    expect(apiBlob).toHaveBeenCalledTimes(1)
    expect(apiBlob).toHaveBeenCalledWith(`/boards/${board.id}/background/${name}`, { query: {} })
  })
})
