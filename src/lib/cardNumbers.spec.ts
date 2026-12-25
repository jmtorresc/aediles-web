import { describe, expect, it } from 'vitest'
import { cardNumberLabel, linkCardNumbers } from './cardNumbers'
import { renderMarkdown } from './markdown'

const href = (n: number) => `/b/tablero/${n}`

describe('números de tarjeta', () => {
  it('muestra #42 solo si la tarjeta tiene número', () => {
    expect(cardNumberLabel(42)).toBe('#42')
    expect(cardNumberLabel(null)).toBeNull()
    expect(cardNumberLabel(undefined)).toBeNull()
  })

  it('enlaza las referencias sueltas a la tarjeta del mismo tablero', () => {
    const html = linkCardNumbers('<p>Ver #42 y (#7), no #42a</p>', href)
    expect(html).toContain('<a href="/b/tablero/42" data-card-number="42" class="card-ref">#42</a>')
    expect(html).toContain('<a href="/b/tablero/7" data-card-number="7" class="card-ref">#7</a>')
    expect(html).toContain('no #42a')
  })

  it('no enlaza dentro de enlaces, código ni direcciones', () => {
    const html = linkCardNumbers('<p><a href="https://x.test/p#12">p#12 #3</a> <code>#4</code> pagina#5 &amp;#6</p>', href)
    expect(html).not.toContain('data-card-number')
  })

  it('el Markdown saneado los enlaza sin abrir otra pestaña y solo si se le pide', () => {
    const linked = renderMarkdown('Hecho en **#12**', { cardHref: href })
    expect(linked).toContain('<strong><a href="/b/tablero/12" data-card-number="12" class="card-ref">#12</a></strong>')
    expect(linked).not.toMatch(/data-card-number="12"[^>]*target=/)
    expect(renderMarkdown('Hecho en #12')).not.toContain('<a')
    // El texto no puede colar HTML a través de la referencia
    expect(renderMarkdown('#1<img src=x onerror=alert(1)>', { cardHref: href })).not.toContain('<img')
  })
})
