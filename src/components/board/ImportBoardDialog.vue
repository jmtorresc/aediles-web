<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { mdiAlertCircleOutline, mdiCheckCircleOutline, mdiFileUploadOutline, mdiTrayArrowUp } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { ImportJob } from '@/api/types'
import { gzip, MAX_IMPORT_BYTES, uploadErrorMessage } from '@/lib/uploads'
import { countsToShow, CSV_COLUMNS, IMPORT_ACCEPT, isGzipName, sourceKey, uploadName } from '@/lib/importFiles'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

/**
 * Importar un tablero (docs/importacion.md): se sube la exportación JSON de Trello o de Aediles,
 * o un CSV; se revisa el resumen y se asigna quién es quién, y se sigue el trabajo hasta ver el
 * informe. El formato lo decide la API por el contenido.
 */
const ui = useUiStore()
const replica = useReplicaStore()
const router = useRouter()
const { t } = useI18n()

const open = computed({ get: () => ui.importBoardIn !== null, set: (v) => { if (!v) close() } })
const workspaceId = computed(() => ui.importBoardIn)
const file = ref<File | null>(null)
const job = ref<ImportJob | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const name = ref('')
const members = ref<Record<string, string | null>>({})
const archived = ref(false)
const comments = ref(true)
let timer: ReturnType<typeof setTimeout> | undefined

const step = computed(() => {
  switch (job.value?.status) {
    case undefined: return 'pick'
    case 'pending': return 'review'
    case 'done': return 'done'
    case 'failed': return 'failed'
    default: return 'progress'
  }
})
const format = computed(() => sourceKey(job.value?.source))
const people = computed(() => [
  { value: null, title: t('import.nobody') },
  ...(workspaceId.value ? replica.workspaceMembersOf(workspaceId.value) : [])
    .map((m) => ({ value: m.user.id as string | null, title: m.user.name, subtitle: `@${m.user.username}` }))
    .sort((a, b) => a.title.localeCompare(b.title)),
])

watch(open, (v) => {
  if (!v) return
  file.value = null
  job.value = null
  error.value = null
  archived.value = false
  comments.value = true
})
onBeforeUnmount(() => clearTimeout(timer))

async function upload(): Promise<void> {
  if (!file.value || !workspaceId.value) return
  error.value = null
  if (file.value.size > MAX_IMPORT_BYTES) {
    error.value = t('import.tooBig')
    return
  }
  busy.value = true
  try {
    const original = file.value
    const compressed = isGzipName(original.name) ? null : await gzip(original).catch(() => null)
    const form = new FormData()
    form.append('file', compressed ?? original, uploadName(original.name, !!compressed))
    const { data } = await api<{ data: ImportJob }>(`/workspaces/${workspaceId.value}/imports`, { method: 'POST', body: form })
    job.value = data
    name.value = data.preview?.name ?? ''
    members.value = Object.fromEntries((data.preview?.members ?? []).map((m) => [m.id, m.suggested_user_id]))
  } catch (e) {
    error.value = uploadErrorMessage(e, t, 'file')
  } finally {
    busy.value = false
  }
}

async function start(): Promise<void> {
  if (!job.value) return
  busy.value = true
  error.value = null
  try {
    const { data } = await api<{ data: ImportJob }>(`/imports/${job.value.id}/start`, {
      method: 'POST',
      body: { name: name.value.trim() || job.value.preview?.name, members: members.value, archived: archived.value, comments: comments.value },
    })
    job.value = data
    poll()
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : t('errors.generic')
  } finally {
    busy.value = false
  }
}

/** Mientras está en cola o en marcha, se consulta cada segundo y medio. */
function poll(): void {
  clearTimeout(timer)
  if (!job.value || !['queued', 'running'].includes(job.value.status)) {
    // El tablero nuevo llega por la sincronización; se pide ya para poder abrirlo
    if (job.value?.status === 'done') void replica.sync()
    return
  }
  timer = setTimeout(async () => {
    try {
      job.value = (await api<{ data: ImportJob }>(`/imports/${job.value!.id}`)).data
    } catch {
      // Sin conexión: se vuelve a intentar
    }
    poll()
  }, 1500)
}

async function openBoard(): Promise<void> {
  const boardId = job.value?.result?.board_id
  close()
  if (boardId) await router.push({ name: 'board', params: { boardId } })
}

/** Al cerrar sin confirmar se descarta la importación (y su fichero en el servidor). */
function close(): void {
  clearTimeout(timer)
  if (job.value?.status === 'pending') void api(`/imports/${job.value.id}`, { method: 'DELETE' }).catch(() => undefined)
  ui.importBoardIn = null
}
</script>

