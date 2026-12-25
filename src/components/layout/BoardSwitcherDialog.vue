<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { mdiMagnify, mdiStar } from '@mdi/js'
import { switchableBoards } from '@/lib/boardGroups'
import { boardBackground } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * «Cambiar de tablero» (atajo «b», docs/personalizacion.md#atajos-de-teclado): los tableros
 * abiertos, sin plantillas y con los destacados primero, filtrados por nombre. Intro abre el
 * primero; las flechas recorren la lista.
 */
const ui = useUiStore()
const replica = useReplicaStore()
const router = useRouter()
const query = ref('')
const boards = computed(() => switchableBoards(Object.values(replica.boards), query.value).slice(0, 50))

watch(() => ui.switcherOpen, (open) => {
  if (open) query.value = ''
})

function go(boardId: string): void {
  ui.switcherOpen = false
  void router.push({ name: 'board', params: { boardId } })
}

function openFirst(): void {
  const first = boards.value[0]
  if (first) go(first.id)
}
</script>

<template>
  <v-dialog v-model="ui.switcherOpen" max-width="520" location="top" class="mt-12" scrollable :aria-label="$t('switcher.title')">
    <v-card>
      <v-text-field
        v-model="query" :placeholder="$t('switcher.placeholder')" :prepend-inner-icon="mdiMagnify" variant="solo" flat autofocus hide-details
        class="px-2 pt-2" :aria-label="$t('switcher.title')" maxlength="120" @keydown.enter.prevent="openFirst"
      />
      <v-card-text class="pa-2 results">
        <v-list v-if="boards.length" density="compact" :aria-label="$t('switcher.title')">
          <v-list-item v-for="b in boards" :key="b.id" :title="b.name" :subtitle="replica.workspaces[b.workspace_id]?.name" @click="go(b.id)">
            <template #prepend><span class="swatch" :style="{ background: boardBackground(b.background) }"></span></template>
            <template v-if="b.starred" #append><v-icon :icon="mdiStar" size="16" color="warning" /></template>
          </v-list-item>
        </v-list>
        <p v-else class="text-medium-emphasis pa-3">{{ $t('switcher.empty') }}</p>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.results { max-height: 60vh; }
.swatch { display: inline-block; width: 24px; height: 18px; border-radius: 5px; margin-right: 12px; }
</style>
