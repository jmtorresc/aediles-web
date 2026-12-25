<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiCodeJson, mdiFileDelimitedOutline } from '@mdi/js'
import { apiDownload, ApiError } from '@/api/http'
import type { Board } from '@/api/types'
import { exportFilename, saveBlob } from '@/lib/download'
import { useUiStore } from '@/stores/ui'

/**
 * Exportar un tablero (docs/personalizacion.md#exportar-un-tablero): JSON completo o CSV para
 * una hoja de cálculo. Se descarga con el token y se guarda con el nombre que da el servidor.
 */
const props = defineProps<{ modelValue: boolean; board: Board }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const ui = useUiStore()
const { t } = useI18n()
const format = ref<'json' | 'csv'>('json')
const busy = ref(false)

async function submit(): Promise<void> {
  busy.value = true
  try {
    const { blob, filename } = await apiDownload(`/boards/${props.board.id}/export`, { query: { format: format.value } })
    saveBlob(blob, filename ?? exportFilename(props.board.name, format.value))
    emit('update:modelValue', false)
  } catch (error) {
    ui.error(error instanceof ApiError && error.message ? error.message : t('errors.generic'))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="460" :aria-label="$t('export.title')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('export.title')" :subtitle="board.name">
      <v-card-text>
        <v-radio-group v-model="format" :label="$t('export.format')" hide-details>
          <v-radio value="json">
            <template #label>
              <div class="d-flex align-start py-1">
                <v-icon :icon="mdiCodeJson" class="mr-3 mt-1" />
                <div><div class="font-weight-medium">{{ $t('export.json') }}</div><div class="text-body-small text-medium-emphasis">{{ $t('export.jsonHint') }}</div></div>
              </div>
            </template>
          </v-radio>
          <v-radio value="csv">
            <template #label>
              <div class="d-flex align-start py-1">
                <v-icon :icon="mdiFileDelimitedOutline" class="mr-3 mt-1" />
                <div><div class="font-weight-medium">{{ $t('export.csv') }}</div><div class="text-body-small text-medium-emphasis">{{ $t('export.csvHint') }}</div></div>
              </div>
            </template>
          </v-radio>
        </v-radio-group>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="busy" :disabled="!ui.online" @click="submit">{{ $t('export.action') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
