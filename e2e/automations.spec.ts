import { expect, test, type Locator, type Page } from '@playwright/test'
import { addCard, createBoard, deleteBoardsStartingWith, openApp, watchConsole } from './support'

/*
 * Automatizaciones (docs/automatizaciones.md): se crea una regla con el editor, se mueve una
 * tarjeta y se comprueba lo que hace la regla, su registro y la actividad. Con
 * AEDILES_E2E_SHOTS=<carpeta> guarda capturas de cada paso.
 */
async function shot(page: Page, name: string): Promise<void> {
  if (!process.env.AEDILES_E2E_SHOTS) return
  // Que acaben las animaciones (los rótulos de los campos suben al escribir)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${process.env.AEDILES_E2E_SHOTS}/${name}.png` })
}

/**
 * Elige una opción de un desplegable de Vuetify haciendo clic en su caja, como con el ratón.
 * La lista es virtual: se desplaza con la rueda hasta que aparece la opción.
 */
async function choose(page: Page, combobox: Locator, option: string): Promise<void> {
  await combobox.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-field ")][1]').click()
  const item = page.getByRole('option', { name: option, exact: true })
  for (let i = 0; i < 10 && !(await item.isVisible()); i++) {
    await page.getByRole('listbox').hover()
    await page.mouse.wheel(0, 240)
  }
  await item.click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

const PREFIX = 'E2E reglas'

// Si una prueba falla a medias, sus tableros (y los de intentos anteriores) se borran aquí
test.afterEach(async ({ page }, info) => {
  info.setTimeout(info.timeout + 90_000)
  await deleteBoardsStartingWith(page, PREFIX)
})

test('crea una regla y la ve actuar', async ({ page }) => {
  test.setTimeout(180_000)
  const errors = watchConsole(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openApp(page)
  await createBoard(page, PREFIX)

  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Automatizaciones' }).click()
  const dialog = page.getByRole('dialog', { name: 'Automatizaciones' })
  await expect(dialog.getByText('Sin automatizaciones')).toBeVisible()
  await dialog.getByRole('button', { name: 'Nueva regla' }).click()

  // Cuando una tarjeta llega a «Hecho»: completarla, ponerle la etiqueta verde y comentar
  await dialog.getByLabel('Nombre de la regla').fill('Cerrar lo hecho')
  const when = dialog.getByRole('region', { name: 'Cuando…' })
  await choose(page, when.getByRole('combobox', { name: 'Lista' }), 'Hecho')
  const then = dialog.getByRole('region', { name: 'Entonces…' })
  await then.getByRole('button', { name: 'Añadir una acción' }).click()
  await choose(page, then.getByRole('combobox', { name: 'Etiqueta' }), 'Verde')
  await then.getByRole('button', { name: 'Añadir una acción' }).click()
  await choose(page, then.getByRole('combobox', { name: 'Acción' }).nth(2), 'Comentar')
  await then.getByLabel('Comentario').fill('Hecha: {card.title}')
  await shot(page, 'r1-editor')
  await dialog.getByRole('button', { name: 'Crear' }).click()

  await expect(dialog.getByText('Cuando una tarjeta llega a «Hecho»: completarla, ponerle la etiqueta «verde» y comentar «Hecha: {card.title}».')).toBeVisible()
  await expect(dialog.getByText('Aún no se ha ejecutado')).toBeVisible()
  await shot(page, 'r2-lista')
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click()

  // Se mueve una tarjeta a «Hecho» con el diálogo de mover
  await addCard(page, 'Pendiente', 'Publicar la web')
  await page.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Publicar la web/ }).click()
  const card = page.getByRole('dialog', { name: 'Publicar la web' })
  await card.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Mover…' }).click()
  const move = page.getByRole('dialog', { name: 'Mover a' })
  await choose(page, move.getByRole('combobox', { name: 'Lista' }), 'Hecho')
  await move.getByRole('button', { name: 'Mover' }).click()

  // La regla actúa en segundo plano y el cambio llega en tiempo real
  await expect(card.getByText('Hecha: Publicar la web')).toBeVisible({ timeout: 20_000 })
  await card.getByRole('tab', { name: 'Actividad' }).click()
  await expect(card.getByText('Automatización «Cerrar lo hecho»').first()).toBeVisible()
  await shot(page, 'r3-tarjeta')
  await card.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Hecho' }).getByRole('button', { name: /^Publicar la web/ })).toHaveAccessibleName(/Completada/)

  // Registro de la regla y desactivarla
  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Automatizaciones' }).click()
  await dialog.getByRole('button', { name: 'Acciones de «Cerrar lo hecho»' }).click()
  await page.getByRole('menuitem', { name: 'Registro' }).click()
  await expect(dialog.getByText('Publicar la web')).toBeVisible()
  await shot(page, 'r4-registro')
  await dialog.getByRole('button', { name: 'Volver' }).click()
  await dialog.getByRole('checkbox', { name: 'Activar «Cerrar lo hecho»' }).uncheck()
  await expect(dialog.getByText('Desactivada')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click()
  expect(errors).toEqual([])
})
