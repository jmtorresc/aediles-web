<script setup lang="ts">
import { computed } from 'vue'
import { avatarColor, initials } from '@/lib/palette'

const props = withDefaults(defineProps<{ user: { id: string; name: string; avatar_url?: string | null } | null | undefined; size?: number }>(), { size: 32 })
const color = computed(() => avatarColor(props.user?.id ?? '?'))
</script>

<template>
  <v-avatar :size="size" :color="user?.avatar_url ? undefined : color" :title="user?.name">
    <v-img v-if="user?.avatar_url" :src="user.avatar_url" :alt="user.name" />
    <!--
      Las iniciales son decorativas: el nombre lo da el título o el control que contiene el avatar.
      Van como contenido generado por CSS para que no cuenten como texto visible del control
      (WCAG 2.5.3: el nombre accesible debe contener el texto visible).
    -->
    <span v-else class="initials text-white font-weight-medium" aria-hidden="true" :data-initials="initials(user?.name ?? '?')" :style="{ fontSize: `${Math.round(size * 0.4)}px` }"></span>
  </v-avatar>
</template>

<style scoped>
.initials::before { content: attr(data-initials); }
</style>
