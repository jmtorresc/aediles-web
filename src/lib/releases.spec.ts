import { describe, expect, it } from 'vitest'
import { APP_VERSION, compareVersions, RELEASES, releasesUpTo, releaseText } from './releases'
import pkg from '../../package.json'

describe('novedades de la web', () => {
  it('van de la más reciente a la más antigua, sin repetir versiones', () => {
    const versions = RELEASES.map((r) => r.version)
    expect(new Set(versions).size).toBe(versions.length)
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions)
    expect(versions.at(-1)).toBe('0.1.0')
  })

  it('cada versión tiene fecha, título y notas en español e inglés', () => {
    for (const r of RELEASES) {
      expect(r.date, r.version).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(r.title.es && r.title.en, r.version).toBeTruthy()
      expect(r.notes.es.length, r.version).toBeGreaterThan(0)
      expect(r.notes.en.length, r.version).toBe(r.notes.es.length)
    }
  })

  it('incluye la versión de package.json, que es la que se muestra', () => {
    expect(APP_VERSION).toBe(pkg.version)
    expect(RELEASES.some((r) => r.version === APP_VERSION)).toBe(true)
  })

  it('solo enseña las versiones publicadas hasta la actual', () => {
    expect(releasesUpTo('0.3.0').map((r) => r.version)).toEqual(['0.3.0', '0.2.0', '0.1.0'])
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0)
    expect(releaseText(RELEASES[0]!.title, 'en-GB')).toBe(RELEASES[0]!.title.en)
    expect(releaseText(RELEASES[0]!.title, 'es')).toBe(RELEASES[0]!.title.es)
  })
})
