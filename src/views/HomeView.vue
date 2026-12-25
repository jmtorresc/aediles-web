<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  mdiCardMultipleOutline, mdiChevronDown, mdiChevronUp, mdiCogOutline, mdiDeleteRestore, mdiDotsVertical, mdiPlus, mdiStar, mdiTableLarge, mdiTrayArrowUp,
} from '@mdi/js'
import { api } from '@/api/http'
import type { DeletedBoard } from '@/api/types'
import { boardBackgroundStyle } from '@/composables/useBoardBackground'
import { openTemplateSections, toggleTemplateSection } from '@/composables/useBoardPrefs'
import { useTemplateActions } from '@/composables/useBoardTemplates'
import { backgroundImageName } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import DeletedBoardsDialog from '@/components/board/DeletedBoardsDialog.vue'

const replica = useReplicaStore()
const ui = useUiStore()
const templates = useTemplateActions()

// Papelera: los tableros borrados que la cuenta puede restaurar, por espacio (la API solo
// devuelve los que podría restaurar, así que a la mayoría no le sale nada)
const deleted = ref<Record<string, DeletedBoard[]>>({})
const trashOf = ref<string | null>(null)
const workspaceIds = computed(() => replica.sortedWorkspaces.map((w) => w.id).join(','))
watch(workspaceIds, () => {
  for (const w of replica.sortedWorkspaces) {
    api<{ data: DeletedBoard[] }>(`/workspaces/${w.id}/deleted-boards`)
      .then(({ data }) => (deleted.value[w.id] = data))
      .catch(() => undefined)
  }
}, { immediate: true })

function restored(workspaceId: string, boardId: string): void {
  deleted.value[workspaceId] = (deleted.value[workspaceId] ?? []).filter((b) => b.id !== boardId)
}
</script>

