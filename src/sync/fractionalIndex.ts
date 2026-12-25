/**
 * Índices fraccionarios en base 62, compatibles con rocicorp/fractional-indexing y con la
 * implementación de la API (Api/app/Support/FractionalIndex.php). Vectores de prueba en
 * docs/sincronizacion.md#posiciones.
 */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const SMALLEST_INTEGER = 'A' + DIGITS[0]!.repeat(26)

function integerLength(head: string): number {
  if (head >= 'a' && head <= 'z') return head.charCodeAt(0) - 'a'.charCodeAt(0) + 2
  if (head >= 'A' && head <= 'Z') return 'Z'.charCodeAt(0) - head.charCodeAt(0) + 2
  throw new Error(`Cabecera no válida: ${head}`)
}

function integerPart(key: string): string {
  const length = integerLength(key[0]!)
  if (length > key.length) throw new Error(`Clave no válida: ${key}`)
  return key.slice(0, length)
}

function validate(key: string): void {
  if (key === SMALLEST_INTEGER || [...key].some((c) => !DIGITS.includes(c))) throw new Error(`Clave no válida: ${key}`)
  const i = integerPart(key)
  const f = key.slice(i.length)
  if (f.endsWith(DIGITS[0]!)) throw new Error(`Clave no válida: ${key}`)
}

function midpoint(a: string, b: string | null): string {
  const zero = DIGITS[0]!
  if (b !== null && a >= b) throw new Error(`${a} >= ${b}`)
  if (a.endsWith(zero) || (b && b.endsWith(zero))) throw new Error('Cero final')
  if (b) {
    let n = 0
    while ((a[n] ?? zero) === b[n]) n++
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n))
  }
  const digitA = a ? DIGITS.indexOf(a[0]!) : 0
  const digitB = b !== null && b !== '' ? DIGITS.indexOf(b[0]!) : DIGITS.length
  if (digitB - digitA > 1) return DIGITS[Math.round(0.5 * (digitA + digitB))]!
  if (b && b.length > 1) return b.slice(0, 1)
  return DIGITS[digitA]! + midpoint(a.slice(1), null)
}

function increment(x: string): string | null {
  const [head, ...digs] = x.split('') as [string, ...string[]]
  let carry = true
  for (let i = digs.length - 1; carry && i >= 0; i--) {
    const d = DIGITS.indexOf(digs[i]!) + 1
    if (d === DIGITS.length) digs[i] = DIGITS[0]!
    else {
      digs[i] = DIGITS[d]!
      carry = false
    }
  }
  if (!carry) return head + digs.join('')
  if (head === 'Z') return 'a' + DIGITS[0]
  if (head === 'z') return null
  const h = String.fromCharCode(head.charCodeAt(0) + 1)
  if (h > 'a') digs.push(DIGITS[0]!)
  else digs.pop()
  return h + digs.join('')
}

function decrement(x: string): string | null {
  const [head, ...digs] = x.split('') as [string, ...string[]]
  const last = DIGITS[DIGITS.length - 1]!
  let borrow = true
  for (let i = digs.length - 1; borrow && i >= 0; i--) {
    const d = DIGITS.indexOf(digs[i]!) - 1
    if (d === -1) digs[i] = last
    else {
      digs[i] = DIGITS[d]!
      borrow = false
    }
  }
  if (!borrow) return head + digs.join('')
  if (head === 'a') return 'Z' + last
  if (head === 'A') return null
  const h = String.fromCharCode(head.charCodeAt(0) - 1)
  if (h < 'Z') digs.push(last)
  else digs.pop()
  return h + digs.join('')
}

/** Clave estrictamente entre a y b (null = extremo abierto). */
export function keyBetween(a: string | null, b: string | null): string {
  if (a !== null) validate(a)
  if (b !== null) validate(b)
  if (a !== null && b !== null && a >= b) throw new Error(`${a} >= ${b}`)
  if (a === null) {
    if (b === null) return 'a' + DIGITS[0]
    const ib = integerPart(b)
    const fb = b.slice(ib.length)
    if (ib === SMALLEST_INTEGER) return ib + midpoint('', fb)
    if (ib < b) return ib
    const res = decrement(ib)
    if (res === null) throw new Error('No se puede decrementar más')
    return res
  }
  if (b === null) {
    const ia = integerPart(a)
    const i = increment(ia)
    return i === null ? ia + midpoint(a.slice(ia.length), null) : i
  }
  const ia = integerPart(a)
  const ib = integerPart(b)
  if (ia === ib) return ia + midpoint(a.slice(ia.length), b.slice(ib.length))
  const i = increment(ia)
  if (i === null) throw new Error('No se puede incrementar más')
  return i < b ? i : ia + midpoint(a.slice(ia.length), null)
}

/** Compara posiciones como la base de datos (byte a byte) y desempata por id. */
export function comparePositioned(a: { position: string; id: string }, b: { position: string; id: string }): number {
  if (a.position !== b.position) return a.position < b.position ? -1 : 1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}
