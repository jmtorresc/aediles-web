<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  mdiCalendarMonthOutline, mdiCardMultipleOutline, mdiChevronDown, mdiChevronUp, mdiCog, mdiDotsVertical, mdiInboxArrowDown, mdiMagnify, mdiPlus, mdiStar, mdiViewDashboardOutline,
} from '@mdi/js'
import type { SavedSearch } from '@/api/types'
import { useSavedSearches } from '@/composables/useSavedSearches'
import { openTemplateSections, toggleTemplateSection } from '@/composables/useBoardPrefs'
import { boardBackground } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import AppLogo from '@/components/common/AppLogo.vue'

const replica = useReplicaStore()
const ui = useUiStore()

const { t } = useI18n()
const saved = useSavedSearches()
// Cambiar el nombre de una búsqueda guardada
const renaming = ref<SavedSearch | null>(null)
const newName = ref('')
function startRename(search: SavedSearch): void {
  renaming.value = search
  newName.value = search.name
}
async function rename(): Promise<void> {
  const search = renaming.value
  if (!search || !newName.value.trim()) return
  renaming.value = null
  await saved.rename(search.id, newName.value).catch(() => ui.error(t('errors.generic')))
}
async function remove(search: SavedSearch): Promise<void> {
  await saved.remove(search.id).then(() => ui.notify(t('search.removed', { name: search.name }))).catch(() => ui.error(t('errors.generic')))
}

// Espacios plegados (por defecto, todos abiertos)
const folded = reactive(new Set<string>())
const isOpen = (id: string) => !folded.has(id)
function toggle(id: string): void {
  if (folded.has(id)) folded.delete(id)
  else folded.add(id)
}
</script>

