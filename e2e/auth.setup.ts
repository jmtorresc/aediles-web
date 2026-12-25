import { test as setup } from '@playwright/test'
import { SESSION_FILE } from './session'
import { credentials, signIn } from './support'

setup.skip(!credentials.password, 'Falta AEDILES_E2E_PASSWORD (contraseña de la cuenta de demostración)')

setup('inicia sesión con la cuenta de demostración', async ({ page }) => {
  await signIn(page)
  await page.context().storageState({ path: SESSION_FILE })
})
