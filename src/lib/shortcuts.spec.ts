import { afterEach, describe, expect, it } from 'vitest'
import { commandFor, isTypingTarget, moveInGrid, SHORTCUT_HELP } from './shortcuts'

function element(html: string): HTMLElement {
  const root = document.createElement('div')
  root.innerHTML = html
  document.body.appendChild(root)
  return root.querySelector<HTMLElement>('[data-target]') ?? root.firstElementChild as HTMLElement
}

afterEach(() => { document.body.innerHTML = '' })

describe('atajos de teclado', () => {
  it('reconoce las teclas sin modificadores', () => {
    const body = document.body
    expect(commandFor({ key: 'n', target: body })).toBe('newCard')
    expect(commandFor({ key: 'b', target: body })).toBe('switchBoard')
    expect(commandFor({ key: '?', target: body })).toBe('help')
    expect(commandFor({ key: '/', target: body })).toBe('search')
    expect(commandFor({ key: 'ArrowLeft', target: body })).toBe('left')
    expect(['e', 'c', 'l', 'm', 'd'].map((key) => commandFor({ key, target: body }))).toEqual(['title', 'complete', 'labels', 'members', 'dates'])
    expect(commandFor({ key: 'x', target: body })).toBeNull()
  })

  it('no actúa mientras se escribe en un campo', () => {
    for (const html of ['<input data-target>', '<textarea data-target></textarea>', '<select data-target></select>',
      '<div contenteditable="true" data-target></div>', '<div role="textbox"><span data-target></span></div>', '<input type="search" data-target>']) {
      const target = element(html)
      expect(isTypingTarget(target), html).toBe(true)
      expect(commandFor({ key: 'n', target }), html).toBeNull()
      expect(commandFor({ key: '/', target }), html).toBeNull()
    }
    // Una casilla o un botón no son campos de texto
    expect(commandFor({ key: 'c', target: element('<input type="checkbox" data-target>') })).toBe('complete')
    expect(commandFor({ key: 'c', target: element('<button data-target></button>') })).toBe('complete')
  })

  it('Ctrl+K busca siempre, también escribiendo; con otros modificadores no hay atajos', () => {
    const input = element('<input data-target>')
    expect(commandFor({ key: 'k', ctrlKey: true, target: input })).toBe('search')
    expect(commandFor({ key: 'K', metaKey: true, target: document.body })).toBe('search')
    expect(commandFor({ key: 'n', ctrlKey: true, target: document.body })).toBeNull()
    expect(commandFor({ key: 'n', altKey: true, target: document.body })).toBeNull()
    expect(commandFor({ key: 'N', target: document.body })).toBeNull()
    expect(commandFor({ key: 'n', isComposing: true, target: document.body })).toBeNull()
  })

  it('se mueve por las tarjetas con las flechas', () => {
    const counts = [3, 0, 2, 1]
    expect(moveInGrid(counts, null, 'down')).toEqual({ column: 0, row: 0 })
    expect(moveInGrid(counts, { column: 0, row: 0 }, 'down')).toEqual({ column: 0, row: 1 })
    expect(moveInGrid(counts, { column: 0, row: 2 }, 'down')).toEqual({ column: 0, row: 2 })
    expect(moveInGrid(counts, { column: 0, row: 0 }, 'up')).toEqual({ column: 0, row: 0 })
    // A los lados se salta la lista vacía (o plegada) y se queda a la misma altura o en la última
    expect(moveInGrid(counts, { column: 0, row: 2 }, 'right')).toEqual({ column: 2, row: 1 })
    expect(moveInGrid(counts, { column: 2, row: 1 }, 'left')).toEqual({ column: 0, row: 1 })
    expect(moveInGrid(counts, { column: 3, row: 0 }, 'right')).toEqual({ column: 3, row: 0 })
    expect(moveInGrid([0, 0], null, 'right')).toBeNull()
  })

  it('la ayuda tiene cada atajo una vez', () => {
    const ids = SHORTCUT_HELP.flatMap((g) => g.items.map((i) => i.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