<template>
  <div class="d-flex align-center ga-3 px-5 py-4">
    <AppLogo :size="32" />
    <span class="text-title-large font-weight-bold">{{ $t('app.name') }}</span>
  </div>

  <!--
    Lista semántica (ul/li) con las piezas de Vuetify: dentro de un v-list, sus elementos llevan
    roles de lista y de opción que no encajan con enlaces y grupos (WCAG 4.1.2). Fuera de él no
    llevan rol, los enlaces son enlaces y todo se alcanza con Tab.
  -->
  <ul class="v-list v-list--nav v-list--density-comfortable nav-list">
    <li><v-list-item nav slim :to="{ name: 'home' }" exact :prepend-icon="mdiViewDashboardOutline" :title="$t('nav.home')" /></li>
    <li>
      <v-list-item nav slim :to="{ name: 'inbox' }" :prepend-icon="mdiInboxArrowDown" :title="$t('nav.inbox')">
        <template v-if="replica.inboxCards.length" #append>
          <v-badge :content="replica.inboxCards.length" :label="$t('nav.inboxCount', replica.inboxCards.length)" inline color="secondary" />
        </template>
      </v-list-item>
    </li>
    <li><v-list-item nav slim :to="{ name: 'planner' }" :prepend-icon="mdiCalendarMonthOutline" :title="$t('nav.planner')" /></li>

    <li v-if="saved.list.value.length">
      <v-list-subheader tag="h2">{{ $t('search.savedTitle') }}</v-list-subheader>
      <ul class="plain">
        <!-- El menú va al lado y no dentro: nada de controles dentro de otro control -->
        <li v-for="search in saved.list.value" :key="search.id" class="d-flex align-center saved">
          <v-list-item
            nav slim role="button" density="compact" class="flex-grow-1" :prepend-icon="mdiMagnify" :title="search.name" :subtitle="search.query"
            @click="ui.openSearch(search.query)"
          />
          <v-menu location="bottom end">
            <template #activator="{ props: menu }">
              <v-btn v-bind="menu" icon variant="text" size="x-small" :aria-label="$t('search.savedActions', { name: search.name })">
                <v-icon :icon="mdiDotsVertical" />
              </v-btn>
            </template>
            <v-list density="compact" role="menu">
              <v-list-item role="menuitem" :title="$t('search.rename')" @click="startRename(search)" />
              <v-list-item role="menuitem" :title="$t('common.delete')" base-color="error" @click="remove(search)" />
            </v-list>
          </v-menu>
        </li>
      </ul>
    </li>

    <li v-if="replica.starredBoards.length">
      <v-list-subheader tag="h2">{{ $t('nav.starred') }}</v-list-subheader>
      <ul class="plain">
        <li v-for="board in replica.starredBoards" :key="board.id">
          <v-list-item nav slim :to="{ name: 'board', params: { boardId: board.id } }" :title="board.name">
            <template #prepend>
              <span class="board-swatch" :style="{ background: boardBackground(board.background) }"></span>
            </template>
            <template #append><v-icon :icon="mdiStar" size="16" color="warning" /></template>
          </v-list-item>
        </li>
      </ul>
    </li>

    <li>
      <v-list-subheader tag="h2">{{ $t('nav.workspaces') }}</v-list-subheader>
      <ul class="plain">
        <li v-for="workspace in replica.sortedWorkspaces" :key="workspace.id">
          <v-list-item
            nav slim
            role="button" :title="workspace.name" :aria-expanded="isOpen(workspace.id)" :aria-controls="`workspace-${workspace.id}`"
            @click="toggle(workspace.id)"
          >
            <template #prepend>
              <v-avatar size="28" rounded="lg" color="secondary" class="text-body-small font-weight-bold mr-2" aria-hidden="true">{{ workspace.name.charAt(0).toUpperCase() }}</v-avatar>
            </template>
            <template #append><v-icon :icon="isOpen(workspace.id) ? mdiChevronUp : mdiChevronDown" size="20" /></template>
          </v-list-item>
          <ul v-show="isOpen(workspace.id)" :id="`workspace-${workspace.id}`" class="plain group-items">
            <li v-for="board in replica.boardsOf(workspace.id)" :key="board.id">
              <v-list-item nav slim :to="{ name: 'board', params: { boardId: board.id } }" :title="board.name" density="compact">
                <template #prepend>
                  <span class="board-swatch" :style="{ background: boardBackground(board.background) }"></span>
                </template>
              </v-list-item>
            </li>
            <!-- Las plantillas, aparte y plegadas (docs/personalizacion.md#plantillas-de-tablero) -->
            <li v-if="replica.templatesOf(workspace.id).length">
              <v-list-item
                nav slim role="button" density="compact" :prepend-icon="mdiCardMultipleOutline"
                :title="$t('template.section', { n: replica.templatesOf(workspace.id).length })"
                :aria-expanded="openTemplateSections.has(workspace.id)" :aria-controls="`templates-${workspace.id}`"
                @click="toggleTemplateSection(workspace.id)"
              >
                <template #append><v-icon :icon="openTemplateSections.has(workspace.id) ? mdiChevronUp : mdiChevronDown" size="18" /></template>
              </v-list-item>
              <ul v-show="openTemplateSections.has(workspace.id)" :id="`templates-${workspace.id}`" class="plain group-items">
                <li v-for="board in replica.templatesOf(workspace.id)" :key="board.id">
                  <v-list-item nav slim :to="{ name: 'board', params: { boardId: board.id } }" :title="board.name" density="compact">
                    <template #prepend>
                      <span class="board-swatch template" :style="{ background: boardBackground(board.background) }"></span>
                    </template>
                  </v-list-item>
                </li>
              </ul>
            </li>
            <li>
              <v-list-item nav slim role="button" density="compact" :prepend-icon="mdiPlus" :title="$t('nav.newBoard')" @click="ui.createBoardIn = workspace.id" />
            </li>
            <li v-if="workspace.my_role">
              <v-list-item
                nav slim
                density="compact" :prepend-icon="mdiCog" :title="$t('nav.settings')"
                :to="{ name: 'workspace-settings', params: { workspaceId: workspace.id } }"
              />
            </li>
          </ul>
        </li>
      </ul>
    </li>
    <li><v-list-item nav slim role="button" :prepend-icon="mdiPlus" :title="$t('nav.newWorkspace')" @click="ui.createWorkspaceOpen = true" /></li>
  </ul>

  <v-dialog :model-value="renaming !== null" max-width="400" :aria-label="$t('search.rename')" @update:model-value="!$event && (renaming = null)">
    <v-card :title="$t('search.rename')">
      <v-card-text>
        <v-text-field v-model="newName" :label="$t('search.saveName')" maxlength="60" autofocus @keydown.enter="rename" />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="renaming = null">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!newName.trim()" @click="rename">{{ $t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.board-swatch { display: inline-block; width: 24px; height: 18px; border-radius: 5px; margin-right: 12px; flex: none; }
/* Plantilla: la muestra con un borde discontinuo, como las tarjetas plantilla */
.board-swatch.template { outline: 2px dashed rgba(var(--v-theme-on-surface), .45); outline-offset: 1px; }
.nav-list, .plain { list-style: none; margin: 0; }
.plain { padding: 0; }
.group-items { padding-inline-start: 16px; }
.saved { gap: 2px; }
.saved > .v-list-item { min-width: 0; }
.nav-list li + li { margin-top: 4px; }
/* Subtítulos como encabezados (estructura para lectores de pantalla) con el aspecto de siempre */
.nav-list h2.v-list-subheader { margin: 0; font-weight: inherit; }
</style>
