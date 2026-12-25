<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { moderationError } from '@/lib/moderation'
import { useModerationStore } from '@/stores/moderation'
import { useUiStore } from '@/stores/ui'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'

/** Confirmación de «Bloquear a…». Diálogo global: lo abre `moderation.blocking`. */
const moderation = useModerationStore()
const ui = useUiStore()
const { t } = useI18n()

// El nombre sigue en el título mientras el diálogo se cierra
const person = ref(moderation.blocking)
watch(() => moderation.blocking, (next) => {
  if (next) person.value = next
})

async function confirm(): Promise<void> {
  const who = person.value
  if (!who) return
  try {
    await moderation.block(who)
    ui.notify(t('moderation.blocked', { name: who.name }), { color: 'success' })
  } catch (failure) {
    ui.error(moderationError(failure, t))
  }
}
</script>

<template>
  <ConfirmDialog
    :model-value="!!moderation.blocking" :title="$t('moderation.blockTitle', { name: person?.name ?? '' })" :text="$t('moderation.blockText')"
    :confirm-label="$t('moderation.blockConfirm')" @update:model-value="(open: boolean) => { if (!open) moderation.blocking = null }" @confirm="confirm"
  />
</template>
