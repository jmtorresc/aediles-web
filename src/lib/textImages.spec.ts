import { describe, expect, it } from 'vitest'
import { imageFiles, imageReference, insertText } from './textImages'

describe('imágenes en el texto', () => {
  it('la referencia lleva el nombre sin extensión ni corchetes', () => {
    expect(imageReference({ id: 'abc', name: 'Boceto [v2].png' })).toBe('![Boceto v2](attachment:abc)')
  })

  it('inserta donde está el cursor, en su propia línea', () => {
    expect(insertText('Antes después', '![a](attachment:x)', 6)).toEqual({ value: 'Antes \n![a](attachment:x)\ndespués', caret: 25 })
    expect(insertText('', '![a](attachment:x)')).toEqual({ value: '![a](attachment:x)', caret: 18 })
    expect(insertText('Línea\n', 'X').value).toBe('Línea\nX')
  })

  it('solo toma las imágenes', () => {
    const files = [new File(['x'], 'a.png', { type: 'image/png' }), new File(['x'], 'a.pdf', { type: 'application/pdf' })]
    expect(imageFiles(files).map((f) => f.name)).toEqual(['a.png'])
    expect(imageFiles(null)).toEqual([])
  })
})
