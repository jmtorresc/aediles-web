import path from 'node:path'
import { expect, test } from '@playwright/test'
import { deleteBoard, openApp, watchConsole } from './support'

/*
 * Importar un tablero de Trello (docs/importacion.md) con la exportación de ejemplo de las
 * pruebas de la API. Con AEDILES_E2E_SHOTS=<carpeta> guarda capturas de cada paso.
 */
const FIXTURE = path.resolve(import.meta.dirname, '../../Api/tests/Fixtures/trello-board.json')

test('importa un tablero de Trello', async ({ page }) => {
  test.setTimeout(120_000)
  const errors = watchConsole(page)
  const shot = async (name: string) => {
    if (process.env.AEDILES_E2E_SHOTS) await page.screenshot({ path: `${process.env.AEDILES_E2E_SHOTS}/${name}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await openApp(page)

  await page.getByRole('button', { name: 'Importar un tablero' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Importar un tablero' })
  await dialog.locator('input[type=file]').setInputFiles(FIXTURE)
  await shot('i1-fichero')
  await dialog.getByRole('button', { name: 'Continuar' }).click()

  // Resumen y miembros
  await expect(dialog.getByText('Formato: Trello')).toBeVisible()
  await expect(dialog.getByText('6 tarjetas')).toBeVisible()
  await expect(dialog.getByText('Ana García')).toBeVisible()
  const name = `E2E Trello ${Date.now().toString(36)}`
  await dialog.getByLabel('Nombre del tablero').fill(name)
  await shot('i2-resumen')
  await dialog.getByRole('button', { name: 'Importar', exact: true }).click()

  await expect(dialog.getByText('Tablero importado')).toBeVisible({ timeout: 30_000 })
  await expect(dialog.getByText('3 tarjetas')).toBeVisible()
  await shot('i3-hecho')
  await dialog.getByRole('button', { name: 'Abrir el tablero' }).click()

  const todo = page.getByRole('region', { name: 'Por hacer' })
  await expect(todo).toBeVisible()
  await expect(page.getByRole('region', { name: 'En curso' })).toBeVisible()
  await expect(todo.getByRole('button', { name: /^Diseñar la portada/ })).toHaveAccessibleName(/Prioridad: Alta/)
  await shot('i4-tablero')

  await deleteBoard(page, name)
  expect(errors).toEqual([])
})
