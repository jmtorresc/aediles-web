/**
 * Números cortos de tarjeta (#42, docs/personalizacion.md#números-de-tarjeta): referencias en el
 * texto y enlaces a la tarjeta del mismo tablero.
 */

/** `#42` suelto: no dentro de una palabra, una dirección («página#12») ni una entidad HTML. */
export const CARD_REFERENCE = /(?<![\p{L}\p{N}_&/#])#(\d{1,9})(?![\p{L}\p{N}_])/gu

/** «#42», o null si la tarjeta aún no tiene número (bandeja, recién creada sin conexión). */
export function cardNumberLabel(number: number | null | undefined): string | null {
  return typeof number === 'number' && number > 0 ? `#${number}` : null
}

/**
 * Convierte en enlaces las referencias `#42` de un HTML ya saneado. Los enlaces se crean aquí,
 * con la dirección que da `href`, fuera del saneado (que solo admite http(s) y mailto) y nunca
 * dentro de otros enlaces ni de código.
 */
export function linkCardNumbers(html: string, href: (number: number) => string): string {
  if (!html.includes('#')) return html
  const template = document.createElement('template')
  template.innerHTML = html
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (!node.parentElement?.closest('a, code, pre') && new RegExp(CARD_REFERENCE.source, 'u').test(node.data)) nodes.push(node)
  }
  for (const node of nodes) {
    const fragment = document.createDocumentFragment()
    let last = 0
    for (const match of node.data.matchAll(new RegExp(CARD_REFERENCE.source, 'gu'))) {
      const index = match.index ?? 0
      fragment.append(node.data.slice(last, index))
      const link = document.createElement('a')
      link.href = href(Number(match[1]))
      link.dataset.cardNumber = match[1]
      link.className = 'card-ref'
      link.textContent = match[0]
      fragment.append(link)
      last = index + match[0].length
    }
    fragment.append(node.data.slice(last))
    node.replaceWith(fragment)
  }
  return template.innerHTML
}
