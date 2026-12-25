import { expect, test } from '@playwright/test'
import { addCard, createBoard, deleteBoard, openApp, watchConsole } from './support'

test('organiza un tablero de principio a fin', async ({ page }) => {
  const errors = watchConsole(page)
  await openApp(page)
  const board = await createBoard(page, 'E2E tablero')

  // Lista nueva y tarjetas
  await page.getByRole('button', { name: 'Añadir una lista' }).click()
  await page.getByRole('textbox', { name: 'Nombre de la lista' }).fill('Revisión')
  await page.getByRole('textbox', { name: 'Nombre de la lista' }).press('Enter')
  await expect(page.getByRole('region', { name: 'Revisión' })).toBeVisible()
  await addCard(page, 'Pendiente', 'Preparar la demo')
  await addCard(page, 'Pendiente', 'Escribir las notas')

  // Detalle de la tarjeta: descripción, checklist, comentario y etiqueta
  await page.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Preparar la demo/ }).click()
  const card = page.getByRole('dialog', { name: 'Preparar la demo' })
  await expect(card.getByText('en la lista Pendiente')).toBeVisible()

  await card.getByRole('button', { name: 'Checklist' }).click()
  await page.getByPlaceholder('Checklist').fill('Pasos')
  await page.getByPlaceholder('Checklist').press('Enter')
  await card.getByPlaceholder('Añadir un elemento').fill('Ensayar')
  await card.getByPlaceholder('Añadir un elemento').press('Enter')
  await card.getByRole('checkbox', { name: 'Ensayar' }).check()
  await expect(card.getByText('100%')).toBeVisible()

  await card.getByRole('button', { name: 'Etiquetas' }).click()
  await page.getByRole('checkbox', { name: /^Etiqueta / }).first().check()
  await page.keyboard.press('Escape')

  await card.getByPlaceholder('Escribe un comentario…').fill('Listo para **revisar**')
  await card.getByRole('button', { name: 'Enviar' }).click()
  await expect(card.locator('strong', { hasText: 'revisar' })).toBeVisible()

  // Mover con el diálogo accesible por teclado
  await card.getByRole('button', { name: 'Acciones de la tarjeta' }).click()
  await page.getByRole('menuitem', { name: 'Mover…' }).click()
  const move = page.getByRole('dialog', { name: 'Mover a' })
  // Con el teclado: el desplegable se abre con la flecha abajo
  await move.getByRole('combobox', { name: 'Lista' }).focus()
  await page.keyboard.press('ArrowDown')
  await page.getByRole('option', { name: 'Revisión' }).click()
  await move.getByRole('button', { name: 'Mover' }).click()
  await expect(card.getByText('en la lista Revisión')).toBeVisible()
  await card.getByRole('button', { name: 'Cerrar' }).click()

  // La tarjeta resume su estado para lectores de pantalla
  const tile = page.getByRole('region', { name: 'Revisión' }).getByRole('button', { name: /^Preparar la demo/ })
  await expect(tile).toHaveAccessibleName(/1 comentario.*1 de 1 elementos hechos/)

  // Tras recargar todo sigue en su sitio (se ha guardado en el servidor)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Revisión' }).getByRole('button', { name: /^Preparar la demo/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Escribir las notas/ })).toBeVisible()

  // Los tokens viven solo en memoria: en el almacenamiento del navegador no hay ninguno
  const stored = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))
  const values = [...Object.values(stored.local), ...Object.values(stored.session)]
  expect(values.filter((v) => /^eyJ|^def5/.test(v) || v.length > 200)).toEqual([])
  expect(stored.local['aediles.device']).toMatch(/^[A-Za-z0-9_-]{43}$/)

  await deleteBoard(page, board)
  expect(errors).toEqual([])
})
