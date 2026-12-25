<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { mdiCheck, mdiContentCopy, mdiPlus, mdiTrayArrowUp } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Board, BoardVisibility } from '@/api/types'
import { BOARD_BACKGROUNDS, boardBackground, isHexColor } from '@/lib/palette'
import { boardBackgroundStyle } from '@/composables/useBoardBackground'
import { useTemplateCatalog, type BuiltInTemplate } from '@/composables/useBoardTemplates'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { useI18n } from 'vue-i18n'
import CustomColorButton from './CustomColorButton.vue'
import { useGallery, type GalleryImage } from '@/composables/useGallery'

/**
 * Crear un tablero (docs/personalizacion.md): en blanco, a partir de una plantilla incluida en el
 * servidor, de una plantilla propia o copiando otro tablero («Copiar tablero»).
 */
type Choice = { kind: 'blank' } | { kind: 'builtin'; key: string } | { kind: 'board'; id: string }

const ui = useUiStore()
const replica = useReplicaStore()
const router = useRouter()
const { t } = useI18n()
const name = ref('')
const background = ref('gradient-ocean')
const visibility = ref<BoardVisibility>('workspace')
const defaultLists = ref(true)
const choice = ref<Choice>({ kind: 'blank' })
/** Nombre que se puso solo al elegir: si no se ha tocado, se cambia al elegir otra cosa. */
const autoName = ref('')
const keepCards = ref(true)
const backgroundTouched = ref(false)
/** Ilustración de la galería elegida: se pone de fondo justo después de crear el tablero. */
const galleryPick = ref<GalleryImage | null>(null)
const gallery = useGallery()
const catalog = useTemplateCatalog()
const errors = ref<Record<string, string[]>>({})
const saving = ref(false)
const open = computed({ get: () => ui.createBoardIn !== null, set: (v) => { if (!v) { ui.createBoardIn = null; ui.createBoardFrom = null } } })

/** Tablero del que se parte (plantilla propia o tablero que se copia). */
const sourceBoard = computed(() => (choice.value.kind === 'board' ? replica.boards[choice.value.id] ?? null : null))
const builtin = computed(() => (choice.value.kind === 'builtin' ? catalog.value?.find((b) => b.key === (choice.value as { key: string }).key) ?? null : null))
/** «Copiar tablero»: el tablero de partida no es una plantilla. */
const copying = computed(() => {
  const from = ui.createBoardFrom ? replica.boards[ui.createBoardFrom] : null
  return from && !from.is_template ? from : null
})
const ownTemplates = computed(() => replica.boardTemplates)
const galleryById = computed(() => Object.fromEntries((gallery.value ?? []).map((g) => [g.id, g])))

