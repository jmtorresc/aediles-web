<script setup lang="ts">
import { computed } from 'vue'
import { useTheme } from 'vuetify'
import type { Label } from '@/api/types'
import { LABEL_COLORS } from '@/lib/palette'
import { useReplicaStore } from '@/stores/replica'

/** Etiqueta de color. En modo daltonismo muestra además un símbolo y siempre el nombre. */
/**
 * `generated`: el texto se pinta con CSS (sin nodos de texto), para cuando la etiqueta va dentro
 * de un control cuyo nombre accesible ya la nombra (las tarjetas del tablero, WCAG 2.5.3).
 */
const props = withDefaults(defineProps<{ label: Pick<Label, 'name' | 'color'>; compact?: boolean; generated?: boolean }>(), { compact: false, generated: false })
const theme = useTheme()
const replica = useReplicaStore()
const colorblind = computed(() => replica.me?.colorblind_mode ?? false)
const swatch = computed(() => LABEL_COLORS[props.label.color])
/** ¿Lleva texto a la vista (nombre o símbolo)? */
const hasText = computed(() => colorblind.value || (!!props.label.name && !props.compact))
// Con texto, siempre el tono claro: el texto oscuro solo llega a 4,5:1 sobre él (en el oscuro,
// rojo, morado, azul, rosa y gris se quedan cortos con cualquier texto). Las barras de color sin
// texto, con el tono del tema.
const background = computed(() => (theme.current.value.dark && !hasText.value ? swatch.value.dark : swatch.value.light))
</script>

<template>
  <span
    class="label-chip"
    :class="{ compact: compact && !colorblind && !label.name }"
    :style="{ background }"
    :title="label.name ?? $t(`colors.${label.color}`)"
  >
    <template v-if="generated">
      <span v-if="colorblind" aria-hidden="true" class="gen" :data-text="swatch.pattern"></span>
      <span v-if="label.name && (!compact || colorblind)" aria-hidden="true" class="gen" :data-text="label.name"></span>
    </template>
    <template v-else>
      <span v-if="colorblind" aria-hidden="true">{{ swatch.pattern }}</span>
      <span v-if="label.name && (!compact || colorblind)">{{ label.name }}</span>
    </template>
    <span v-if="!generated && !(label.name && (!compact || colorblind)) && (colorblind || !compact)" class="sr-only">{{ $t(`colors.${label.color}`) }}</span>
  </span>
</template>

<style scoped>
.label-chip {
  display: inline-flex; align-items: center; gap: 4px; min-height: 20px; min-width: 40px;
  padding: 0 8px; border-radius: 6px; font-size: 12px; font-weight: 600; color: #1c1e29; line-height: 20px;
}
.label-chip.compact { min-height: 8px; height: 8px; min-width: 36px; padding: 0; }
.gen::before { content: attr(data-text); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>
