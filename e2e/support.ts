import { expect, type Browser, type Page } from '@playwright/test'
import { SESSION_FILE } from './session'

/**
 * Utilidades comunes de las pruebas de extremo a extremo. Entran con la cuenta de
 * demostración del entorno de desarrollo (php artisan db:seed); su contraseña llega por la
 * variable AEDILES_E2E_PASSWORD y nunca se escribe en el repositorio.
 */
export const credentials = {
  email: process.env.AEDILES_E2E_EMAIL ?? 'demo@aediles.localhost',
  password: process.env.AEDILES_E2E_PASSWORD ?? '',
}

/** Falla la prueba si la página registra errores (incluidas violaciones de la CSP). */
export function watchConsole(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return errors
}

/** Recorre el inicio de sesión completo con contraseña: web → pantalla de la API → OAuth PKCE → web. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await page.getByLabel('Correo electrónico').fill(credentials.email)
  await page.getByLabel('Contraseña').fill(credentials.password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByRole('button', { name: 'Buscar' })).toBeVisible()
  await acceptTerms(page)
}

/**
 * Puerta de términos: la primera vez que entra la cuenta (o si los términos han cambiado) hay que
 * aceptarlos antes de poder escribir. Queda aceptado en el servidor para el resto de las pruebas.
 */
async function acceptTerms(page: Page): Promise<void> {
  const gate = page.getByRole('dialog', { name: 'Antes de empezar' })
  // Sale al terminar de cargar los datos; si no sale en ese margen, ya estaban aceptados
  if (!(await gate.waitFor({ timeout: 5_000 }).then(() => true, () => false))) return
  await gate.getByRole('button', { name: 'Aceptar y continuar' }).click()
  await expect(gate).toBeHidden()
}

/** Abre la web con la sesión guardada: la aplicación obtiene sus tokens en silencio. */
export async function openApp(page: Page, path = '/'): Promise<void> {
  await page.goto(path)
  await expect(page.getByRole('button', { name: 'Buscar' })).toBeVisible()
}

/** Otro dispositivo de la misma cuenta, con sus propios tokens. */
export async function newSession(browser: Browser, path = '/'): Promise<Page> {
  const context = await browser.newContext({ storageState: SESSION_FILE })
  const page = await context.newPage()
  await openApp(page, path)
  return page
}

/** Crea un tablero con las listas por defecto y abre su vista. Devuelve su nombre. */
export async function createBoard(page: Page, prefix: string): Promise<string> {
  const name = `${prefix} ${Date.now().toString(36)}`
  await page.getByRole('button', { name: 'Crear tablero' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Nuevo tablero' })
  await dialog.getByLabel('Nombre del tablero').fill(name)
  await dialog.getByRole('button', { name: 'Crear' }).click()
  await expect(page.getByRole('region', { name: 'Pendiente' })).toBeVisible()
  return name
}

/** Elimina el tablero abierto (limpieza al final de cada prueba). */
export async function deleteBoard(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Acciones del tablero' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar el tablero' }).click()
  const dialog = page.getByRole('dialog', { name: 'Eliminar el tablero' })
  await dialog.getByLabel(`Escribe «${name}» para confirmar`).fill(name)
  await dialog.getByRole('button', { name: 'Eliminar' }).click()
  await expect(page.getByText(`Se ha eliminado el tablero «${name}»`)).toBeVisible()
  await expect(page.getByRole('link', { name })).toHaveCount(0)
}

export async function addCard(page: Page, list: string, title: string): Promise<void> {
  const column = page.getByRole('region', { name: list })
  const composer = column.getByRole('textbox', { name: 'Título de la tarjeta' })
  // Tras añadir una, el compositor sigue abierto para escribir la siguiente
  if (!(await composer.isVisible())) await column.getByRole('button', { name: 'Añadir una tarjeta' }).click()
  await composer.fill(title)
  await composer.press('Enter')
  await expect(column.getByRole('button', { name: new RegExp(`^${title}`) })).toBeVisible()
}

/**
 * Borra los tableros que empiezan por `prefix` (los de una prueba que falló a medias o de
 * intentos anteriores). Sin recargar: cada recarga renueva la sesión y /oauth/token limita
 * las renovaciones.
 */
export async function deleteBoardsStartingWith(page: Page, prefix: string): Promise<void> {
  await page.keyboard.press('Escape').catch(() => undefined)
  if (!(await page.getByRole('button', { name: 'Buscar' }).isVisible().catch(() => false))) await openApp(page)
  for (let i = 0; i < 10; i++) {
    await page.getByRole('link', { name: 'Tableros', exact: true }).dispatchEvent('click')
    const link = page.getByRole('link', { name: new RegExp(`^${prefix} `) }).first()
    if (!(await link.waitFor({ timeout: 3_000 }).then(() => true, () => false))) break
    const name = (await link.textContent())?.trim() ?? ''
    // El aviso del borrado anterior puede tapar el enlace: clic directo
    await link.dispatchEvent('click')
    await deleteBoard(page, name)
  }
}
