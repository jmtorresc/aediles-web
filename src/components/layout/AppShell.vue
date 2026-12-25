<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useDisplay } from 'vuetify'
import { mdiMagnify, mdiMenu } from '@mdi/js'
import { startSession } from '@/session'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import { boardTint, tintEnabled } from '@/composables/useTint'
import { useShortcuts } from '@/composables/useShortcuts'
import AppSidebar from './AppSidebar.vue'
import NotificationsMenu from './NotificationsMenu.vue'
import UserMenu from './UserMenu.vue'
import SearchDialog from './SearchDialog.vue'
import CreateWorkspaceDialog from './CreateWorkspaceDialog.vue'
import CreateBoardDialog from '@/components/board/CreateBoardDialog.vue'
import ImportBoardDialog from '@/components/board/ImportBoardDialog.vue'
import ShortcutsDialog from './ShortcutsDialog.vue'
import BoardSwitcherDialog from './BoardSwitcherDialog.vue'
import ReleaseNotesDialog from './ReleaseNotesDialog.vue'
import TermsGate from '@/components/moderation/TermsGate.vue'
import ReportDialog from '@/components/moderation/ReportDialog.vue'
import BlockDialog from '@/components/moderation/BlockDialog.vue'

const replica = useReplicaStore()
const ui = useUiStore()
const { mdAndUp } = useDisplay()
const drawer = ref<boolean | null>(null)
const failed = ref(false)
const drawerOpen = computed({ get: () => drawer.value ?? mdAndUp.value, set: (v) => (drawer.value = v) })

// Interfaz teñida con el fondo del tablero abierto (preferencia de este navegador)
const route = useRoute()
const tint = computed(() => {
  const boardId = typeof route.params.boardId === 'string' ? route.params.boardId : null
  const board = boardId && tintEnabled.value ? replica.boards[boardId] : null
  return board ? boardTint(board.background) : null
})
const tintStyle = computed(() => (tint.value ? { background: tint.value.background, color: tint.value.foreground } : undefined))

// Atajos de teclado (docs/personalizacion.md#atajos-de-teclado)
useShortcuts()

onMounted(async () => {
  try {
    await startSession()
  } catch {
    failed.value = true
  }
})
</script>

<template>
  <v-navigation-drawer v-model="drawerOpen" :permanent="mdAndUp" :temporary="!mdAndUp" width="280" :class="{ tinted: tint }" :style="tintStyle">
    <AppSidebar />
  </v-navigation-drawer>

  <v-app-bar flat :border="tint ? false : 'b'" density="comfortable" :class="{ tinted: tint, 'tint-light': tint?.light }" :style="tintStyle">
    <v-app-bar-nav-icon v-if="!mdAndUp" :icon="mdiMenu" :aria-label="$t('nav.menu')" @click="drawerOpen = !drawerOpen" />
    <v-btn
      class="search-btn ml-2 text-none justify-start" variant="tonal" rounded="xl" :prepend-icon="mdiMagnify"
      :aria-label="$t('search.placeholder')" @click="ui.searchOpen = true"
    >
      <span class="text-medium-emphasis">{{ $t('search.placeholder') }}</span>
      <template v-if="mdAndUp" #append><v-kbd class="ml-4">/</v-kbd></template>
    </v-btn>
    <v-spacer />
    <NotificationsMenu />
    <UserMenu class="mr-2" />
  </v-app-bar>

  <v-main>
    <v-banner v-if="!ui.online" color="warning" lines="one" density="compact" :text="$t('nav.offline')" sticky />
    <div v-if="failed" class="pa-8 text-center">
      <p class="mb-4">{{ $t('errors.generic') }}</p>
      <v-btn color="primary" @click="() => { failed = false; startSession().catch(() => (failed = true)) }">{{ $t('common.retry') }}</v-btn>
    </div>
    <div v-else-if="!replica.ready" class="d-flex justify-center align-center fill-height pa-16">
      <v-progress-circular indeterminate color="primary" :aria-label="$t('common.loading')" />
    </div>
    <router-view v-else />
  </v-main>

  <SearchDialog />
  <CreateWorkspaceDialog />
  <CreateBoardDialog />
  <ImportBoardDialog />
  <ShortcutsDialog />
  <BoardSwitcherDialog />
  <ReleaseNotesDialog />
  <ReportDialog />
  <BlockDialog />
  <!-- La última: queda por encima de cualquier otro diálogo abierto -->
  <TermsGate v-if="replica.ready" />
</template>

<style scoped>
.search-btn { min-width: min(420px, 50vw); height: 40px !important; }
/* Teñida: el texto y los iconos toman el color de contraste; lo secundario, un poco atenuado */
.tinted :deep(.text-medium-emphasis) { color: inherit !important; opacity: .78; }
.tinted :deep(.v-list) { background: transparent; color: inherit; }
.tinted :deep(.v-list-item), .tinted :deep(.v-list-subheader) { color: inherit; }
</style>
