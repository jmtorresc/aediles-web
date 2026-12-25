<script setup lang="ts">
import { computed, ref } from 'vue'
import { mdiAccountOutline } from '@mdi/js'
import type { Card } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import UserAvatar from '@/components/common/UserAvatar.vue'

const props = defineProps<{ card: Card; editable: boolean }>()
const replica = useReplicaStore()
const actions = useActions()
const members = computed(() => replica.membersOf(props.card.board_id ?? ''))
const open = ref(false)
/** Para el atajo «m» (docs/personalizacion.md#atajos-de-teclado). */
defineExpose({ show: () => { if (props.editable && props.card.board_id) open.value = true } })
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom start">
    <template #activator="{ props: menu }">
      <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="mdiAccountOutline" :disabled="!editable || !card.board_id" class="text-none">{{ $t('card.members') }}</v-btn>
    </template>
    <v-card width="300" :title="$t('card.members')">
      <v-list role="menu" density="compact">
        <v-list-item v-for="m in members" :key="m.user.id" :title="m.user.name" :subtitle="`@${m.user.username}`" role="menuitemcheckbox" :aria-checked="card.member_ids.includes(m.user.id)" @click="actions.toggleMember(card, m.user.id, !card.member_ids.includes(m.user.id))">
          <template #prepend><UserAvatar :user="m.user" :size="30" class="mr-3" /></template>
          <template #append><v-checkbox-btn :model-value="card.member_ids.includes(m.user.id)" density="compact" class="flex-grow-0" tabindex="-1" aria-hidden="true" /></template>
        </v-list-item>
      </v-list>
    </v-card>
  </v-menu>
</template>
