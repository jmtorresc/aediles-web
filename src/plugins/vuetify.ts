import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { md3 } from 'vuetify/blueprints'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'
import { es, en } from 'vuetify/locale'

/** Nonce de la CSP que pone nginx en cada respuesta (los estilos del tema lo necesitan). */
const cspNonce = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')?.content

/**
 * Material Design 3 con la paleta del logotipo (docs/diseno.md#marca-y-logotipo):
 * terracota como primario y azul como secundario, ajustados para contraste AA.
 */
export const vuetify = createVuetify({
  blueprint: md3,
  icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
  locale: { locale: 'es', fallback: 'en', messages: { es, en } },
  theme: {
    defaultTheme: 'system',
    cspNonce: cspNonce && !cspNonce.startsWith('__') ? cspNonce : undefined,
    themes: {
      light: {
        dark: false,
        colors: {
          primary: '#C2411F',
          secondary: '#1267B3',
          background: '#F6F4F1',
          surface: '#FFFFFF',
          'surface-variant': '#ECE6E1',
          'on-surface-variant': '#4F4540',
          error: '#B3261E',
          success: '#1F7A45',
          warning: '#9A6700',
          info: '#1267B3',
        },
        // Textos secundarios y rótulos de los campos con contraste AA (con 0,6 quedaban en 4,3:1)
        variables: { 'medium-emphasis-opacity': 0.7 },
      },
      dark: {
        dark: true,
        colors: {
          primary: '#FF8C69',
          secondary: '#8AC4FF',
          background: '#16130F',
          surface: '#1F1B18',
          'surface-variant': '#4F4540',
          'on-surface-variant': '#D7C2B9',
          error: '#FFB4AB',
          success: '#6FD49A',
          warning: '#F2C14E',
          info: '#8AC4FF',
        },
      },
    },
  },
  defaults: {
    VBtn: { rounded: 'lg' },
    VTextField: { variant: 'outlined', density: 'comfortable' },
    VTextarea: { variant: 'outlined' },
    VSelect: { variant: 'outlined', density: 'comfortable' },
    VCard: { rounded: 'xl' },
    VDialog: { maxWidth: 560 },
  },
})
