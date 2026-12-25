import { expect, test, type Page } from '@playwright/test'
import { addCard, createBoard, deleteBoard, openApp, watchConsole } from './support'

/*
 * Campos personalizados, plantillas y tarjetas espejo (docs/personalizacion.md). Con
 * AEDILES_E2E_SHOTS=<carpeta> guarda capturas de cada paso para revisarlas a mano.
 */
async function shot(page: Page, name: string): Promise<void> {
  if (process.env.AEDILES_E2E_SHOTS) await page.screenshot({ path: `${process.env.AEDILES_E2E_SHOTS}/${name}.png` })
}

/**
 * Elige una opción de un desplegable de Vuetify. El clic se da en la caja visible del campo
 * (la que intercepta el puntero), que es lo que hace quien usa el ratón.
 */
async function choose(page: Page, combobox: ReturnType<Page['getByRole']>, option: string): Promise<void> {
  // Sin `force`: Playwright espera a que la caja deje de moverse (los diálogos se abren animados)
  await combobox.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " v-field ")][1]').click()
  await page.getByRole('option', { name: option, exact: true }).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}

async function openBoard(page: Page, name: string): Promise<void> {
  await page.getByRole('link', { name }).first().click()
  await expect(page.getByRole('region', { name: 'Pendiente' })).toBeVisible()
}

const created: string[] = []

test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus) return
  for (const name of created.reverse()) {
    try {
      await page.keyboard.press('Escape')
      await openApp(page)
      // La lista de tableros llega después de la primera pintura
      await page.getByRole('link', { name }).first().waitFor({ timeout: 10_000 }).catch(() => undefined)
      if (await page.getByRole('link', { name }).count()) {
        await openBoard(page, name)
        await deleteBoard(page, name)
      }
    } catch {
      // Lo que no se pueda borrar aquí queda a la vista en la cuenta de demostración
    }
  }
})

