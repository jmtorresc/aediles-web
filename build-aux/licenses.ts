import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/**
 * Licencias de terceros (docs: Web/README.md#licencias-de-terceros). Las bibliotecas que acaban
 * en la compilación de producción piden que su aviso de copyright y el texto de su licencia viajen
 * con la aplicación. Este complemento de Vite mira qué paquetes de node_modules entran de verdad
 * en el bundle y saca de cada uno nombre, versión, licencia, repositorio y sus ficheros LICENSE y
 * NOTICE. El resultado es `src/assets/third-party-licenses.json`, que se guarda en el repositorio
 * y enseña el diálogo «Licencias de terceros».
 *
 *  - `npm run licenses` lo regenera (sin red: todo sale de node_modules y de build-aux/embedded).
 *  - `npm run build` falla si el fichero guardado no corresponde a lo que se está compilando.
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const INVENTORY_FILE = join(ROOT, 'src/assets/third-party-licenses.json')

export interface LicensedPackage {
  name: string
  /** `null` en una biblioteca incrustada en otra cuya versión exacta no consta. */
  version: string | null
  /** Identificador o expresión SPDX, como lo declara el paquete. */
  license: string
  /** Repositorio o página: donde está su código fuente. */
  url: string | null
  /** Índice en `texts` del texto de su licencia (con su aviso de copyright). */
  text: number
  /** Índice en `texts` de su fichero NOTICE (Apache-2.0), si lo trae. */
  notice?: number
  /** Paquete que la trae incrustada en su propia compilación. */
  within?: string
}

export interface Inventory {
  packages: LicensedPackage[]
  /** Textos de licencia y avisos; los idénticos, una sola vez. */
  texts: string[]
}

/**
 * Bibliotecas incrustadas en la compilación que publica otro paquete: no están en node_modules,
 * así que no se pueden descubrir solas. Su licencia se guarda en build-aux/embedded. `marker` es
 * un texto del fichero que entra en el bundle que prueba que siguen ahí (y en esa versión): si
 * deja de aparecer, la compilación falla para que se revise esta tabla.
 */
const EMBEDDED: Record<string, { name: string; version: string | null; license: string; url: string; file: string; marker: string }[]> = {
  'vue-draggable-plus': [
    { name: 'sortablejs', version: '1.15.2', license: 'MIT', url: 'https://github.com/SortableJS/Sortable', file: 'sortablejs.txt', marker: '"1.15.2"' },
  ],
  'pusher-js': [
    { name: '@stablelib/base64', version: null, license: 'MIT', url: 'https://github.com/StableLib/stablelib', file: 'stablelib.txt', marker: 'node_modules/@stablelib/base64/' },
    { name: '@stablelib/utf8', version: null, license: 'MIT', url: 'https://github.com/StableLib/stablelib', file: 'stablelib.txt', marker: 'node_modules/@stablelib/utf8/' },
  ],
}

/** Paquete del que el texto completo de Apache-2.0 se toma cuando una biblioteca solo lo cita. */
const APACHE_TEXT = 'typescript/LICENSE.txt'

const clean = (text: string): string => text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim()

/** Carpeta del paquete de node_modules al que pertenece un módulo del bundle, o `null`. */
export function packageDirOf(moduleId: string): string | null {
  const file = moduleId.replace(/^\0+/, '').split('?')[0]!.replaceAll('\\', '/')
  const at = file.lastIndexOf('/node_modules/')
  if (at < 0) return null
  const [first, second] = file.slice(at + '/node_modules/'.length).split('/')
  if (!first || first.startsWith('.')) return null
  return `${file.slice(0, at)}/node_modules/${first.startsWith('@') ? `${first}/${second}` : first}`
}

function repositoryUrl(pkg: { repository?: string | { url?: string }; homepage?: string }): string | null {
  const raw = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  if (!raw) return pkg.homepage ?? null
  const short = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(raw)
  if (short) return `https://github.com/${short[1]}`
  return raw.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/^ssh:\/\/git@/, 'https://').replace(/\.git$/, '')
}

function findFile(dir: string, pattern: RegExp): string | null {
  const name = readdirSync(dir).filter((entry) => pattern.test(entry)).sort()[0]
  return name ? clean(readFileSync(join(dir, name), 'utf8')) : null
}

