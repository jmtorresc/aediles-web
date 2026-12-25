import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installFocusReturn } from './focusReturn'

/** Una capa de Vuetify (diálogo o menú) con un campo dentro, como la monta Vuetify. */
function openLayer(): { layer: HTMLElement; input: HTMLInputElement } {
  const layer = document.createElement('div')
  layer.className = 'v-overlay v-overlay--active'
  const input = document.createElement('input')
  layer.append(input)
  document.body.append(layer)
  input.focus()
  return { layer, input }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('el foco vuelve a quien abrió la capa', () => {
  let uninstall: () => void
  let opener: HTMLButtonElement
  beforeEach(() => {
    document.body.innerHTML = ''
    uninstall = installFocusReturn()
    opener = document.createElement('button')
    opener.textContent = 'Historial'
    document.body.append(opener)
    opener.focus()
  })
  afterEach(() => uninstall())

  it('al cerrarse (se quita la clase activa y luego el elemento)', async () => {
    const { layer } = openLayer()
    expect(document.activeElement).not.toBe(opener)
    layer.classList.remove('v-overlay--active')
    await tick()
    expect(document.activeElement).toBe(opener)
    layer.remove()
    await tick()
    expect(document.activeElement).toBe(opener)
  })

  it('también si la capa desaparece de golpe con el foco dentro', async () => {
    const { layer } = openLayer()
    layer.remove()
    await tick()
    expect(document.activeElement).toBe(opener)
  })

  it('de una capa abierta desde otra, vuelve al control de la primera', async () => {
    const first = openLayer()
    const inner = document.createElement('button')
    first.layer.append(inner)
    inner.focus()
    const second = openLayer()
    second.layer.remove()
    await tick()
    expect(document.activeElement).toBe(inner)
    first.layer.remove()
    await tick()
    expect(document.activeElement).toBe(opener)
  })

  it('no roba el foco si al cerrar ya se llevó a otro sitio', async () => {
    const { layer } = openLayer()
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    layer.remove()
    await tick()
    expect(document.activeElement).toBe(other)
  })

  it('ni lo devuelve a un control que ya no está', async () => {
    const { layer } = openLayer()
    opener.remove()
    layer.remove()
    await tick()
    expect(document.activeElement).toBe(document.body)
  })
})