<template>
  <v-container class="py-8" max-width="1200">
    <template v-if="replica.starredBoards.length">
      <h2 class="text-title-large font-weight-bold mb-3 d-flex align-center"><v-icon :icon="mdiStar" color="warning" class="mr-2" />{{ $t('home.starred') }}</h2>
      <div class="grid mb-10">
        <router-link v-for="b in replica.starredBoards" :key="b.id" :to="{ name: 'board', params: { boardId: b.id } }" class="tile" :class="{ 'has-image': backgroundImageName(b.background) }" :style="boardBackgroundStyle(b, 'thumbnail')">
          <span class="tile-name">{{ b.name }}</span>
        </router-link>
      </div>
    </template>

    <v-empty-state
      v-if="!replica.sortedWorkspaces.length" :headline="$t('home.empty')" :text="$t('home.emptyHint')"
      :action-text="$t('home.createWorkspace')" @click:action="ui.createWorkspaceOpen = true"
    />

    <section v-for="w in replica.sortedWorkspaces" :key="w.id" class="mb-10">
      <!-- Las acciones bajan a otra línea en el móvil en vez de salirse de la pantalla -->
      <div class="d-flex align-center flex-wrap ga-1 mb-3">
        <v-avatar size="32" rounded="lg" color="secondary" class="mr-2 font-weight-bold">{{ w.name.charAt(0).toUpperCase() }}</v-avatar>
        <h2 class="text-title-large font-weight-bold">{{ w.name }}</h2>
        <v-spacer />
        <v-btn
          v-if="deleted[w.id]?.length" variant="text" size="small" :prepend-icon="mdiDeleteRestore" class="text-none"
          :text="$t('trash.action', { n: deleted[w.id]!.length })" @click="trashOf = w.id"
        />
        <v-btn
          v-if="replica.boardsOf(w.id).length" variant="text" size="small" :prepend-icon="mdiTableLarge" class="text-none"
          :to="{ name: 'workspace-table', params: { workspaceId: w.id } }" :text="$t('table.asTable')"
        />
        <v-btn v-if="w.my_role" variant="text" size="small" :prepend-icon="mdiTrayArrowUp" class="text-none" @click="ui.importBoardIn = w.id">{{ $t('import.action') }}</v-btn>
        <v-btn v-if="w.my_role" variant="text" size="small" :prepend-icon="mdiCogOutline" :to="{ name: 'workspace-settings', params: { workspaceId: w.id } }" class="text-none">{{ $t('nav.settings') }}</v-btn>
      </div>
      <div class="grid">
        <router-link v-for="b in replica.boardsOf(w.id)" :key="b.id" :to="{ name: 'board', params: { boardId: b.id } }" class="tile" :class="{ 'has-image': backgroundImageName(b.background) }" :style="boardBackgroundStyle(b, 'thumbnail')">
          <span class="tile-name">{{ b.name }}</span>
        </router-link>
        <button type="button" class="tile new" @click="ui.createBoardIn = w.id">
          <v-icon :icon="mdiPlus" class="mr-1" />{{ $t('home.createBoard') }}
        </button>
      </div>

      <!-- Plantillas del espacio, aparte de los tableros y plegadas por defecto -->
      <template v-if="replica.templatesOf(w.id).length">
        <v-btn
          variant="text" size="small" class="text-none mt-4 px-1 templates-toggle" :prepend-icon="mdiCardMultipleOutline"
          :append-icon="openTemplateSections.has(w.id) ? mdiChevronUp : mdiChevronDown"
          :aria-expanded="openTemplateSections.has(w.id)" :aria-controls="`home-templates-${w.id}`" @click="toggleTemplateSection(w.id)"
        >
          {{ $t('template.section', { n: replica.templatesOf(w.id).length }) }}
        </v-btn>
        <div v-show="openTemplateSections.has(w.id)" :id="`home-templates-${w.id}`" class="grid mt-3">
          <div v-for="b in replica.templatesOf(w.id)" :key="b.id" class="template-tile">
            <router-link
              :to="{ name: 'board', params: { boardId: b.id } }" class="tile template" :class="{ 'has-image': backgroundImageName(b.background) }"
              :style="boardBackgroundStyle(b, 'thumbnail')"
            >
              <span class="tile-name">{{ b.name }}</span>
              <v-chip size="x-small" variant="flat" color="surface" class="tile-badge" :prepend-icon="mdiCardMultipleOutline">{{ $t('template.badge') }}</v-chip>
            </router-link>
            <div class="d-flex align-center mt-1">
              <v-btn size="small" variant="text" class="text-none px-1" :prepend-icon="mdiPlus" @click="templates.createFrom(b)">{{ $t('template.useShort') }}</v-btn>
              <v-spacer />
              <v-menu v-if="b.my_role === 'admin'" location="bottom end">
                <template #activator="{ props: menu }">
                  <v-btn v-bind="menu" icon variant="text" size="small" :aria-label="$t('template.actions', { name: b.name })"><v-icon :icon="mdiDotsVertical" /></v-btn>
                </template>
                <v-list role="menu" density="compact">
                  <v-list-item role="menuitem" :title="$t('template.stop')" :disabled="!ui.online" @click="templates.stopTemplate(b)" />
                </v-list>
              </v-menu>
            </div>
          </div>
        </div>
      </template>
    </section>

    <DeletedBoardsDialog
      :model-value="trashOf !== null" :boards="trashOf ? deleted[trashOf] ?? [] : []"
      @update:model-value="(open) => !open && (trashOf = null)" @restored="(id) => trashOf && restored(trashOf, id)"
    />
  </v-container>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.tile {
  height: 104px; border-radius: 14px; padding: 12px 14px; display: flex; align-items: flex-start; text-decoration: none; color: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .2); transition: transform .12s, box-shadow .12s; position: relative; overflow: hidden;
}
.tile:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(0, 0, 0, .22); }
.tile:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.tile.has-image::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0, 0, 0, .45), rgba(0, 0, 0, 0) 70%); }
.tile-name { position: relative; font-weight: 700; font-size: 1rem; text-shadow: 0 1px 2px rgba(0, 0, 0, .35); overflow-wrap: anywhere; }
.tile.template { outline: 2px dashed rgba(var(--v-theme-on-surface), .35); outline-offset: 2px; flex-direction: column; justify-content: space-between; }
.tile-badge { position: relative; }
.template-tile { min-width: 0; }
.templates-toggle { letter-spacing: normal; }
.tile.new {
  border: 2px dashed rgba(var(--v-theme-on-surface), .25); background: transparent; color: rgba(var(--v-theme-on-surface), .75);
  align-items: center; justify-content: center; box-shadow: none; cursor: pointer; font: inherit; font-weight: 600;
}
</style>
