<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  mdiAccountMultiplePlusOutline, mdiDotsHorizontal, mdiEarth, mdiLock, mdiStar, mdiStarOutline, mdiAccountGroup, mdiCardMultipleOutline, mdiRobotOutline,
  mdiViewColumnOutline, mdiTableLarge, mdiChartBar, mdiFilterVariant, mdiDeleteRestore, mdiFlagOutline,
} from '@mdi/js'
import { api } from '@/api/http'
import type { Automation, Board, BoardVisibility } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { isLightBackground } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { usePresenceStore } from '@/stores/presence'
import { useModerationStore } from '@/stores/moderation'
import { buttonsOf, canUseButtons, loadButtons, pressButton, pressErrorMessage } from '@/composables/useAutomationButtons'
import InlineEdit from '@/components/common/InlineEdit.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import BoardMembersDialog from './BoardMembersDialog.vue'
import BoardSettingsDialog from './BoardSettingsDialog.vue'
import CustomFieldsDialog from './CustomFieldsDialog.vue'
import AutomationsDialog from './AutomationsDialog.vue'
import ExportBoardDialog from './ExportBoardDialog.vue'
import BoardStatsDialog from './BoardStatsDialog.vue'
import DeletedCardsDialog from './DeletedCardsDialog.vue'
import { boardFilters, filterBarOpen } from '@/composables/useBoardPrefs'

const props = defineProps<{ board: Board }>()
const replica = useReplicaStore()
const actions = useActions()
const ui = useUiStore()
const moderation = useModerationStore()
const router = useRouter()
const { t } = useI18n()
const membersOpen = ref(false)
const settingsOpen = ref(false)
const fieldsOpen = ref(false)
const automationsOpen = ref(false)
const exportOpen = ref(false)
const statsOpen = ref(false)
const trashOpen = ref(false)
// Filtro del tablero (docs/personalizacion.md#filtrar-el-tablero): el botón abre o cierra su barra
const filtering = computed(() => (boardFilters[props.board.id] ?? '').trim() !== '')
const filterOpen = computed(() => filtering.value || !!filterBarOpen[props.board.id])
function toggleFilter(): void {
  if (filtering.value) return
  filterBarOpen[props.board.id] = !filterBarOpen[props.board.id]
}
const route = useRoute()
// El escritorio y Android abren aquí las reglas para crearlas o editarlas (…/b/{id}?automations)
onMounted(() => {
  if (route.query.automations !== undefined && (props.board.my_role === 'admin' || props.board.my_role === 'member')) automationsOpen.value = true
})
// Tablero o tabla (docs/personalizacion.md#vista-de-tabla): se recuerda en la dirección
const view = computed<'board' | 'table'>(() => (route.query.view === 'table' ? 'table' : 'board'))
function setView(value: 'board' | 'table' | null): void {
  if (!value || value === view.value) return
  void router.replace({ query: { ...route.query, view: value === 'table' ? 'table' : undefined } })
}
// Sobre un fondo claro (color libre o imagen clara), texto oscuro y velo claro
const light = computed(() => isLightBackground(props.board.background))
const onBoard = computed(() => (light.value ? 'grey-darken-4' : 'white'))
const editable = computed(() => !props.board.closed_at && (props.board.my_role === 'admin' || props.board.my_role === 'member'))

function copyBoard(): void {
  ui.createBoardFrom = props.board.id
  ui.createBoardIn = props.board.workspace_id
}
// Quién más ve el tablero ahora (docs/sincronizacion.md#presencia)
const presence = usePresenceStore()
const viewers = computed(() => presence.viewersOf(props.board.id))
const viewersLabel = computed(() => t('presence.viewing', { names: new Intl.ListFormat(undefined, { type: 'conjunction' }).format(viewers.value.map((v) => v.name)) }))

// Botones de tablero (docs/automatizaciones.md#botones)
const boardButtons = computed(() => (canUseButtons(props.board) ? buttonsOf(props.board.id, 'board') : []))
function onMenu(open: boolean): void {
  if (open && canUseButtons(props.board) && ui.online) void loadButtons(props.board.id)
}
async function press(rule: Automation): Promise<void> {
  try {
    const runs = await pressButton(rule)
    ui.notify(runs > 0 ? t('automations.pressedCards', { name: rule.name, n: runs }, runs) : t('automations.pressedNothing', { name: rule.name }), { color: runs > 0 ? 'success' : undefined })
  } catch (error) {
    ui.error(pressErrorMessage(error, t('errors.generic')))
  }
}

