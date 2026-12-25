import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { addCard, createBoard, deleteBoardsStartingWith, openApp } from './support'

/*
 * Accesibilidad (WCAG 2.1 AA) de las vistas principales con axe-core. Se navega dentro de la
 * aplicación (sin recargar) para no renovar la sesión en cada vista.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const PREFIX = 'E2E accesibilidad'

async function audit(page: Page, view: string): Promise<string[]> {
  // Que acaben las animaciones de entrada (los diálogos aparecen con transparencia)
  await page.waitForTimeout(500)
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  return violations.map((v) => `${view}: ${v.id} (${v.impact}) ${v.help} → ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`.trim()).join(' | ')}`)
}

test.describe('con sesión', () => {
  // Si la prueba falla a medias, su tablero (y los de intentos anteriores) se borran aquí
  test.afterEach(async ({ page }, info) => {
    info.setTimeout(info.timeout + 90_000)
    await deleteBoardsStartingWith(page, PREFIX)
  })

  test('las vistas principales cumplen WCAG 2.1 AA según axe', async ({ page }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1280, height: 800 })
  const found: string[] = []
  await openApp(page)
  found.push(...await audit(page, 'tableros'))

  await createBoard(page, PREFIX)
  await addCard(page, 'Pendiente', 'Revisar el contraste')
  found.push(...await audit(page, 'tablero'))

  await page.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Revisar el contraste/ }).click()
  await expect(page.getByRole('dialog', { name: 'Revisar el contraste' })).toBeVisible()
  found.push(...await audit(page, 'tarjeta'))
  await page.getByRole('dialog', { name: 'Revisar el contraste' }).getByRole('button', { name: 'Cerrar', exact: true }).click()

  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Automatizaciones' }).click()
  const rules = page.getByRole('dialog', { name: 'Automatizaciones' })
  await rules.getByRole('button', { name: 'Nueva regla' }).click()
  await expect(rules.getByRole('region', { name: 'Cuando…' })).toBeVisible()
  found.push(...await audit(page, 'editor de reglas'))
  await rules.getByRole('button', { name: 'Cancelar' }).click()
  await rules.getByRole('button', { name: 'Cerrar', exact: true }).click()

  await page.getByRole('link', { name: /^Bandeja de entrada/ }).click()
  await expect(page).toHaveURL(/\/bandeja$/)
  found.push(...await audit(page, 'bandeja'))
  await page.getByRole('link', { name: 'Planificador' }).click()
  await expect(page).toHaveURL(/\/planificador$/)
  found.push(...await audit(page, 'planificador'))
  await page.getByRole('button', { name: 'Usuaria de pruebas' }).click()
  await page.getByRole('menuitem', { name: 'Preferencias' }).click()
  await expect(page).toHaveURL(/\/ajustes$/)
  found.push(...await audit(page, 'preferencias'))
  expect(found).toEqual([])
  })
})

test('la bienvenida cumple WCAG 2.1 AA según axe', async ({ browser }) => {
  // Sin sesión: lo que ve quien llega por primera vez
  const context = await browser.newContext({ storageState: undefined, locale: 'es-ES' })
  const page = await context.newPage()
  await page.goto('/bienvenida')
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible()
  expect(await audit(page, 'bienvenida')).toEqual([])
  await context.close()
})
