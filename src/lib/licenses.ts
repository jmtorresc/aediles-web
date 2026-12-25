import inventory from '@/assets/third-party-licenses.json'

/**
 * Bibliotecas de terceros que van en la compilación, con su licencia (README: «Licencias de
 * terceros»). El inventario lo genera `npm run licenses` (build-aux/licenses.ts); no se edita a mano.
 */
export interface ThirdPartyLibrary {
  name: string
  /** `null`: incrustada en otra biblioteca, sin versión conocida. */
  version: string | null
  license: string
  /** Dónde está su código fuente. */
  url: string | null
  /** Texto de la licencia, con su aviso de copyright. */
  text: string
  /** Fichero NOTICE de la biblioteca (Apache-2.0), si lo trae. */
  notice: string | null
  /** Biblioteca que la trae incrustada. */
  within: string | null
}

interface StoredLibrary { name: string; version: string | null; license: string; url: string | null; text: number; notice?: number; within?: string }

export const libraries: ThirdPartyLibrary[] = (inventory.packages as StoredLibrary[]).map((p) => ({
  name: p.name, version: p.version, license: p.license, url: p.url,
  text: inventory.texts[p.text] ?? '', notice: p.notice === undefined ? null : inventory.texts[p.notice] ?? null, within: p.within ?? null,
}))

/** Las que coinciden con lo buscado, por nombre o por licencia («mit», «apache»). */
export function searchLibraries(all: ThirdPartyLibrary[], query: string): ThirdPartyLibrary[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return all
  return all.filter((library) => {
    const haystack = `${library.name} ${library.license} ${library.within ?? ''}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}