test('campos, plantillas y espejos de principio a fin', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = watchConsole(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openApp(page)
  const boardA = await createBoard(page, 'E2E plantillas')
  created.push(boardA)

  // Campos del tablero: una lista con colores que se ve en el frontal y un número
  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Campos personalizados' }).click()
  const fields = page.getByRole('dialog', { name: 'Campos personalizados' })
  await fields.getByRole('button', { name: 'Añadir un campo' }).click()
  await fields.getByRole('textbox', { name: 'Nombre' }).fill('Prioridad')
  await choose(page, fields.getByRole('combobox', { name: 'Tipo' }), 'Lista desplegable')
  await fields.getByRole('textbox', { name: 'Opción 1' }).fill('Alta')
  await fields.getByRole('button', { name: 'Color de la opción Alta' }).click()
  await page.getByRole('button', { name: 'Rojo' }).click()
  await fields.getByRole('button', { name: 'Añadir una opción' }).click()
  await fields.getByRole('textbox', { name: 'Opción 2' }).fill('Baja')
  await fields.getByLabel('Mostrar en el frontal de la tarjeta').check()
  await shot(page, 'c1-campo-lista')
  await fields.getByRole('button', { name: 'Crear' }).click()
  await fields.getByRole('button', { name: 'Añadir un campo' }).click()
  await fields.getByRole('textbox', { name: 'Nombre' }).fill('Horas')
  await choose(page, fields.getByRole('combobox', { name: 'Tipo' }), 'Número')
  await fields.getByRole('button', { name: 'Crear' }).click()
  await expect(fields.getByText('Horas')).toBeVisible()
  await shot(page, 'c2-campos')
  await fields.getByRole('button', { name: 'Cerrar' }).click()

  // Valores en la tarjeta, con el número escrito en español
  await addCard(page, 'Pendiente', 'Diseñar el logo')
  await page.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Diseñar el logo/ }).click()
  const card = page.getByRole('dialog', { name: 'Diseñar el logo' })
  await choose(page, card.getByRole('combobox', { name: 'Prioridad' }), 'Alta')
  await card.getByRole('textbox', { name: 'Horas' }).fill('2,5')
  await card.getByRole('textbox', { name: 'Horas' }).press('Enter')
  await expect(card.getByRole('textbox', { name: 'Horas' })).toHaveValue('2,5')
  await shot(page, 'c3-valores')

  // Plantilla de tarjeta y tarjeta nueva a partir de ella
  await card.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Convertir en plantilla' }).click()
  await expect(card.getByText('Esta tarjeta es una plantilla.')).toBeVisible()
  await card.getByRole('button', { name: 'Crear tarjeta a partir de la plantilla' }).click()
  const fromTemplate = page.getByRole('dialog', { name: 'Crear tarjeta a partir de la plantilla' })
  await fromTemplate.getByRole('textbox', { name: 'Título de la tarjeta' }).fill('Logo nuevo')
  await shot(page, 'c4-desde-plantilla')
  await fromTemplate.getByRole('button', { name: 'Crear' }).click()
  await expect(page.getByText('Se ha creado la tarjeta')).toBeVisible()
  await card.getByRole('button', { name: 'Cerrar' }).click()

  const column = page.getByRole('region', { name: 'Pendiente' })
  await expect(column.getByRole('button', { name: /^Diseñar el logo\. Plantilla/ })).toBeVisible()
  // La copia conserva los campos (mismo tablero) y no es plantilla
  const copy = column.getByRole('button', { name: /^Logo nuevo/ })
  await expect(copy).toHaveAccessibleName(/Prioridad: Alta/)
  await expect(copy).not.toHaveAccessibleName(/Plantilla/)
  await shot(page, 'c5-tablero')

  // Espejo en otro tablero
  await openApp(page)
  const boardB = await createBoard(page, 'E2E espejo')
  created.push(boardB)
  await openBoard(page, boardA)
  await column.getByRole('button', { name: /^Logo nuevo/ }).click()
  const original = page.getByRole('dialog', { name: 'Logo nuevo' })
  await original.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Crear espejo…' }).click()
  const mirror = page.getByRole('dialog', { name: 'Crear una tarjeta espejo' })
  await choose(page, mirror.getByRole('combobox', { name: 'Tablero' }), boardB)
  await mirror.getByRole('button', { name: 'Crear' }).click()
  await expect(page.getByText('Se ha creado la tarjeta espejo')).toBeVisible()
  await original.getByRole('button', { name: 'Cerrar' }).click()

  await openBoard(page, boardB)
  const mirrored = page.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Logo nuevo/ })
  await expect(mirrored).toHaveAccessibleName(new RegExp(`Espejo de «${boardA}»`))
  await shot(page, 'c6-espejo')
  await mirrored.click()
  const opened = page.getByRole('dialog', { name: 'Logo nuevo' })
  await expect(opened.getByText(`Abierta desde una tarjeta espejo en «${boardB}».`)).toBeVisible()
  await expect(opened.getByRole('textbox', { name: 'Horas' })).toHaveValue('2,5')
  await shot(page, 'c7-original')
  await opened.getByRole('button', { name: 'Cerrar' }).click()

  // Plantilla de tablero y tablero nuevo a partir de ella
  await openBoard(page, boardA)
  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Ajustes del tablero' }).click()
  await page.getByLabel('Usar como plantilla').check()
  await page.getByRole('dialog', { name: 'Ajustes del tablero' }).getByRole('button', { name: 'Cerrar' }).click()
  await page.getByRole('button', { name: 'Crear tablero a partir de la plantilla' }).click()
  const create = page.getByRole('dialog', { name: 'Nuevo tablero' })
  const boardC = `E2E desde plantilla ${Date.now().toString(36)}`
  await create.getByLabel('Nombre del tablero').fill(boardC)
  await shot(page, 'c8-nuevo-desde-plantilla')
  await create.getByRole('button', { name: 'Crear' }).click()
  created.push(boardC)
  await expect(create).toBeHidden()
  await expect(page.locator('.board-header')).toContainText(boardC)
  const copied = page.getByRole('region', { name: 'Pendiente' })
  await expect(copied.getByRole('button', { name: /^Diseñar el logo\. Plantilla/ })).toBeVisible()
  await expect(copied.getByRole('button', { name: /^Logo nuevo/ })).toHaveAccessibleName(/Prioridad: Alta/)
  await shot(page, 'c9-tablero-copiado')

  await deleteBoard(page, boardC)
  await openBoard(page, boardB)
  await deleteBoard(page, boardB)
  // Una plantilla ya no está con los tableros: está en la sección «Plantillas», plegada
  const templates = page.getByRole('button', { name: /^Plantillas \(\d+\)$/ }).first()
  if ((await templates.getAttribute('aria-expanded')) !== 'true') await templates.click()
  await openBoard(page, boardA)
  await deleteBoard(page, boardA)
  expect(errors).toEqual([])
})
