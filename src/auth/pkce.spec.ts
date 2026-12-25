import { describe, expect, it } from 'vitest'
import { challengeFor, randomString } from './pkce'

describe('PKCE', () => {
  it('calcula el reto S256 del ejemplo de la RFC 7636', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('genera verificadores aleatorios en base64url', () => {
    const a = randomString()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(randomString()).not.toBe(a)
  })
})
