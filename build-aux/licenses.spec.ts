// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INVENTORY_FILE, packageDirOf, type Inventory } from './licenses.ts'

const inventory = JSON.parse(readFileSync(INVENTORY_FILE, 'utf8')) as Inventory

describe('inventario de licencias de terceros', () => {
  it('reconoce de qué paquete es cada módulo del bundle', () => {
    expect(packageDirOf('/app/node_modules/vuetify/lib/components/VBtn/VBtn.js')).toBe('/app/node_modules/vuetify')
    expect(packageDirOf('/app/node_modules/@vue/shared/dist/shared.esm-bundler.js?v=1')).toBe('/app/node_modules/@vue/shared')
    expect(packageDirOf('\0/app/node_modules/a/node_modules/b/index.js')).toBe('/app/node_modules/a/node_modules/b')
    expect(packageDirOf('/app/src/main.ts')).toBeNull()
    expect(packageDirOf('\0plugin-vue:export-helper')).toBeNull()
  })

  // Si se actualiza una dependencia sin regenerar el inventario (npm run licenses), esto falla;
  // la compilación de producción lo comprueba además contra lo que entra de verdad en el bundle
  it('corresponde a las versiones instaladas', () => {
    for (const library of inventory.packages.filter((p) => !p.within)) {
      const manifest = join(process.cwd(), 'node_modules', library.name, 'package.json')
      expect(existsSync(manifest), library.name).toBe(true)
      expect((JSON.parse(readFileSync(manifest, 'utf8')) as { version: string }).version, library.name).toBe(library.version)
    }
  })

  it('no repite textos y todos se usan', () => {
    expect(new Set(inventory.texts).size).toBe(inventory.texts.length)
    const used = new Set(inventory.packages.flatMap((p) => (p.notice === undefined ? [p.text] : [p.text, p.notice])))
    expect([...used].sort((a, b) => a - b)).toEqual(inventory.texts.map((_, index) => index))
  })
})
