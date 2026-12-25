import { describe, expect, it } from 'vitest'
import { attachmentImageIds, renderMarkdown } from './markdown'

const IMAGE = '0192f0a1-1111-7222-8333-944455556666'
const OTHER = '0192f0a1-aaaa-7bbb-8ccc-dddddddddddd'

describe('renderMarkdown', () => {
  it('formatea Markdown', () => {
    expect(renderMarkdown('**negrita** y [enlace](https://example.org)')).toContain('<strong>negrita</strong>')
  })

  it('no ejecuta HTML ni enlaces peligrosos', () => {
    const html = renderMarkdown('<img src=x onerror=alert(1)> <script>alert(1)</script> [x](javascript:alert(1)) <a href="data:text/html,x">d</a>')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('javascript:')
    expect(html).not.toMatch(/<a [^>]*href="data:/)
  })

  it('subraya con <u>…</u> exacto, y nada más', () => {
    expect(renderMarkdown('un <u>texto **así**</u> y')).toContain('un <u>texto <strong>así</strong></u> y')
    expect(renderMarkdown('sin cerrar <u>a')).toContain('&lt;u&gt;a')
    expect(renderMarkdown('`<u>a</u>`')).not.toContain('<u>')
    expect(renderMarkdown('<u onclick="alert(1)">a</u>')).not.toContain('<u')
    expect(renderMarkdown('<u><script>alert(1)</script></u>')).not.toContain('<script')
  })

  it('abre los enlaces en otra pestaña sin opener', () => {
    expect(renderMarkdown('[a](https://example.org)')).toContain('rel="noopener noreferrer nofollow"')
  })
})

describe('imágenes en el texto', () => {
  it('muestra solo las imágenes adjuntas a la tarjeta, sin dirección', () => {
    const html = renderMarkdown(`Mira: ![Boceto "v2"](attachment:${IMAGE})`, { images: [IMAGE] })
    expect(html).toContain(`<img data-attachment-id="${IMAGE}" alt="Boceto &quot;v2&quot;">`)
    expect(html).not.toContain('src=')
  })

  it('nunca carga imágenes de direcciones externas ni de otras tarjetas: quedan como texto', () => {
    const html = renderMarkdown(`![rastreo](https://evil.example/pixel.png) ![otra](attachment:${OTHER}) ![x](data:image/png;base64,AAAA)`, { images: [IMAGE] })
    expect(html).not.toContain('<img')
    expect(html).toContain('![rastreo](https://evil.example/pixel.png)')
    expect(html).toContain(`![otra](attachment:${OTHER})`)
    // Sin lista de imágenes (vistas sin tarjeta), ninguna
    expect(renderMarkdown(`![a](attachment:${IMAGE})`)).not.toContain('<img')
  })

  it('pone la URL blob: de la imagen ya descargada, y nada que no sea blob:', () => {
    const blob = 'blob:http://localhost/123e4567-e89b-12d3-a456-426614174000'
    expect(renderMarkdown(`![a](attachment:${IMAGE})`, { images: [IMAGE], imageUrl: () => blob })).toContain(`<img src="${blob}" data-attachment-id="${IMAGE}"`)
    expect(renderMarkdown(`![a](attachment:${IMAGE})`, { images: [IMAGE], imageUrl: () => 'https://evil.example/x.png' })).not.toContain('src=')
  })

  it('encuentra las imágenes citadas en un texto', () => {
    expect(attachmentImageIds(`![a](attachment:${IMAGE}) y ![b](attachment:${IMAGE.toUpperCase()}) ![c](https://x)`)).toEqual([IMAGE])
  })
})
