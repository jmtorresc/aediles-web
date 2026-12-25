import { describe, expect, it } from 'vitest'
import { libraries, searchLibraries } from './licenses'

describe('licencias de terceros', () => {
  it('cada biblioteca tiene licencia, dónde está su código y el texto de su licencia', () => {
    expect(libraries.length).toBeGreaterThan(10)
    for (const library of libraries) {
      expect(library.license, library.name).not.toBe('')
      expect(library.url, library.name).toMatch(/^https:\/\//)
      // Un texto de licencia de verdad, con su aviso de copyright o sus condiciones
      expect(library.text.length, library.name).toBeGreaterThan(500)
      expect(library.text, library.name).toMatch(/copyright|licen[cs]e/i)
    }
    expect(libraries.map((l) => l.name)).toEqual([...libraries.map((l) => l.name)].sort())
  })

  it('las de Apache-2.0 llevan el texto completo de la licencia', () => {
    const apache = libraries.filter((l) => l.license.includes('Apache-2.0'))
    expect(apache.length).toBeGreaterThan(0)
    for (const library of apache) expect(library.text, library.name).toContain('TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION')
  })

  it('busca por nombre o por licencia', () => {
    expect(searchLibraries(libraries, '')).toBe(libraries)
    expect(searchLibraries(libraries, 'VUETIFY').map((l) => l.name)).toContain('vuetify')
    expect(searchLibraries(libraries, 'apache').every((l) => l.license.includes('Apache'))).toBe(true)
    expect(searchLibraries(libraries, 'no-existe-esta')).toEqual([])
  })
})
