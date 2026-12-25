import { describe, expect, it } from 'vitest'
import en from './en.json'
import es from './es.json'

type Messages = { [key: string]: string | Messages }

/** Todas las claves con su texto: «board.name» → «Nombre del tablero». */
function flatten(messages: Messages, prefix = ''): Record<string, string> {
  return Object.entries(messages).reduce<Record<string, string>>((out, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof value === 'string' ? { ...out, [path]: value } : { ...out, ...flatten(value, path) }
  }, {})
}

const variables = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('traducciones de la web', () => {
  const spanish = flatten(es as Messages)
  const english = flatten(en as Messages)

  it('tienen las mismas claves en español e inglés', () => {
    expect(Object.keys(english).sort()).toEqual(Object.keys(spanish).sort())
  })

  it('no dejan ningún texto vacío y usan las mismas variables', () => {
    for (const [key, text] of Object.entries(spanish)) {
      expect(text.trim(), key).not.toBe('')
      expect(english[key]?.trim(), key).not.toBe('')
      expect(variables(english[key] ?? ''), key).toEqual(variables(text))
    }
  })
})
