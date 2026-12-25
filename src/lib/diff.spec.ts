import { describe, expect, it } from 'vitest'
import { diffLines } from './diff'

describe('diffLines', () => {
  it('marca lo quitado, lo añadido y lo que se queda', () => {
    expect(diffLines('uno\ndos\ntres', 'uno\nDOS\ntres\ncuatro')).toEqual([
      { type: 'same', text: 'uno' },
      { type: 'del', text: 'dos' },
      { type: 'add', text: 'DOS' },
      { type: 'same', text: 'tres' },
      { type: 'add', text: 'cuatro' },
    ])
  })

  it('con un texto vacío, todo es añadido o quitado', () => {
    expect(diffLines('', 'a\nb')).toEqual([{ type: 'add', text: 'a' }, { type: 'add', text: 'b' }])
    expect(diffLines('a', '')).toEqual([{ type: 'del', text: 'a' }])
    expect(diffLines('igual', 'igual')).toEqual([{ type: 'same', text: 'igual' }])
  })
})
