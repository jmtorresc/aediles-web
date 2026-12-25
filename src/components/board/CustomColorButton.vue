<script setup lang="ts">
import { ref, watch } from 'vue'
import { mdiCheck, mdiPaletteOutline } from '@mdi/js'
import { isHexColor } from '@/lib/palette'

/**
 * «Color personalizado» de los fondos de tablero: muestra el color libre elegido (si lo hay) y
 * abre un selector de color; el color solo se aplica al pulsar «Aplicar».
 */
const props = defineProps<{ selected: string | null }>()
const emit = defineEmits<{ pick: [color: string] }>()
const open = ref(false)
const color = ref('#3a7bd5')

watch(open, (v) => {
  if (v) color.value = props.selected ?? color.value
})

function apply(): void {
  // El selector puede devolver #rrggbbaa: el fondo no tiene transparencia
  const hex = color.value.slice(0, 7).toLowerCase()
  if (isHexColor(hex)) emit('pick', hex)
  open.value = false
}
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom start">
    <template #activator="{ props: menu }">
      <v-btn v-bind="menu" variant="tonal" class="text-none" :aria-pressed="!!selected" :prepend-icon="selected ? undefined : mdiPaletteOutline">
        <template v-if="selected" #prepend>
          <span class="dot" :style="{ background: selected }"><v-icon :icon="mdiCheck" color="white" size="14" /></span>
        </template>
        {{ $t('board.customColor') }}
      </v-btn>
    </template>
    <v-card :title="$t('board.customColor')">
      <v-color-picker v-model="color" mode="hex" :modes="['hex']" elevation="0" :aria-label="$t('board.customColor')" />
      <v-card-actions>
        <v-spacer />
        <v-btn @click="open = false">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" @click="apply">{{ $t('board.applyColor') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-menu>
</template>

<style scoped>
.dot { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .2); }
</style>
