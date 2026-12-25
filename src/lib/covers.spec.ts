import { describe, expect, it } from 'vitest'
import { canBeCover, tileCover } from './covers'
import { LABEL_COLORS } from './palette'

const image = '01a28329-b1bb-72d9-b9ff-a571d0507294'

describe('tileCover', () => {
  it('pinta el color siempre y la imagen solo si el tablero muestra portadas', () => {
    expect(tileCover({ cover: null }, true)).toEqual({ kind: 'none' })
    expect(tileCover({ cover: { color: 'red', size: 'normal' } }, false)).toEqual({ kind: 'color', color: LABEL_COLORS.red.light })
    expect(tileCover({ cover: { attachment_id: image, size: 'normal' } }, true)).toEqual({ kind: 'image', attachmentId: image, size: 'normal' })
    expect(tileCover({ cover: { attachment_id: image, size: 'full' } }, true)).toEqual({ kind: 'image', attachmentId: image, size: 'full' })
    // Sin tamaño (datos antiguos), encima del título
    expect(tileCover({ cover: { attachment_id: image } }, true)).toEqual({ kind: 'image', attachmentId: image, size: 'normal' })
    expect(tileCover({ cover: { attachment_id: image, size: 'full' } }, false)).toEqual({ kind: 'none' })
  })
})

describe('canBeCover', () => {
  it('solo ofrece las imágenes subidas con miniatura', () => {
    expect(canBeCover({ type: 'file', mime: 'image/jpeg', thumbnail_url: 'https://api.example.org/t' })).toBe(true)
    expect(canBeCover({ type: 'file', mime: 'application/pdf', thumbnail_url: null })).toBe(false)
    expect(canBeCover({ type: 'file', mime: 'image/svg+xml', thumbnail_url: null })).toBe(false)
    expect(canBeCover({ type: 'link', mime: null, thumbnail_url: null })).toBe(false)
  })
})
