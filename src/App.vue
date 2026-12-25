<script setup lang="ts">
import { mdiClose } from '@mdi/js'
import { useUiStore, type Toast } from '@/stores/ui'

const ui = useUiStore()

/** La acción del aviso («Deshacer», «Abrir»…) y después se cierra. */
function act(item: unknown, close: () => void): void {
  ;(item as Toast).action?.handler()
  close()
}
</script>

<template>
  <v-app>
    <router-view />
    <v-snackbar-queue v-model="ui.toasts" :timeout="5000" location="bottom start" closable>
      <template #text="{ item }">{{ (item as Toast).text }}</template>
      <template #actions="{ item, props }">
        <v-btn v-if="(item as Toast).action" variant="text" class="text-none font-weight-bold" @click="act(item, props.onClick)">{{ (item as Toast).action!.label }}</v-btn>
        <v-btn icon variant="text" size="small" :aria-label="$t('common.close')" @click="props.onClick"><v-icon :icon="mdiClose" /></v-btn>
      </template>
    </v-snackbar-queue>
  </v-app>
</template>
