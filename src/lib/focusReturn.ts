/**
 * Al cerrar un diálogo o un menú, el foco vuelve al control que lo abrió (WCAG 2.4.3, orden del
 * foco). Vuetify solo lo hace cuando el diálogo tiene activador; la mayoría se abren con v-model
 * (desde un menú, un atajo o un botón de otro diálogo) y, al cerrarlos, el foco caía al <body>:
 * quien usa el teclado o un lector de pantalla tenía que volver a empezar desde arriba.
 *
 * Se recuerda, para cada capa (.v-overlay) que recibe el foco, qué elemento lo tenía justo antes
 * (también si estaba en otra capa: un diálogo abierto desde otro). Cuando la capa se cierra, si el
 * foco se ha quedado en ella o se ha perdido, vuelve a ese elemento, si sigue en la página.
 */
export function installFocusReturn(doc: Document = document): () => void {
  let current: Element | null = null
  const openers = new Map<Element, Element>()
  const layerOf = (el: Element | null): Element | null => el?.closest('.v-overlay') ?? null

  function onFocusIn(event: FocusEvent): void {
    const target = event.target instanceof Element ? event.target : null
    if (!target) return
    const previous = current
    current = target
    const layer = layerOf(target)
    if (layer && !openers.has(layer) && previous && previous.isConnected && layerOf(previous) !== layer) openers.set(layer, previous)
  }

  const observer = new MutationObserver(() => {
    for (const [layer, opener] of [...openers]) {
      if (layer.isConnected && layer.classList.contains('v-overlay--active')) continue
      openers.delete(layer)
      const active = doc.activeElement
      const lost = !active || active === doc.body || !active.isConnected || layerOf(active) === layer
      if (lost && opener.isConnected && typeof (opener as HTMLElement).focus === 'function') {
        ;(opener as HTMLElement).focus({ preventScroll: true })
      }
    }
  })

  doc.addEventListener('focusin', onFocusIn)
  observer.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
  return () => {
    doc.removeEventListener('focusin', onFocusIn)
    observer.disconnect()
  }
}
