<script setup lang="ts">
import { computed, ref } from 'vue'
import { mdiMagnify, mdiOpenInNew, mdiScaleBalance } from '@mdi/js'
import { libraries, searchLibraries } from '@/lib/licenses'

/**
 * «Licencias de terceros»: las bibliotecas que van en la compilación, con el texto de su licencia
 * y dónde está su código (src/lib/licenses.ts). Se carga bajo demanda desde «Acerca de»: el
 * inventario no pesa en el arranque.
 */
defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const query = ref('')
const found = computed(() => searchLibraries(libraries, query.value))
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="680" scrollable :aria-label="$t('licenses.title')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('licenses.title')" :prepend-icon="mdiScaleBalance">
      <div class="px-6 pb-3">
        <p class="text-body-medium text-medium-emphasis mb-4">{{ $t('licenses.intro') }}</p>
        <v-text-field
          v-model="query" :label="$t('licenses.search')" :prepend-inner-icon="mdiMagnify" density="compact" variant="outlined" hide-details clearable
          autocomplete="off" spellcheck="false"
        />
      </div>
      <v-divider />
      <v-card-text class="pa-0">
        <p v-if="!found.length" class="text-medium-emphasis pa-6 mb-0" role="status">{{ $t('licenses.none') }}</p>
        <v-expansion-panels v-else variant="accordion" flat>
          <v-expansion-panel v-for="library in found" :key="library.name">
            <v-expansion-panel-title>
              <span class="library flex-grow-1">
                <span class="font-weight-medium">{{ library.name }}</span>
                <span v-if="library.version" class="text-medium-emphasis ml-2">{{ library.version }}</span>
              </span>
              <v-chip size="small" variant="tonal" class="mx-3 flex-none">{{ library.license }}</v-chip>
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <p v-if="library.within" class="text-body-medium text-medium-emphasis mb-2">{{ $t('licenses.within', { name: library.within }) }}</p>
              <v-btn
                v-if="library.url" :href="library.url" target="_blank" rel="noopener" variant="text" color="primary" size="small" class="text-none source mb-2"
                :append-icon="mdiOpenInNew"
              >
                {{ $t('licenses.source') }}
              </v-btn>
              <pre class="license text-body-small pa-3" tabindex="0" :aria-label="$t('licenses.textOf', { name: library.name })">{{ library.text }}</pre>
              <template v-if="library.notice">
                <p class="text-label-large mt-4 mb-2">{{ $t('licenses.notice') }}</p>
                <pre class="license text-body-small pa-3" tabindex="0" :aria-label="$t('licenses.noticeOf', { name: library.name })">{{ library.notice }}</pre>
              </template>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </v-card-text>
      <v-divider />
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.library { overflow-wrap: anywhere; }
.flex-none { flex: none; }
.source { margin-left: -8px; }
.license {
  margin: 0; max-height: 320px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; border-radius: var(--aediles-radius);
  background: rgba(var(--v-theme-on-surface), .05); font-family: ui-monospace, "Cascadia Code", "Source Code Pro", monospace; font-size: .8rem; line-height: 1.5;
}
</style>
