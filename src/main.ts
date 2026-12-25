import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { configureHttp } from '@/api/http'
import { installFocusReturn } from '@/lib/focusReturn'
import { i18n } from '@/plugins/i18n'
import { vuetify } from '@/plugins/vuetify'
import { router } from '@/router'
import { useAuthStore } from '@/stores/auth'
import { useModerationStore } from '@/stores/moderation'
import './styles/main.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia).use(i18n).use(vuetify).use(router)

const auth = useAuthStore(pinia)
configureHttp({
  getToken: () => auth.getToken(),
  onUnauthorized: () => auth.refresh(),
  // Los términos han cambiado con la sesión abierta: se vuelve a leer el perfil y sale la puerta
  onTermsRequired: () => void useModerationStore(pinia).refreshMe(),
})

app.mount('#app')
// Al cerrar un diálogo o un menú, el foco vuelve a quien lo abrió (WCAG 2.4.3)
installFocusReturn()