const deleting = ref(false)
const isAdmin = computed(() => props.board.my_role === 'admin')
const members = computed(() => replica.membersOf(props.board.id))
const visibilityIcon = computed(() => ({ private: mdiLock, workspace: mdiAccountGroup, public: mdiEarth })[props.board.visibility as BoardVisibility])

async function setClosed(closed: boolean): Promise<void> {
  const { data } = await api<{ data: Board }>(`/boards/${props.board.id}`, { method: 'PATCH', body: { closed } })
  replica.put(replica.boards, data, true)
}

async function destroy(): Promise<void> {
  await api(`/boards/${props.board.id}`, { method: 'DELETE', body: { confirm: props.board.name } })
  replica.purgeBoard(props.board.id)
  ui.notify(t('board.deleted', { name: props.board.name }))
  await router.push({ name: 'home' })
}
</script>

<template>
  <div class="board-header d-flex align-center flex-wrap ga-2 px-4 py-2" :class="{ light }">
    <InlineEdit
      :model-value="board.name" :disabled="!isAdmin" :text-class="`text-title-large font-weight-bold ${light ? 'text-grey-darken-4' : 'text-white'}`" :label="$t('board.name')"
      @update:model-value="(name) => actions.updateBoard(board, { name })"
    />
    <v-btn
      icon variant="text" :color="onBoard" size="small" :aria-label="board.starred ? $t('board.unstar') : $t('board.star')"
      :title="board.starred ? $t('board.unstar') : $t('board.star')" @click="actions.star(board, !board.starred)"
    >
      <v-icon :icon="board.starred ? mdiStar : mdiStarOutline" :color="board.starred ? 'warning' : undefined" />
    </v-btn>
    <v-chip size="small" variant="tonal" :color="onBoard" :prepend-icon="visibilityIcon">{{ $t(`visibility.${board.visibility}`) }}</v-chip>
    <v-chip v-if="board.is_template" size="small" variant="flat" :color="onBoard" :prepend-icon="mdiCardMultipleOutline">{{ $t('template.badge') }}</v-chip>
    <v-btn-toggle
      :model-value="view" density="compact" variant="tonal" divided :color="onBoard" :base-color="onBoard" mandatory class="view-toggle" :aria-label="$t('table.viewToggle')"
      @update:model-value="setView"
    >
      <v-btn value="board" size="small" :prepend-icon="mdiViewColumnOutline" class="text-none">{{ $t('table.boardView') }}</v-btn>
      <v-btn value="table" size="small" :prepend-icon="mdiTableLarge" class="text-none">{{ $t('table.tableView') }}</v-btn>
    </v-btn-toggle>
    <v-btn
      v-if="view === 'board'" size="small" :variant="filterOpen ? 'flat' : 'tonal'" :color="filtering ? 'primary' : onBoard" :prepend-icon="mdiFilterVariant"
      class="text-none" :aria-pressed="filterOpen" :aria-label="filtering ? $t('boardFilter.active') : $t('boardFilter.title')" @click="toggleFilter"
    >
      {{ $t('boardFilter.button') }}
    </v-btn>
    <v-spacer />
    <div v-if="viewers.length" class="d-flex viewers mr-2" role="status" :aria-label="viewersLabel" :title="viewersLabel">
      <UserAvatar v-for="v in viewers.slice(0, 4)" :key="v.user_id" :user="{ id: v.user_id, name: v.name, avatar_url: v.avatar_url }" :size="28" />
      <v-avatar v-if="viewers.length > 4" size="28" color="surface" class="text-body-small">+{{ viewers.length - 4 }}</v-avatar>
    </div>
    <div class="d-flex members mr-1" role="button" tabindex="0" :aria-label="$t('board.members')" @click="membersOpen = true" @keydown.enter="membersOpen = true">
      <UserAvatar v-for="m in members.slice(0, 6)" :key="m.user.id" :user="m.user" :size="30" />
      <v-avatar v-if="members.length > 6" size="30" color="surface" class="text-body-small">+{{ members.length - 6 }}</v-avatar>
    </div>
    <v-btn :color="onBoard" variant="tonal" :prepend-icon="mdiAccountMultiplePlusOutline" class="text-none" @click="membersOpen = true">{{ $t('common.invite') }}</v-btn>
    <v-menu location="bottom end" @update:model-value="onMenu">
      <template #activator="{ props: menu }">
        <v-btn v-bind="menu" icon variant="text" :color="onBoard" :aria-label="$t('board.actions')"><v-icon :icon="mdiDotsHorizontal" /></v-btn>
      </template>
      <v-list role="menu" density="compact" min-width="240">
        <template v-if="boardButtons.length">
          <v-list-subheader>{{ $t('automations.buttons') }}</v-list-subheader>
          <v-list-item
            v-for="rule in boardButtons" :key="rule.id" :title="rule.name" :prepend-icon="mdiRobotOutline" role="menuitem" :disabled="!ui.online"
            @click="press(rule)"
          />
          <v-divider class="my-1" />
        </template>
        <v-list-item v-if="isAdmin" :title="$t('board.settings')" role="menuitem" @click="settingsOpen = true" />
        <v-list-item :title="$t('fields.manage')" role="menuitem" @click="fieldsOpen = true" />
        <v-list-item v-if="board.my_role === 'admin' || board.my_role === 'member'" :title="$t('automations.manage')" role="menuitem" @click="automationsOpen = true" />
        <v-list-item :title="$t('board.copy')" role="menuitem" @click="copyBoard" />
        <v-list-item :title="$t('stats.menu')" :prepend-icon="mdiChartBar" role="menuitem" @click="statsOpen = true" />
        <v-list-item v-if="editable" :title="$t('cardTrash.menu')" :prepend-icon="mdiDeleteRestore" role="menuitem" @click="trashOpen = true" />
        <v-list-item v-if="board.my_role === 'admin' || board.my_role === 'member'" :title="$t('export.menu')" role="menuitem" @click="exportOpen = true" />
        <v-list-item v-if="moderation.available" :title="$t('moderation.report')" :prepend-icon="mdiFlagOutline" role="menuitem" @click="moderation.reporting = { type: 'board', id: board.id }" />
        <v-list-item v-if="isAdmin && !board.closed_at" :title="$t('board.close')" role="menuitem" @click="setClosed(true)" />
        <v-list-item v-if="isAdmin && board.closed_at" :title="$t('board.reopen')" role="menuitem" @click="setClosed(false)" />
        <v-list-item v-if="isAdmin" :title="$t('board.delete')" role="menuitem" base-color="error" @click="deleting = true" />
      </v-list>
    </v-menu>
  </div>

  <BoardMembersDialog v-model="membersOpen" :board="board" />
  <BoardSettingsDialog v-model="settingsOpen" :board="board" />
  <CustomFieldsDialog v-model="fieldsOpen" :board="board" :editable="editable" />
  <AutomationsDialog v-model="automationsOpen" :board="board" />
  <ExportBoardDialog v-model="exportOpen" :board="board" />
  <BoardStatsDialog v-if="statsOpen" v-model="statsOpen" :board="board" />
  <DeletedCardsDialog v-if="trashOpen" v-model="trashOpen" :board="board" />
  <ConfirmDialog
    v-model="deleting" :title="$t('board.delete')" :text="board.name" :confirm-label="$t('common.delete')" :type-to-confirm="board.name"
    @confirm="destroy"
  />
</template>

<style scoped>
.board-header { background: rgba(0, 0, 0, .22); backdrop-filter: blur(6px); }
.board-header.light { background: rgba(255, 255, 255, .45); }
.members { cursor: pointer; }
.view-toggle { height: 32px; }
.viewers > * + * { margin-left: -6px; }
.viewers > * { box-shadow: 0 0 0 2px rgb(var(--v-theme-success)); }
.members > * + * { margin-left: -8px; box-shadow: 0 0 0 2px rgba(255, 255, 255, .7); }
</style>
