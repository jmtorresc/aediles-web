<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiHistory, mdiRestore } from '@mdi/js'
import { api } from '@/api/http'
import type { Card } from '@/api/types'
import { diffLines } from '@/lib/diff'
import { useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Historial de la descripción (docs/personalizacion.md#historial-de-la-descripción): las versiones
 * guardadas, quién y cuándo, la diferencia de cada una con la actual y «Restaurar», que es un
 * cambio más de la descripción y se puede deshacer.
 */
interface Version { id: string; description: string | null; user: { id: string; name: string } | null; created_at: string }

const props = defineProps<{ card: Card; editable: boolean }>()
const open = defineModel<boolean>({ required: true })
const actions = useActions()
const replica = useReplicaStore()
const ui = useUiStore()
const { t, d } = useI18n()
const versions = ref<Version[]>([])
const loading = ref(false)
const failed = ref(false)
const selected = ref<string | null>(null)

watch(open, async (on) => {
  if (!on) return
  loading.value = true
  failed.value = false
  try {
    versions.value = (await api<{ data: Version[] }>(`/cards/${props.card.id}/description-versions`)).data
    selected.value = versions.value[1]?.id ?? versions.value[0]?.id ?? null
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}, { immediate: true })

const current = computed(() => replica.cards[props.card.id]?.description ?? props.card.description ?? '')
const version = computed(() => versions.value.find((v) => v.id === selected.value) ?? null)
// De la versión elegida a la actual: lo que se recuperaría al restaurarla, en rojo; lo nuevo, en verde
const diff = computed(() => (version.value ? diffLines(version.value.description ?? '', current.value) : []))
const same = computed(() => (version.value?.description ?? '') === current.value)

function restore(): void {
  const card = replica.cards[props.card.id] ?? props.card
  const before = card.description
  const text = version.value?.description ?? null
  actions.updateCard(card, { description: text })
  open.value = false
  ui.notify(t('history.restored'), {
    color: 'success',
    action: { label: t('common.undo'), handler: () => actions.updateCard(replica.cards[props.card.id] ?? card, { description: before }) },
  })
}
</script>

<template>
  <v-dialog v-model="open" max-width="860" scrollable :aria-label="$t('history.title')">
    <v-card :title="$t('history.title')" :prepend-icon="mdiHistory">
      <v-card-text class="pa-0">
        <div v-if="loading" class="pa-8 d-flex justify-center"><v-progress-circular indeterminate color="primary" /></div>
        <v-alert v-else-if="failed" type="error" variant="tonal" class="ma-4">{{ $t('history.failed') }}</v-alert>
        <div v-else-if="!versions.length" class="pa-6 text-medium-emphasis">{{ $t('history.empty') }}</div>
        <div v-else class="history">
          <v-list class="versions" density="compact" :aria-label="$t('history.versions')" role="listbox">
            <v-list-item
              v-for="(v, i) in versions" :key="v.id" role="option" :aria-selected="selected === v.id" :active="selected === v.id"
              :title="v.user?.name ?? $t('history.before')" :subtitle="d(new Date(v.created_at), 'long')" @click="selected = v.id"
            >
              <template v-if="i === 0" #append><v-chip size="x-small" variant="tonal">{{ $t('history.latest') }}</v-chip></template>
            </v-list-item>
          </v-list>
          <div class="preview pa-4">
            <p class="text-body-small text-medium-emphasis mb-2">{{ same ? $t('history.same') : $t('history.diffHint') }}</p>
            <pre class="diff" :aria-label="$t('history.diff')"><template v-for="(line, i) in diff" :key="i"><span :class="line.type"><span class="sign" aria-hidden="true">{{ line.type === 'add' ? '+' : line.type === 'del' ? '−' : ' ' }}</span><span class="visually-hidden">{{ line.type === 'add' ? $t('history.added') : line.type === 'del' ? $t('history.removed') : '' }}</span>{{ line.text || ' ' }}
</span></template></pre>
          </div>
        </div>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="open = false">{{ $t('common.close') }}</v-btn>
        <v-btn v-if="editable" color="primary" variant="flat" :prepend-icon="mdiRestore" :disabled="!version || same" @click="restore">{{ $t('history.restore') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.history { display: grid; grid-template-columns: 260px 1fr; min-height: 320px; }
.versions { border-right: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); max-height: 60vh; overflow-y: auto; }
.preview { min-width: 0; overflow: auto; max-height: 60vh; }
.diff { white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.5 ui-monospace, monospace; margin: 0; }
.diff > span { display: block; padding: 0 6px; border-radius: 4px; }
.diff .add { background: rgba(46, 160, 67, .16); }
.diff .del { background: rgba(218, 54, 51, .16); text-decoration: line-through; text-decoration-color: rgba(218, 54, 51, .6); }
.sign { display: inline-block; width: 1.2em; opacity: .7; }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
@media (max-width: 640px) {
  .history { grid-template-columns: 1fr; }
  .versions { border-right: 0; border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); max-height: 200px; }
}
</style>
