import { createI18n } from 'vue-i18n'
import es from '@/locales/es.json'
import en from '@/locales/en.json'

export type Locale = 'es' | 'en'

const browser: Locale = navigator.language.toLowerCase().startsWith('en') ? 'en' : 'es'

export const i18n = createI18n({
  legacy: false,
  locale: browser,
  fallbackLocale: 'es',
  messages: { es, en },
  datetimeFormats: {
    es: {
      short: { day: 'numeric', month: 'short' },
      long: { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' },
      time: { hour: '2-digit', minute: '2-digit' },
      day: { weekday: 'long', day: 'numeric', month: 'long' },
      fullDay: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
      month: { month: 'long', year: 'numeric' },
      weekday: { weekday: 'short' },
    },
    en: {
      short: { day: 'numeric', month: 'short' },
      long: { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' },
      time: { hour: '2-digit', minute: '2-digit' },
      day: { weekday: 'long', day: 'numeric', month: 'long' },
      fullDay: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
      month: { month: 'long', year: 'numeric' },
      weekday: { weekday: 'short' },
    },
  },
})
