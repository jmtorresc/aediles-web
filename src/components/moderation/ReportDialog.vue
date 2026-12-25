<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiShieldAccountOutline } from '@mdi/js'
import { REPORT_REASONS, type ReportReason } from '@/api/types'
import { moderationError } from '@/lib/moderation'
import { useModerationStore } from '@/stores/moderation'
import { useUiStore } from '@/stores/ui'

/**
 * «Denunciar…» un comentario, una tarjeta, un adjunto, un tablero o a una persona: la denuncia
 * llega a quien administra el servidor. Diálogo global: lo abre `moderation.reporting`.
 */
const moderation = useModerationStore()
const ui = useUiStore()
const { t } = useI18n()
const reason = ref<ReportReason | null>(null)
const details = ref('')
const alsoBlock = ref(false)
const sending = ref(false)
const error = ref('')

// El contenido sigue pintado mientras el diálogo se cierra (animación de salida)
const target = ref(moderation.reporting)
watch(() => moderation.reporting, (next) => {
  if (!next) return
  target.value = next
  reason.value = null
  details.value = ''
  alsoBlock.value = false
  error.value = ''
})

const title = computed(() => {
  switch (target.value?.type) {
    case 'comment': return t('moderation.reportComment')
    case 'card': return t('moderation.reportCard')
    case 'attachment': return t('moderation.reportAttachment')
    case 'board': return t('moderation.reportBoard')
    default: return t('moderation.reportUser', { name: target.value?.person?.name ?? '' })
  }
})
/** Persona a la que se puede bloquear de paso: el autor conocido, si no es uno mismo ni lo está ya. */
const blockable = computed(() => {
  const person = target.value?.person
  return person && !moderation.isMe(person.id) && !moderation.isBlocked(person.id) ? person : null
})

function close(): void {
  if (!sending.value) moderation.reporting = null
}

async function send(): Promise<void> {
  if (!target.value || !reason.value || sending.value) return
  error.value = ''
  sending.value = true
  try {
    await moderation.report(target.value, reason.value, details.value)
  } catch (failure) {
    error.value = moderationError(failure, t)
    sending.value = false
    return
  }
  const person = alsoBlock.value ? blockable.value : null
  moderation.reporting = null
  sending.value = false
  ui.notify(t('moderation.sent'), { color: 'success' })
  // La denuncia ya está enviada: si el bloqueo falla, se avisa aparte
  if (person) await moderation.block(person).catch((failure: unknown) => ui.error(moderationError(failure, t)))
}
</script>

<template>
  <v-dialog :model-value="!!moderation.reporting" max-width="520" scrollable :persistent="sending" :aria-label="title" @update:model-value="close">
    <v-card :title="title">
      <v-card-text class="pt-2">
        <v-radio-group v-model="reason" :label="$t('moderation.whatsWrong')" color="primary" hide-details class="reasons mb-4">
          <v-radio v-for="r in REPORT_REASONS" :key="r" :value="r" :label="$t(`moderation.reasons.${r}`)" />
        </v-radio-group>
        <v-textarea v-model="details" :label="$t('moderation.details')" rows="2" auto-grow max-rows="8" maxlength="2000" counter persistent-counter />
        <v-checkbox
          v-if="blockable" v-model="alsoBlock" color="primary" hide-details density="comfortable" class="mt-1"
          :label="$t('moderation.alsoBlock', { name: blockable.name })"
        />
        <div class="note d-flex ga-3 pa-3 mt-3 text-body-medium">
          <v-icon :icon="mdiShieldAccountOutline" size="20" class="flex-none mt-1" aria-hidden="true" />
          <span>{{ $t('moderation.note') }}</span>
        </div>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-4" role="alert">{{ error }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn :disabled="sending" @click="close">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :disabled="!reason" :loading="sending" @click="send">{{ $t('moderation.send') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.reasons :deep(.v-label) { opacity: 1; }
.reasons :deep(.v-selection-control-group) { margin-top: 4px; }
.note { border-radius: var(--aediles-radius); background: rgba(var(--v-theme-on-surface), .05); color: rgba(var(--v-theme-on-surface), .78); }
.flex-none { flex: none; }
</style>