/** Fondo de una plantilla incluida: su ilustración (o su tono medio mientras llega). */
function templateStyle(template: BuiltInTemplate): Record<string, string> {
  const image = template.gallery ? galleryById.value[template.gallery] : undefined
  return image
    ? { backgroundColor: image.color, backgroundImage: `url("${image.thumbnail_url}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { background: template.color ?? boardBackground({ type: 'gradient', value: 'gradient-ocean' }) }
}

/** El fondo del tablero de partida mientras no se elija otro (con su imagen, si la tiene). */
const inherited = computed(() => (sourceBoard.value && !backgroundTouched.value ? sourceBoard.value : null))
const previewStyle = computed(() => {
  if (galleryPick.value) return { backgroundColor: galleryPick.value.color, backgroundImage: `url("${galleryPick.value.thumbnail_url}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
  if (builtin.value && !backgroundTouched.value) return templateStyle(builtin.value)
  return inherited.value ? boardBackgroundStyle(inherited.value) : { background: boardBackground({ type: 'color', value: background.value }) }
})
const selected = computed(() => {
  if (galleryPick.value || (builtin.value && !backgroundTouched.value)) return null
  if (!inherited.value) return background.value
  return inherited.value.background.type === 'image' ? null : inherited.value.background.value
})
const customColor = computed(() => (isHexColor(selected.value) ? selected.value : null))
/** Listas que se verán en la vista previa: las de la plantilla, o tres de muestra. */
const previewLists = computed(() => builtin.value?.lists.slice(0, 6) ?? null)

watch(open, (v) => {
  if (!v) return
  const from = ui.createBoardFrom ? replica.boards[ui.createBoardFrom] : null
  choice.value = from ? { kind: 'board', id: from.id } : { kind: 'blank' }
  name.value = from && !from.is_template ? t('board.copyName', { name: from.name }) : from ? from.name : ''
  autoName.value = name.value
  keepCards.value = true
  backgroundTouched.value = false
  galleryPick.value = null
  errors.value = {}
})

function choose(next: Choice): void {
  choice.value = next
  backgroundTouched.value = false
  galleryPick.value = null
  const suggested = next.kind === 'builtin' ? catalog.value?.find((b) => b.key === next.key)?.name ?? ''
    : next.kind === 'board' ? (copying.value?.id === next.id ? t('board.copyName', { name: copying.value.name }) : replica.boards[next.id]?.name ?? '')
      : ''
  // Solo se cambia el nombre si no lo ha escrito la persona
  if (name.value.trim() === '' || name.value === autoName.value) {
    name.value = suggested
    autoName.value = suggested
  }
}

const isChosen = (c: Choice): boolean => choice.value.kind === c.kind
  && (c.kind === 'blank' || (c.kind === 'builtin' && (choice.value as { key: string }).key === c.key) || (c.kind === 'board' && (choice.value as { id: string }).id === c.id))

/** ¿Viene de otro sitio? Se cambia a la importación en el mismo espacio. */
function importInstead(): void {
  const workspace = ui.createBoardIn
  open.value = false
  ui.importBoardIn = workspace
}

function pickBackground(key: string): void {
  background.value = key
  backgroundTouched.value = true
  galleryPick.value = null
}

function pickGallery(image: GalleryImage): void {
  galleryPick.value = image
  backgroundTouched.value = true
}

async function create(): Promise<void> {
  if (!ui.createBoardIn) return
  saving.value = true
  try {
    const type = background.value.startsWith('gradient') ? 'gradient' : 'color'
    const body: Record<string, unknown> = { workspace_id: ui.createBoardIn, name: name.value, visibility: visibility.value }
    // A partir de otro tablero o de una plantilla se conserva su fondo salvo que se elija otro;
    // con una ilustración, mientras se pone, su tono medio
    if (galleryPick.value) body.background = { type: 'color', value: galleryPick.value.color }
    else if (choice.value.kind === 'blank' || backgroundTouched.value) body.background = { type, value: background.value }
    if (choice.value.kind === 'board') Object.assign(body, { source_board_id: choice.value.id, keep_cards: keepCards.value })
    else if (choice.value.kind === 'builtin') body.template = choice.value.key
    else body.default_lists = defaultLists.value
    const { data } = await api<{ data: Board }>('/boards', { method: 'POST', body })
    replica.put(replica.boards, data, true)
    const pick = galleryPick.value
    if (pick) {
      void api<{ data: Board }>(`/boards/${data.id}/background`, { method: 'POST', body: { gallery: pick.id } })
        .then(({ data: updated }) => replica.put(replica.boards, updated, true))
        .catch(() => ui.error(t('board.galleryFailed')))
    }
    open.value = false
    // Las listas y tarjetas de la plantilla llegan con el tablero
    await router.push({ name: 'board', params: { boardId: data.id } })
  } catch (error) {
    if (error instanceof ApiError) errors.value = error.errors
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <v-dialog v-model="open" max-width="680" scrollable :aria-label="$t('board.new')">
    <v-card :title="$t('board.new')">
      <v-card-text>
        <h3 id="start-with" class="text-title-small mb-2">{{ $t('template.source') }}</h3>
        <div class="choices mb-4" role="radiogroup" aria-labelledby="start-with">
          <button type="button" class="choice" role="radio" :aria-checked="isChosen({ kind: 'blank' })" @click="choose({ kind: 'blank' })">
            <span class="choice-art blank"><v-icon :icon="mdiPlus" /></span>
            <span class="choice-name">{{ $t('template.blank') }}</span>
          </button>
          <button
            v-if="copying" type="button" class="choice" role="radio" :aria-checked="isChosen({ kind: 'board', id: copying.id })"
            @click="choose({ kind: 'board', id: copying.id })"
          >
            <span class="choice-art" :style="boardBackgroundStyle(copying, 'thumbnail')"><v-icon :icon="mdiContentCopy" color="white" /></span>
            <span class="choice-name">{{ $t('template.copyOf', { name: copying.name }) }}</span>
          </button>
        </div>

        <template v-if="catalog?.length">
          <h3 id="builtin-templates" class="text-title-small mb-2">{{ $t('template.builtIn') }}</h3>
          <div class="choices mb-4" role="radiogroup" aria-labelledby="builtin-templates">
            <button
              v-for="tpl in catalog" :key="tpl.key" type="button" class="choice" role="radio" :aria-checked="isChosen({ kind: 'builtin', key: tpl.key })"
              :aria-description="tpl.description ?? undefined" @click="choose({ kind: 'builtin', key: tpl.key })"
            >
              <span class="choice-art" :style="templateStyle(tpl)"><v-icon v-if="isChosen({ kind: 'builtin', key: tpl.key })" :icon="mdiCheck" color="white" /></span>
              <span class="choice-name">{{ tpl.name }}</span>
            </button>
          </div>
        </template>

        <template v-if="ownTemplates.length">
          <h3 id="own-templates" class="text-title-small mb-2">{{ $t('template.yours') }}</h3>
          <div class="choices mb-4" role="radiogroup" aria-labelledby="own-templates">
            <button
              v-for="b in ownTemplates" :key="b.id" type="button" class="choice" role="radio" :aria-checked="isChosen({ kind: 'board', id: b.id })"
              @click="choose({ kind: 'board', id: b.id })"
            >
              <span class="choice-art" :style="boardBackgroundStyle(b, 'thumbnail')"><v-icon v-if="isChosen({ kind: 'board', id: b.id })" :icon="mdiCheck" color="white" /></span>
              <span class="choice-name">{{ b.name }}</span>
              <span v-if="b.workspace_id !== ui.createBoardIn" class="choice-sub">{{ replica.workspaces[b.workspace_id]?.name }}</span>
            </button>
          </div>
        </template>

        <div class="preview mb-2" :style="previewStyle">
          <template v-if="previewLists">
            <div v-for="l in previewLists" :key="l" class="preview-list named"><span>{{ l }}</span></div>
          </template>
          <template v-else>
            <div v-for="h in [56, 36, 72]" :key="h" class="preview-list" :style="{ height: `${h}px` }"></div>
          </template>
        </div>
        <p v-if="builtin" class="text-body-small text-medium-emphasis mb-4" role="status">
          {{ builtin.description }}
          {{ $t('template.builtInContents', { labels: builtin.labels.length, fields: builtin.custom_fields.length, cards: builtin.cards }) }}
        </p>
        <div v-else class="mb-4"></div>

        <v-text-field v-model="name" :label="$t('board.name')" :error-messages="errors.name ?? errors.template" maxlength="120" autofocus @keydown.enter="name.trim() && create()" />
        <p class="text-body-medium mb-2">{{ $t('board.background') }}</p>
        <div class="swatches mb-4" role="radiogroup" :aria-label="$t('board.background')">
          <button
            v-for="(value, key) in BOARD_BACKGROUNDS" :key="key" type="button" class="swatch" role="radio" :aria-checked="selected === key"
            :aria-label="$t(`backgrounds.${key}`)" :style="{ background: value }" @click="pickBackground(String(key))"
          >
            <v-icon v-if="selected === key" :icon="mdiCheck" color="white" size="18" />
          </button>
        </div>
        <div v-if="gallery?.length" class="gallery mb-3" role="radiogroup" :aria-label="$t('board.gallery')">
          <button
            v-for="image in gallery" :key="image.id" type="button" class="gallery-item" role="radio" :aria-checked="galleryPick?.id === image.id"
            :aria-label="image.name" :title="image.name" :style="{ backgroundColor: image.color, backgroundImage: `url(&quot;${image.thumbnail_url}&quot;)` }"
            @click="pickGallery(image)"
          >
            <v-icon v-if="galleryPick?.id === image.id" :icon="mdiCheck" color="white" size="18" />
          </button>
        </div>
        <div class="d-flex align-center flex-wrap ga-3 mb-4">
          <CustomColorButton :selected="customColor" @pick="pickBackground" />
          <span class="text-body-small text-medium-emphasis">{{ $t('board.imageAfterCreate') }}</span>
        </div>
        <v-select
          v-model="visibility" :label="$t('workspace.visibility')"
          :items="(['private', 'workspace', 'public'] as const).map((v) => ({ value: v, title: $t(`visibility.${v}`), subtitle: $t(`visibility.${v}Hint`) }))"
          item-props
        />
        <v-checkbox v-if="choice.kind === 'board'" v-model="keepCards" :label="$t('template.keepCards')" hide-details density="compact" />
        <v-checkbox v-else-if="choice.kind === 'blank'" v-model="defaultLists" :label="$t('board.defaultLists')" hide-details density="compact" />
      </v-card-text>
      <v-card-actions class="flex-wrap ga-2">
        <v-btn variant="text" class="text-none import-instead" :prepend-icon="mdiTrayArrowUp" @click="importInstead">{{ $t('import.fromNewBoard') }}</v-btn>
        <v-spacer />
        <v-btn @click="open = false">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="saving" :disabled="!name.trim()" @click="create">{{ $t('common.create') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
/* En pantallas estrechas, «Importar…» ocupa su propia fila en vez de salirse */
.import-instead { max-width: 100%; }
.import-instead :deep(.v-btn__content) { white-space: normal; text-align: start; }
.choices { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 10px; }
.choice {
  display: flex; flex-direction: column; align-items: stretch; gap: 4px; padding: 4px; border: 0; border-radius: 10px; background: transparent;
  color: inherit; font: inherit; text-align: start; cursor: pointer;
}
.choice:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.choice-art { height: 56px; border-radius: 8px; display: grid; place-items: center; background-size: cover; background-position: center; }
.choice-art.blank { border: 2px dashed rgba(var(--v-theme-on-surface), .3); }
.choice[aria-checked='true'] .choice-art { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.choice-name { font-size: .875rem; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
.choice-sub { font-size: .75rem; opacity: .7; overflow-wrap: anywhere; }
.preview { display: flex; gap: 8px; padding: 14px; border-radius: 12px; height: 110px; align-items: flex-start; overflow: hidden; }
.preview-list { width: 56px; border-radius: 6px; background: rgba(255, 255, 255, .85); flex: none; }
.preview-list.named { width: auto; max-width: 96px; padding: 6px 8px; font-size: .75rem; font-weight: 600; color: #1d1b20; }
.preview-list.named span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.swatches { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
.swatch { height: 36px; border-radius: 8px; border: 0; cursor: pointer; display: grid; place-items: center; }
.swatch:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.gallery { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
.gallery-item { aspect-ratio: 16 / 10; border-radius: 8px; border: 0; cursor: pointer; background-size: cover; background-position: center; display: grid; place-items: center; }
.gallery-item[aria-checked='true'] { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.gallery-item:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
</style>
