import { describe, expect, it } from 'vitest'
import { BOARD_BACKGROUNDS, LABEL_COLORS, backgroundImageName, boardBackground, initials, isHexColor, isLightBackground } from './palette'

describe('initials', () => {
  it('usa la primera y la última palabra, como AdwAvatar y Android', () => {
    expect(initials('Usuaria de pruebas')).toBe('UP')
    expect(initials('  ana   pérez ')).toBe('AP')
    expect(initials('Ana')).toBe('A')
    expect(initials('')).toBe('?')
  })
})

describe('boardBackground', () => {
  const blue = BOARD_BACKGROUNDS.blue

  it('pinta la paleta, los degradados y cualquier color', () => {
    expect(boardBackground({ type: 'color', value: 'teal' })).toBe(BOARD_BACKGROUNDS.teal)
    expect(boardBackground({ type: 'gradient', value: 'gradient-dawn' })).toBe(BOARD_BACKGROUNDS['gradient-dawn'])
    // Los clientes antiguos guardaban los degradados como «color»
    expect(boardBackground({ type: 'color', value: 'gradient-ocean' })).toBe(BOARD_BACKGROUNDS['gradient-ocean'])
    expect(boardBackground({ type: 'color', value: '#3A7BD5' })).toBe('#3a7bd5')
  })

  it('usa el tono medio de las imágenes', () => {
    expect(boardBackground({ type: 'image', value: 'a'.repeat(32), color: '#204060' })).toBe('#204060')
    expect(boardBackground({ type: 'image', value: 'a'.repeat(32) })).toBe(blue)
  })

  it('pinta en azul lo desconocido y nunca deja pasar CSS', () => {
    for (const value of ['magenta', 'constructor', '__proto__', 'red; background: url(x)', '#3a7bd', 'url(https://x.test/a.png)', '']) {
      expect(boardBackground({ type: 'color', value }), value).toBe(blue)
    }
    expect(boardBackground({ type: 'video', value: 'x' })).toBe(blue)
    expect(boardBackground(null)).toBe(blue)
    expect(boardBackground({ type: 'image', value: 'x', color: 'red;x' })).toBe(blue)
  })

  it('reconoce los colores libres y los nombres de imagen', () => {
    expect(isHexColor('#a1b2c3')).toBe(true)
    expect(isHexColor('a1b2c3')).toBe(false)
    expect(backgroundImageName({ type: 'image', value: '0123456789abcdef0123456789abcdef' })).toBe('0123456789abcdef0123456789abcdef')
    expect(backgroundImageName({ type: 'image', value: '../me' })).toBeNull()
    expect(backgroundImageName({ type: 'color', value: '0123456789abcdef0123456789abcdef' })).toBeNull()
  })
})

describe('isLightBackground', () => {
  it('pide texto oscuro solo con colores libres o imágenes claros', () => {
    expect(isLightBackground({ type: 'color', value: '#ffff00' })).toBe(true)
    expect(isLightBackground({ type: 'color', value: '#f5f5f5' })).toBe(true)
    expect(isLightBackground({ type: 'image', value: 'a'.repeat(32), color: '#e8e4d8' })).toBe(true)
    expect(isLightBackground({ type: 'color', value: '#3a7bd5' })).toBe(false)
    expect(isLightBackground({ type: 'image', value: 'a'.repeat(32), color: '#2c3e50' })).toBe(false)
    // La paleta está pensada para texto blanco
    expect(isLightBackground({ type: 'color', value: 'yellow' })).toBe(false)
    expect(isLightBackground(undefined)).toBe(false)
  })
})

describe('LABEL_COLORS', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number]
    return (x + 0.05) / (y + 0.05)
  }

  it('el texto oscuro de las etiquetas llega a 4,5:1 sobre el tono claro de todos los colores (también en el tema oscuro)', () => {
    for (const [name, swatch] of Object.entries(LABEL_COLORS)) {
      expect(contrast(swatch.light, '#1c1e29'), name).toBeGreaterThanOrEqual(4.5)
    }
  })
})

