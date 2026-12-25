import { expect, test } from '@playwright/test'
import { openApp } from './support'

/*
 * Rendimiento con un tablero grande (docs/rendimiento.md). Solo con AEDILES_E2E_PERF=<nombre
 * del tablero>, creado antes con `php artisan aediles:perf-board <correo>` (3000 tarjetas en 20
 * listas). Comprueba los presupuestos y escribe las medidas en la salida.
 */
const BOARD = process.env.AEDILES_E2E_PERF

test('abre y recorre un tablero de miles de tarjetas dentro del presupuesto', async ({ page }) => {
  test.skip(!BOARD, 'AEDILES_E2E_PERF no está definida')
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openApp(page)
  const link = page.getByRole('link', { name: BOARD }).first()
  await link.waitFor()

  let started = Date.now()
  await link.click()
  const first = page.getByRole('region', { name: 'Lista 1', exact: true }).locator('[data-card-id]').first()
  await expect(first).toBeVisible({ timeout: 30_000 })
  const open = Date.now() - started
  // Se pintan por tandas: unas pocas por lista, no las miles del tablero
  const rendered = await page.locator('[data-card-id]').count()
  console.log(`abrir: ${open} ms, tarjetas pintadas: ${rendered}`)
  expect(open).toBeLessThan(6_000)
  expect(rendered).toBeLessThanOrEqual(20 * 30)
  // Cada tarjeta ocupa su sitio (en una lista larga no se encogen)
  expect((await first.boundingBox())?.height ?? 0).toBeGreaterThan(30)

  started = Date.now()
  await first.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  console.log(`abrir una tarjeta: ${Date.now() - started} ms`)
  await page.keyboard.press('Escape')

  // Al desplazar una lista de 150 se van pintando las demás hasta la última
  const list = page.getByRole('region', { name: 'Lista 1', exact: true })
  const total = Number(await list.locator('header').getByText(/^\d+$/).first().textContent())
  started = Date.now()
  for (let i = 0; i < 40 && (await list.locator('[data-card-id]').count()) < total; i++) {
    await list.locator('[data-card-id]').last().scrollIntoViewIfNeeded()
    await page.waitForTimeout(100)
  }
  await expect(list.locator('[data-card-id]')).toHaveCount(total)
  console.log(`llegar al final de una lista de ${total}: ${Date.now() - started} ms`)
})