/**
 * Inventario de los paquetes dados (carpetas de node_modules) y de lo que traen incrustado.
 * `bundled` es el código de cada paquete que entra en el bundle, para comprobar los `marker`.
 */
export function buildInventory(packageDirs: Iterable<string>, bundled: (dir: string) => string): Inventory {
  const texts: string[] = []
  const index = (text: string): number => {
    const at = texts.indexOf(text)
    return at >= 0 ? at : texts.push(text) - 1
  }
  const packages: LicensedPackage[] = []

  for (const dir of new Set(packageDirs)) {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
      name: string; version: string; license?: string; repository?: string | { url?: string }; homepage?: string
    }
    const license = (pkg.license ?? '').replace(/^\((.*)\)$/, '$1')
    let text = findFile(dir, /^(licen[cs]e|copying)/i)
    if (!license || !text) throw new Error(`Licencias de terceros: ${pkg.name} no declara licencia o no trae su texto; hay que revisarlo a mano.`)
    // Apache-2.0 pide entregar el texto de la licencia: si el paquete solo la cita, se añade el estándar
    if (/Apache-2\.0/.test(license) && !/TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION/.test(text)) {
      text = `${text}\n\n${'-'.repeat(72)}\n\n${clean(readFileSync(join(ROOT, 'node_modules', APACHE_TEXT), 'utf8'))}`
    }
    const notice = findFile(dir, /^notice/i)
    packages.push({ name: pkg.name, version: pkg.version, license, url: repositoryUrl(pkg), text: index(text), ...(notice ? { notice: index(notice) } : {}) })

    for (const inner of EMBEDDED[pkg.name] ?? []) {
      if (!bundled(dir).includes(inner.marker)) {
        throw new Error(`Licencias de terceros: ${pkg.name} ya no parece traer ${inner.name}${inner.version ? ` ${inner.version}` : ''}; revisa EMBEDDED en build-aux/licenses.ts.`)
      }
      const innerText = clean(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'embedded', inner.file), 'utf8'))
      packages.push({ name: inner.name, version: inner.version, license: inner.license, url: inner.url, text: index(innerText), within: pkg.name })
    }
  }
  packages.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  // Los índices de los textos, en el orden final de los paquetes: el fichero no cambia sin motivo
  const order: number[] = []
  const renumber = (old: number): number => {
    if (!order.includes(old)) order.push(old)
    return order.indexOf(old)
  }
  const sorted = packages.map((p) => ({ ...p, text: renumber(p.text), ...(p.notice !== undefined ? { notice: renumber(p.notice) } : {}) }))
  return { packages: sorted, texts: order.map((old) => texts[old]!) }
}

const serialize = (inventory: Inventory): string => `${JSON.stringify(inventory, null, 2)}\n`

/**
 * Complemento de Vite: al compilar, calcula el inventario de lo que entra en el bundle. Con
 * `update` lo escribe; sin él, falla si el guardado es distinto (dependencias cambiadas sin
 * regenerarlo).
 */
export function thirdPartyLicenses(options: { update: boolean }): Plugin {
  return {
    name: 'aediles-third-party-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const sources = new Map<string, string[]>()
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        for (const id of Object.keys(chunk.modules)) {
          const dir = packageDirOf(id)
          if (!dir) continue
          const file = id.replace(/^\0+/, '').split('?')[0]!
          sources.set(dir, [...(sources.get(dir) ?? []), file])
        }
      }
      const bundled = (dir: string): string => (sources.get(dir) ?? []).filter((file) => existsSync(file)).map((file) => readFileSync(file, 'utf8')).join('\n')
      const fresh = serialize(buildInventory([...sources.keys()].sort(), bundled))
      if (options.update) {
        writeFileSync(INVENTORY_FILE, fresh)
        this.info(`Licencias de terceros: ${(JSON.parse(fresh) as Inventory).packages.length} bibliotecas en ${INVENTORY_FILE}`)
      } else if (!existsSync(INVENTORY_FILE) || readFileSync(INVENTORY_FILE, 'utf8') !== fresh) {
        this.error('Las licencias de terceros (src/assets/third-party-licenses.json) no corresponden a las dependencias que se compilan. Ejecuta «npm run licenses» y guarda el cambio.')
      }
    },
  }
}
