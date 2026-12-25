import DOMPurify from 'dompurify'
import { Marked, type TokenizerAndRendererExtension, type Tokens } from 'marked'
import { linkCardNumbers } from './cardNumbers'

/**
 * Markdown sin HTML en bruto, saneado con DOMPurify (docs/seguridad.md). Solo se admite `<u>…</u>`
 * exacto, porque Markdown no tiene subrayado (docs/personalizacion.md#editor-de-texto):
 * enlaces solo http(s) y mailto, sin estilos en línea, y abiertos en otra pestaña sin `opener`.
 *
 * Imágenes (docs/personalizacion.md#imágenes-en-el-texto): solo `![texto](attachment:<id>)` de una
 * imagen adjunta a la propia tarjeta (`images`), como `<img data-attachment-id>` sin dirección;
 * la imagen la pone después quien la muestra, con una URL `blob:` descargada con el token. Nunca
 * se carga nada de una dirección del texto: el resto de imágenes se quedan como texto.
 */
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer nofollow')
  }
})

const ATTACHMENT = /^attachment:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/** Imágenes que se pueden mostrar en la llamada en curso (el análisis es síncrono). */
let allowedImages: ReadonlySet<string> | null = null

/** `<u>texto</u>`, que llega ya escapado; con atributos, suelto o en código se queda como texto. */
const underline: TokenizerAndRendererExtension = {
  name: 'underline',
  level: 'inline',
  start: (src) => {
    const at = src.indexOf('&lt;u&gt;')
    return at < 0 ? undefined : at
  },
  tokenizer(src) {
    const match = /^&lt;u&gt;((?:(?!&lt;\/?u&gt;)[\s\S])+)&lt;\/u&gt;/.exec(src)
    if (!match) return undefined
    return { type: 'underline', raw: match[0], tokens: this.lexer.inlineTokens(match[1]!) }
  },
  renderer(token) {
    return `<u>${this.parser.parseInline(token.tokens ?? [])}</u>`
  },
}

const markdown = new Marked({ async: false, gfm: true, breaks: true })
markdown.use({
  extensions: [underline],
  renderer: {
    image(token: Tokens.Image): string {
      const id = ATTACHMENT.exec(token.href ?? '')?.[1]?.toLowerCase()
      // El texto de entrada ya va escapado (sin < > &): solo faltan las comillas del atributo
      if (id && allowedImages?.has(id)) return `<img data-attachment-id="${id}" alt="${token.text.replace(/"/g, '&quot;')}">`
      return token.raw
    },
  },
})

export interface MarkdownOptions {
  /** Dirección de la tarjeta con ese número en el tablero: `#42` se convierte en enlace. */
  cardHref?: (number: number) => string
  /** Ids de las imágenes adjuntas a la tarjeta que se pueden mostrar en el texto. */
  images?: Iterable<string>
  /** URL `blob:` de una imagen ya descargada (si no, se muestra su hueco mientras llega). */
  imageUrl?: (attachmentId: string) => string | null
}

/** Ids de las imágenes de adjuntos citadas en un texto (para pedirlas). */
export function attachmentImageIds(source: string): string[] {
  return [...new Set([...source.matchAll(/!\[[^\]]*\]\(attachment:([0-9a-f-]{36})\)/gi)].map((m) => m[1]!.toLowerCase()))]
}

export function renderMarkdown(source: string, options: MarkdownOptions = {}): string {
  // Se escapa el HTML de entrada: el Markdown no admite etiquetas en bruto
  const escaped = source.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  allowedImages = options.images ? new Set([...options.images].map((id) => id.toLowerCase())) : null
  let html: string
  try {
    html = markdown.parse(escaped) as string
  } finally {
    allowedImages = null
  }
  let clean = DOMPurify.sanitize(html, {
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
    FORBID_ATTR: ['style', 'class', 'id', 'src', 'srcset'],
    FORBID_TAGS: ['style', 'iframe', 'form', 'input', 'svg', 'math', 'picture', 'source', 'video', 'audio'],
  })
  if (options.imageUrl) {
    const imageUrl = options.imageUrl
    clean = clean.replace(/<img data-attachment-id="([0-9a-f-]{36})"/g, (match, id: string) => {
      const url = imageUrl(id)
      return url && url.startsWith('blob:') ? `<img src="${url}" data-attachment-id="${id}"` : match
    })
  }
  return options.cardHref ? linkCardNumbers(clean, options.cardHref) : clean
}
