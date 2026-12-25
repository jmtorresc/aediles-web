import { describe, expect, it } from 'vitest'
import { keyBetween } from './fractionalIndex'

// Vectores compartidos con la API y el resto de clientes (docs/sincronizacion.md#posiciones)
const vectors: [string | null, string | null, string][] = [
  [null, null, 'a0'], [null, 'a0', 'Zz'], [null, 'Zz', 'Zy'], ['a0', null, 'a1'], ['a1', null, 'a2'],
  ['a0', 'a1', 'a0V'], ['a1', 'a2', 'a1V'], ['a0V', 'a1', 'a0l'], ['Zz', 'a0', 'ZzV'], ['Zz', 'a1', 'a0'],
  [null, 'Y00', 'Xzzz'], ['bzz', null, 'c000'], ['a0', 'a0V', 'a0G'], ['a0', 'a0G', 'a08'],
  ['b125', 'b129', 'b127'], ['a0', 'a1V', 'a1'], ['Zz', 'a01', 'a0'], [null, 'a0V', 'a0'], [null, 'b999', 'b99'],
]

describe('keyBetween', () => {
  it.each(vectors)('entre %s y %s → %s', (a, b, expected) => {
    expect(keyBetween(a, b)).toBe(expected)
  })

  it('mantiene el orden con muchas inserciones', () => {
    const keys = ['a0']
    for (let i = 0; i < 300; i++) {
      const pos = (i * 7919) % (keys.length + 1)
      const k = keyBetween(keys[pos - 1] ?? null, keys[pos] ?? null)
      keys.splice(pos, 0, k)
    }
    expect([...keys].sort()).toEqual(keys)
  })

  it('rechaza extremos invertidos', () => {
    expect(() => keyBetween('a1', 'a0')).toThrow()
  })
})