<template>
  <v-dialog v-model="open" max-width="580" scrollable :persistent="step === 'progress'" :aria-label="$t('import.title')">
    <v-card :title="$t('import.title')" :prepend-icon="mdiTrayArrowUp">
      <v-card-text>
        <template v-if="step === 'pick'">
          <p class="text-body-medium mb-3">{{ $t('import.intro') }}</p>
          <ul class="text-body-medium mb-3 formats">
            <li><strong>{{ $t('import.formats.trello') }}</strong> — {{ $t('import.how.trello') }}</li>
            <li><strong>{{ $t('import.formats.aediles') }}</strong> — {{ $t('import.how.aediles') }}</li>
            <li><strong>{{ $t('import.formats.csv') }}</strong> — {{ $t('import.how.csv') }}</li>
          </ul>
          <v-expansion-panels variant="accordion" class="mb-4">
            <v-expansion-panel :title="$t('import.csvColumns')">
              <v-expansion-panel-text>
                <ul class="text-body-medium columns">
                  <li v-for="c in CSV_COLUMNS" :key="c"><strong>{{ $t(`import.columns.${c}.name`) }}</strong>: {{ $t(`import.columns.${c}.text`) }}</li>
                </ul>
                <p class="text-body-small text-medium-emphasis mt-2">{{ $t('import.csvOther') }}</p>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <v-file-input
            v-model="file" :accept="IMPORT_ACCEPT" :label="$t('import.file')" :prepend-icon="mdiFileUploadOutline"
            :error-messages="error ?? undefined" show-size
          />
        </template>

        <template v-else-if="step === 'review' && job?.preview">
          <v-chip size="small" color="primary" variant="tonal" class="mb-3" role="status">{{ $t('import.detected', { format: $t(`import.formats.${format}`) }) }}</v-chip>
          <v-text-field v-model="name" :label="$t('board.name')" maxlength="120" />
          <p class="text-body-medium mb-2">{{ $t('import.contains') }}</p>
          <div class="d-flex flex-wrap ga-2 mb-4">
            <v-chip v-for="c in countsToShow(job.preview)" :key="c.key" size="small" variant="tonal">{{ $t(`import.counts.${c.key}`, { n: c.n }, c.n) }}</v-chip>
          </div>
          <template v-if="job.preview.members.length">
            <p class="text-title-small mb-1">{{ $t('import.members') }}</p>
            <p class="text-body-small text-medium-emphasis mb-3">{{ $t(`import.membersHint.${format}`) }}</p>
            <div v-for="m in job.preview.members" :key="m.id" class="d-flex align-center ga-3 mb-1">
              <div class="member-name text-body-medium">
                {{ m.name || m.username }}<span v-if="m.username && m.username !== m.name" class="text-medium-emphasis"> · @{{ m.username }}</span>
              </div>
              <v-select
                v-model="members[m.id]" :items="people" item-props density="compact" hide-details class="flex-grow-1"
                :aria-label="$t('import.assign', { name: m.name || m.username })"
              />
            </div>
          </template>
          <v-switch
            v-if="job.preview.archived_cards > 0" v-model="archived" color="primary" density="compact" hide-details class="mt-3"
            :label="$t('import.archived', job.preview.archived_cards)"
          />
          <v-switch v-if="job.preview.comments > 0" v-model="comments" color="primary" density="compact" hide-details :label="$t('import.comments')" />
          <p v-if="format !== 'csv'" class="text-body-small text-medium-emphasis mt-3">{{ $t(`import.attachmentsHint.${format}`) }}</p>
          <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">{{ error }}</v-alert>
        </template>

        <div v-else-if="step === 'progress'" class="d-flex flex-column align-center py-8" role="status">
          <v-progress-circular indeterminate color="primary" size="48" class="mb-4" />
          <p class="text-body-large">{{ $t('import.working') }}</p>
        </div>

        <template v-else-if="step === 'done' && job?.result">
          <div class="d-flex align-center ga-2 mb-3" role="status">
            <v-icon :icon="mdiCheckCircleOutline" color="success" />
            <span class="text-title-medium">{{ $t('import.done') }}</span>
          </div>
          <div class="d-flex flex-wrap ga-2">
            <v-chip v-for="c in countsToShow(job.result)" :key="c.key" size="small" variant="tonal">{{ $t(`import.counts.${c.key}`, { n: c.n }, c.n) }}</v-chip>
          </div>
          <v-expansion-panels v-if="job.result.warnings.length" class="mt-4" variant="accordion">
            <v-expansion-panel :title="$t('import.warnings', job.result.warnings.length)">
              <v-expansion-panel-text>
                <ul class="text-body-medium"><li v-for="(w, i) in job.result.warnings" :key="i">{{ w }}</li></ul>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
        </template>

        <v-alert v-else-if="step === 'failed'" type="error" variant="tonal" :icon="mdiAlertCircleOutline" :title="$t('import.failed')">
          {{ job?.error }}
        </v-alert>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <template v-if="step === 'pick'">
          <v-btn @click="close">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :loading="busy" :disabled="!file" @click="upload">{{ $t('import.next') }}</v-btn>
        </template>
        <template v-else-if="step === 'review'">
          <v-btn @click="close">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :loading="busy" @click="start">{{ $t('import.start') }}</v-btn>
        </template>
        <template v-else-if="step === 'done'">
          <v-btn @click="close">{{ $t('common.close') }}</v-btn>
          <v-btn color="primary" variant="flat" @click="openBoard">{{ $t('import.openBoard') }}</v-btn>
        </template>
        <v-btn v-else-if="step === 'failed'" @click="close">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.formats, .columns { padding-left: 1.2em; }
.formats li + li, .columns li + li { margin-top: 4px; }
.member-name { width: 42%; min-width: 0; overflow-wrap: anywhere; }
</style>
