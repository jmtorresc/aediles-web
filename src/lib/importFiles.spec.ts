import { describe, expect, it } from 'vitest'
import { countsToShow, isGzipName, sourceKey, uploadName } from './importFiles'

describe('importar un tablero', () => {
  it('sube comprimido con el nombre original (el de un CSV es el del tablero)', () => {
    expect(uploadName('Ventas 2027.csv', true)).toBe('Ventas 2027.csv.gz')
    expect(uploadName('tablero.json', false)).toBe('tablero.json')
    expect(uploadName('tablero.json.gz', true)).toBe('tablero.json.gz')
    expect(isGzipName('a.JSON.GZ')).toBe(true)
    expect(isGzipName('a.csv')).toBe(false)
  })

  it('enseña los recuentos que traen algo, y siempre listas y tarjetas', () => {
    expect(countsToShow({ lists: 3, cards: 0, checklists: 0, comments: 2, attachments: 0, labels: 1, custom_fields: 0 }).map((c) => c.key))
      .toEqual(['lists', 'cards', 'comments', 'labels'])
    expect(countsToShow({ lists: 1, cards: 4, dependencies: 2 }).at(-1)).toEqual({ key: 'dependencies', n: 2 })
  })

  it('nombra el formato detectado', () => {
    expect(sourceKey('aediles_json')).toBe('aediles')
    expect(sourceKey('csv')).toBe('csv')
    expect(sourceKey('trello_json')).toBe('trello')
  })
})
