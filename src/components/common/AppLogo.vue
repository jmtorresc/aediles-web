<script setup lang="ts">
// Logotipo de Aediles (copia de docs/marca/aediles.svg). Va como <img> y no en línea
// para que sus clipPath no choquen de id cuando aparece más de una vez en la página.
import logoUrl from '@/assets/aediles.svg'

withDefaults(defineProps<{ size?: number }>(), { size: 32 })
</script>

<template>
  <img :src="logoUrl" :width="size" :height="size" alt="" draggable="false" class="app-logo" />
</template>

<style scoped>
.app-logo {
  display: inline-block;
  vertical-align: middle;
  flex: none;
}
</style>
