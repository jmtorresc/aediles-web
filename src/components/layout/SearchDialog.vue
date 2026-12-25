<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { mdiCardTextOutline, mdiContentSaveOutline, mdiFilterVariant, mdiMagnify, mdiPound } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Board, Card } from '@/api/types'
import { boardBackground } from '@/lib/palette'
import { cardNumberLabel } from '@/lib/cardNumbers'
import { SEARCH_FILTERS, useSavedSearches } from '@/composables/useSavedSearches'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Búsqueda (docs/busqueda.md): texto libre y filtros `clave:valor`, que la API entiende en
 * español y en inglés. La ayuda muestra los filtros y la búsqueda actual se puede guardar.
 */
const ui = useUiStore()
const replica = useReplicaStore()
const router = useRouter()
const { t } = useI18n()
const saved = useSavedSearches()
const query = ref('')
const loading = ref(false)
const results = ref<{ boards: Board[]; cards: Card[] }>({ boards: [], cards: [] })
const naming = ref(false)
const name = ref('')
const savingSearch = ref(false)
const input = ref<{ focus?: () => void } | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined

const active = computed(() => query.value.trim().length >= 2)
const alreadySaved = computed(() => saved.list.value.some((s) => s.query === query.value.trim()))
const examples = computed(() => SEARCH_FILTERS.map((key) => ({ key, query: t(`search.filters.${key}.example`), text: t(`search.filters.${key}.text`) })))

watch(query, (q) => {
  clearTimeout(timer)
  naming.value = false
  if (q.trim().length < 2) {
    results.value = { boards: [], cards: [] }
    return
  }
  timer = setTimeout(async () => {
    controller?.abort()
    controller = new AbortController()
    loading.value = true
    try {
      results.value = await api('/search', { query: { q }, signal: controller.signal })
    } catch {
      // búsqueda cancelada o fallida: se mantiene el último resultado
    } finally {
      loading.value = false
    }
  }, 250)
})

watch(() => ui.searchOpen, (open) => {
  if (open) query.value = ui.searchQuery
  else {
    query.value = ''
    ui.searchQuery = ''
    naming.value = false
  }
})

/** Añade el filtro de ejemplo a lo que ya hay escrito. */
function addFilter(example: string): void {
  query.value = query.value.trim() ? `${query.value.trim()} ${example}` : example
  input.value?.focus?.()
}

function startNaming(): void {
  name.value = query.value.trim().slice(0, 60)
  naming.value = true
}

async function saveSearch(): Promise<void> {
  if (!name.value.trim()) return
  savingSearch.value = true
  try {
    await saved.add(name.value, query.value)
    naming.value = false
    ui.notify(t('search.saved'), { color: 'success' })
  } catch (error) {
    ui.error(error instanceof ApiError ? Object.values(error.errors)[0]?.[0] ?? error.message : t('errors.generic'))
  } finally {
    savingSearch.value = false
  }
}

function go(to: Parameters<typeof router.push>[0]): void {
  ui.searchOpen = false
  void router.push(to)
}
</script>

<template>
  <v-dialog v-model="ui.searchOpen" max-width="680" location="top" class="mt-12" scrollable :aria-label="$t('nav.search')">
    <v-card>
      <v-text-field
        ref="input" v-model="query" :placeholder="$t('search.placeholder')" :prepend-inner-icon="mdiMagnify" variant="solo" flat autofocus
        hide-details :loading="loading" class="px-2 pt-2" :aria-label="$t('nav.search')" maxlength="200"
      />
      <v-card-text class="pa-2 results">
        <template v-if="!active">
          <p class="text-medium-emphasis px-3 pt-2 pb-1">{{ $t('search.hint') }}</p>
          <v-list density="compact" :aria-label="$t('search.filtersTitle')">
            <v-list-subheader>
              <v-icon :icon="mdiFilterVariant" size="16" class="mr-1" />{{ $t('search.filtersTitle') }}
            </v-list-subheader>
            <v-list-item v-for="f in examples" :key="f.key" :subtitle="f.text" @click="addFilter(f.query)">
              <template #title><code class="filter">{{ f.query }}</code></template>
            </v-list-item>
          </v-list>
          <v-list v-if="saved.list.value.length" density="compact">
            <v-list-subheader>{{ $t('search.savedTitle') }}</v-list-subheader>
            <v-list-item v-for="s in saved.list.value" :key="s.id" :title="s.name" :subtitle="s.query" :prepend-icon="mdiMagnify" @click="query = s.query" />
          </v-list>
        </template>
        <template v-else>
          <v-list v-if="results.boards.length" density="comfortable">
            <v-list-subheader>{{ $t('search.boards') }}</v-list-subheader>
            <v-list-item v-for="b in results.boards" :key="b.id" :title="b.name" @click="go({ name: 'board', params: { boardId: b.id } })">
              <template #prepend><span class="swatch" :style="{ background: boardBackground(b.background) }"></span></template>
            </v-list-item>
          </v-list>
          <v-list v-if="results.cards.length" density="comfortable">
            <v-list-subheader>{{ $t('search.cards') }}</v-list-subheader>
            <v-list-item
              v-for="c in results.cards" :key="c.id" :title="c.title" :prepend-icon="cardNumberLabel(c.number) ? mdiPound : mdiCardTextOutline"
              :subtitle="[cardNumberLabel(c.number), c.board_id ? replica.boards[c.board_id]?.name : $t('nav.inbox')].filter(Boolean).join(' · ')"
              @click="go({ name: 'card', params: { cardId: c.id } })"
            />
          </v-list>
          <p v-if="!loading && !results.boards.length && !results.cards.length" class="text-medium-emphasis pa-3">{{ $t('search.empty') }}</p>
        </template>
      </v-card-text>
      <v-card-actions v-if="active && !alreadySaved" class="px-4">
        <template v-if="naming">
          <v-text-field
            v-model="name" :label="$t('search.saveName')" density="compact" hide-details maxlength="60" autofocus
            @keydown.enter="saveSearch" @keydown.esc.stop="naming = false"
          />
          <v-btn color="primary" variant="flat" :loading="savingSearch" :disabled="!name.trim()" @click="saveSearch">{{ $t('common.save') }}</v-btn>
          <v-btn variant="text" @click="naming = false">{{ $t('common.cancel') }}</v-btn>
        </template>
        <v-btn v-else variant="text" class="text-none" :prepend-icon="mdiContentSaveOutline" :disabled="saved.full.value || !ui.online" @click="startNaming">
          {{ saved.full.value ? $t('search.saveFull') : $t('search.save') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.swatch { display: inline-block; width: 28px; height: 20px; border-radius: 5px; margin-right: 12px; }
.results { max-height: 60vh; }
.filter { font-size: .95em; padding: 1px 6px; border-radius: 6px; background: rgba(var(--v-theme-on-surface), .07); }
</style>
