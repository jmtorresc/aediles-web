import { ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '@/api/http'
import type { Board, LabelColor } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/** Plantilla incluida en el servidor (GET /board-templates, docs/personalizacion.md#plantillas-incluidas). */
export interface BuiltInTemplate {
  key: string
  name: string
  description: string | null
  /** Ilustración de la galería: su imagen es GET /board-backgrounds/gallery/{id}. */
  gallery: string | null
  color: string | null
  lists: string[]
  labels: { name: string; color: LabelColor }[]
  custom_fields: string[]
  cards: number
}

// El catálogo viene en el idioma de la cuenta: se pide una vez por idioma y sesión
const catalogs = ref<Record<string, BuiltInTemplate[]>>({})
const loading = new Map<string, Promise<void>>()

/** Las plantillas incluidas, en el idioma de la cuenta (null mientras llegan o sin conexión). */
export function useTemplateCatalog(): Ref<BuiltInTemplate[] | null> {
  const replica = useReplicaStore()
  const result = ref<BuiltInTemplate[] | null>(null)
  watch(() => replica.me?.locale ?? 'es', (locale) => {
    result.value = catalogs.value[locale] ?? null
    if (catalogs.value[locale] || loading.has(locale)) {
      void loading.get(locale)?.then(() => (result.value = catalogs.value[locale] ?? null))
      return
    }
    const request = api<{ data: BuiltInTemplate[] }>('/board-templates')
      .then(({ data }) => {
        catalogs.value[locale] = data
        if ((replica.me?.locale ?? 'es') === locale) result.value = data
      })
      .catch(() => undefined)
      .finally(() => loading.delete(locale))
    loading.set(locale, request)
  }, { immediate: true })
  return result
}

/** Usar una plantilla del espacio o dejar de usar un tablero como plantilla. */
export function useTemplateActions() {
  const replica = useReplicaStore()
  const ui = useUiStore()
  const { t } = useI18n()

  /** Abre «Nuevo tablero» con la plantilla elegida. */
  function createFrom(board: Board): void {
    ui.createBoardFrom = board.id
    ui.createBoardIn = board.workspace_id
  }

  /** Vuelve a ser un tablero normal (solo quien lo administra; necesita conexión). */
  async function stopTemplate(board: Board): Promise<void> {
    try {
      const { data } = await api<{ data: Board }>(`/boards/${board.id}`, { method: 'PATCH', body: { is_template: false } })
      replica.put(replica.boards, data, true)
      ui.notify(t('template.stopped', { name: board.name }), {
        action: { label: t('common.undo'), handler: () => void api<{ data: Board }>(`/boards/${board.id}`, { method: 'PATCH', body: { is_template: true } })
          .then(({ data: back }) => replica.put(replica.boards, back, true)).catch(() => ui.error(t('errors.generic'))) },
      })
    } catch {
      ui.error(t('errors.generic'))
    }
  }

  return { createFrom, stopTemplate }
}
