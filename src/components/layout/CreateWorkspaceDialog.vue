<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api, ApiError } from '@/api/http'
import type { Workspace } from '@/api/types'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const replica = useReplicaStore()
const router = useRouter()
const name = ref('')
const description = ref('')
const errors = ref<Record<string, string[]>>({})
const saving = ref(false)

watch(() => ui.createWorkspaceOpen, () => {
  name.value = ''
  description.value = ''
  errors.value = {}
})

async function create(): Promise<void> {
  saving.value = true
  try {
    const { data } = await api<{ data: Workspace }>('/workspaces', { method: 'POST', body: { name: name.value, description: description.value || null } })
    replica.put(replica.workspaces, data, true)
    if (replica.me) {
      replica.workspaceMembers[`${data.id}|${replica.me.id}`] = { workspace_id: data.id, user: replica.me, role: 'admin', joined_at: new Date().toISOString() }
    }
    ui.createWorkspaceOpen = false
    ui.createBoardIn = data.id
    void router.push({ name: 'home' })
  } catch (error) {
    if (error instanceof ApiError) errors.value = error.errors
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <v-dialog v-model="ui.createWorkspaceOpen" max-width="480" :aria-label="$t('workspace.new')">
    <v-card :title="$t('workspace.new')">
      <v-card-text>
        <v-form @submit.prevent="create">
          <v-text-field v-model="name" :label="$t('workspace.name')" :error-messages="errors.name" maxlength="120" autofocus />
          <v-textarea v-model="description" :label="$t('common.description')" rows="2" auto-grow maxlength="1000" />
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="ui.createWorkspaceOpen = false">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="saving" :disabled="!name.trim()" @click="create">{{ $t('common.create') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
