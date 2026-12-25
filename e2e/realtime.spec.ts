import { expect, test } from '@playwright/test'
import { addCard, createBoard, deleteBoard, newSession, openApp, watchConsole } from './support'

test('los cambios llegan al instante a otra sesión abierta', async ({ page, browser }) => {
  const errors = watchConsole(page)
  await openApp(page)
  const board = await createBoard(page, 'E2E tiempo real')

  // Otro dispositivo abre el mismo tablero
  const other = await newSession(browser, new URL(page.url()).pathname)
  await expect(other.getByRole('region', { name: 'Pendiente' })).toBeVisible()

  await addCard(page, 'Pendiente', 'Llega sola')
  await expect(other.getByRole('region', { name: 'Pendiente' }).getByRole('button', { name: /^Llega sola/ })).toBeVisible()

  // Y al revés, sin recargar
  await addCard(other, 'En curso', 'Y vuelve')
  await expect(page.getByRole('region', { name: 'En curso' }).getByRole('button', { name: /^Y vuelve/ })).toBeVisible()

  await other.context().close()
  await deleteBoard(page, board)
  expect(errors).toEqual([])
})
