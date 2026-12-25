<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiAccountCancelOutline, mdiAccountCheckOutline, mdiDotsHorizontal, mdiFlagOutline } from '@mdi/js'
import type { ReportSubject } from '@/api/types'
import { moderationError } from '@/lib/moderation'
import { useModerationStore, type Person } from '@/stores/moderation'
import { useUiStore } from '@/stores/ui'

/**
 * Menú «···» de una persona o de algo suyo: «Denunciar…» y «Bloquear a…» (o «Desbloquear a…»).
 * Con `subject` se denuncia eso (un comentario); sin él, a la persona. No sale sobre uno mismo.
 */
const props = withDefaults(defineProps<{ person: Person; subject?: { type: ReportSubject; id: string }; size?: string }>(), { subject: undefined, size: 'small' })
const moderation = useModerationStore()
const ui = useUiStore()
const { t } = useI18n()
const blocked = computed(() => moderation.isBlocked(props.person.id))

function report(): void {
  moderation.reporting = { ...(props.subject ?? { type: 'user' as const, id: props.person.id }), person: props.person }
}

async function unblock(): Promise<void> {
  try {
    await moderation.unblock(props.person)
    ui.notify(t('moderation.unblocked', { name: props.person.name }), { color: 'success' })
  } catch (failure) {
    ui.error(moderationError(failure, t))
  }
}
</script>

<template>
  <v-menu v-if="moderation.available && !moderation.isMe(person.id)" location="bottom end">
    <template #activator="{ props: menu }">
      <v-btn v-bind="menu" icon :size="size" variant="text" :aria-label="$t('moderation.optionsFor', { name: person.name })" :title="$t('moderation.optionsFor', { name: person.name })">
        <v-icon :icon="mdiDotsHorizontal" />
      </v-btn>
    </template>
    <v-list role="menu" density="compact" min-width="220">
      <v-list-item role="menuitem" :prepend-icon="mdiFlagOutline" :title="$t('moderation.report')" @click="report" />
      <v-list-item v-if="blocked" role="menuitem" :prepend-icon="mdiAccountCheckOutline" :title="$t('moderation.unblock', { name: person.name })" @click="unblock" />
      <v-list-item v-else role="menuitem" :prepend-icon="mdiAccountCancelOutline" :title="$t('moderation.block', { name: person.name })" base-color="error" @click="moderation.blocking = person" />
    </v-list>
  </v-menu>
</template>
