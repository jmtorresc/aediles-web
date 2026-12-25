import { describe, expect, it } from 'vitest'
import { exportFilename, slugify } from './download'

describe('exportFilename', () => {
  it('quita acentos y símbolos del nombre del tablero', () => {
    expect(slugify('Diseño · Campaña 2027!')).toBe('diseno-campana-2027')
    expect(exportFilename('Diseño · Campaña', 'csv', new Date(2026, 11, 16))).toBe('aediles-diseno-campana-2026-12-16.csv')
    expect(exportFilename('¡¿?!', 'json', new Date(2026, 0, 5))).toBe('aediles-tablero-2026-01-05.json')
  })
})
