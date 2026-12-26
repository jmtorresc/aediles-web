<script setup lang="ts">
// Emblema de Aediles (copias de docs/marca/aediles.svg y aediles-32.svg). Va como <img> y no
// en línea para que sus clipPath no choquen de id cuando aparece más de una vez en la página.
// Hasta 40 px se usa el dibujo simplificado, que se lee mejor en pequeño.
import { computed } from 'vue'
import logoUrl from '@/assets/aediles.svg'
import smallLogoUrl from '@/assets/aediles-32.svg'

const props = withDefaults(defineProps<{ size?: number }>(), { size: 32 })
const src = computed(() => (props.size <= 40 ? smallLogoUrl : logoUrl))
</script>

<template>
  <img :src="src" :width="size" :height="size" alt="" draggable="false" class="app-logo" />
</template>

<style scoped>
.app-logo {
  display: inline-block;
  vertical-align: middle;
  flex: none;
}
</style>
