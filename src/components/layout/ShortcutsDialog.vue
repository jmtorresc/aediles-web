<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { mdiKeyboardOutline } from '@mdi/js'
import { SHORTCUT_HELP } from '@/lib/shortcuts'
import { useUiStore } from '@/stores/ui'

/** Ayuda de los atajos de teclado («?», docs/personalizacion.md#atajos-de-teclado). */
const ui = useUiStore()
const { t } = useI18n()
const keyLabel = (key: string): string => (key === 'Enter' ? t('shortcuts.enter') : key)
</script>

<template>
  <v-dialog v-model="ui.shortcutsOpen" max-width="560" scrollable :aria-label="$t('shortcuts.title')">
    <v-card :title="$t('shortcuts.title')" :prepend-icon="mdiKeyboardOutline">
      <!-- En pantallas bajas se desplaza: se puede recorrer con el teclado -->
      <v-card-text tabindex="0" role="region" :aria-label="$t('shortcuts.title')">
        <p class="text-body-medium text-medium-emphasis mb-4">{{ $t('shortcuts.intro') }}</p>
        <section v-for="group in SHORTCUT_HELP" :key="group.group" class="mb-4">
          <h3 class="text-title-small mb-2">{{ $t(`shortcuts.groups.${group.group}`) }}</h3>
          <dl class="shortcuts">
            <template v-for="item in group.items" :key="item.id">
              <dt>
                <template v-for="(combo, i) in item.keys" :key="i">
                  <span v-if="i > 0" class="text-medium-emphasis mx-1">{{ $t('shortcuts.or') }}</span>
                  <template v-for="(key, j) in combo" :key="key">
                    <span v-if="j > 0" class="mx-1" aria-hidden="true">+</span><v-kbd>{{ keyLabel(key) }}</v-kbd>
                  </template>
                </template>
              </dt>
              <dd class="text-body-medium">{{ $t(`shortcuts.items.${item.id}`) }}</dd>
            </template>
          </dl>
        </section>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="ui.shortcutsOpen = false">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.shortcuts { display: grid; grid-template-columns: 11rem 1fr; gap: 8px 16px; align-items: center; margin: 0; }
.shortcuts dt { white-space: nowrap; }
.shortcuts dd { margin: 0; }
/* En el móvil, cada atajo con su descripción debajo */
@media (max-width: 599px) {
  .shortcuts { grid-template-columns: 1fr; gap: 2px; }
  .shortcuts dt { white-space: normal; }
  .shortcuts dd { margin-bottom: 10px; }
}
</style>
