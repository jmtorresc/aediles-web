<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { mdiClose } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Workspace } from '@/api/types'
import { parseInvitee } from '@/lib/invitations'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import UserAvatar from '@/components/common/UserAvatar.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import PersonMenu from '@/components/moderation/PersonMenu.vue'

const props = defineProps<{ workspaceId: string }>()
const replica = useReplicaStore()
const ui = useUiStore()
const router = useRouter()
const { t } = useI18n()
const workspace = computed(() => replica.workspaces[props.workspaceId])
const isAdmin = computed(() => workspace.value?.my_role === 'admin')
const form = ref({ name: '', description: '', website: '' })
const members = ref<{ id: string; name: string; username: string; avatar_url: string | null; email: string | null; role: string }[]>([])
const pending = ref<{ id: string; email: string | null; username: string | null; role: string }[]>([])
const who = ref('')
const invitee = computed(() => parseInvitee(who.value))
const role = ref('member')
const errors = ref<Record<string, string[]>>({})
const deleting = ref(false)
/** A quién se va a expulsar, mientras se confirma. */
const expelling = ref<{ id: string; name: string } | null>(null)
const roles = computed(() => ['admin', 'member'].map((r) => ({ value: r, title: t(`roles.${r}`) })))

async function load(): Promise<void> {
  if (!workspace.value) return
  form.value = { name: workspace.value.name, description: workspace.value.description ?? '', website: workspace.value.website ?? '' }
  members.value = (await api<{ data: typeof members.value }>(`/workspaces/${props.workspaceId}/members`)).data
  if (isAdmin.value || workspace.value.settings.members_can_invite) {
    pending.value = (await api<{ data: typeof pending.value }>('/invitations', { query: { workspace_id: props.workspaceId } })).data
  }
}
onMounted(load)

async function save(changes: Record<string, unknown>): Promise<void> {
  errors.value = {}
  try {
    const { data } = await api<{ data: Workspace }>(`/workspaces/${props.workspaceId}`, { method: 'PATCH', body: changes })
    replica.put(replica.workspaces, data, true)
    ui.notify(t('settings.saved'), { color: 'success' })
  } catch (error) {
    if (error instanceof ApiError) errors.value = error.errors
  }
}

async function changeRole(userId: string, newRole: string): Promise<void> {
  try {
    await api(`/workspaces/${props.workspaceId}/members/${userId}`, { method: 'PATCH', body: { role: newRole } })
    await load()
  } catch (error) {
    if (error instanceof ApiError) ui.error(Object.values(error.errors)[0]?.[0] ?? error.message)
  }
}

async function removeMember(userId: string): Promise<void> {
  try {
    await api(`/workspaces/${props.workspaceId}/members/${userId}`, { method: 'DELETE' })
    if (userId === replica.me?.id) await router.push({ name: 'home' })
    else await load()
  } catch (error) {
    if (error instanceof ApiError) ui.error(Object.values(error.errors)[0]?.[0] ?? error.message)
  }
}

async function invite(): Promise<void> {
  if (!invitee.value) return
  errors.value = {}
  try {
    await api(`/workspaces/${props.workspaceId}/invitations`, { method: 'POST', body: { ...invitee.value, role: role.value } })
    ui.notify(t('board.invitationSent', { who: who.value.trim() }), { color: 'success' })
    who.value = ''
    await load()
  } catch (error) {
    if (error instanceof ApiError) errors.value = error.errors
  }
}

async function revoke(id: string): Promise<void> {
  await api(`/invitations/${id}`, { method: 'DELETE' })
  pending.value = pending.value.filter((p) => p.id !== id)
}

async function destroy(): Promise<void> {
  await api(`/workspaces/${props.workspaceId}`, { method: 'DELETE', body: { confirm: workspace.value?.name } })
  await router.push({ name: 'home' })
}
</script>

<template>
  <v-container v-if="workspace" max-width="760" class="py-8">
    <h1 class="text-headline-small font-weight-bold mb-6">{{ $t('workspace.settings') }}</h1>

    <v-card class="mb-6">
      <v-card-text>
        <v-text-field v-model="form.name" :label="$t('workspace.name')" :error-messages="errors.name" :readonly="!isAdmin" maxlength="120" />
        <v-textarea v-model="form.description" :label="$t('common.description')" rows="2" auto-grow :readonly="!isAdmin" maxlength="1000" />
        <v-text-field v-model="form.website" :label="$t('workspace.website')" :error-messages="errors.website" :readonly="!isAdmin" type="url" />
        <template v-if="isAdmin">
          <v-switch
            v-for="key in ['members_can_invite', 'members_can_create_boards', 'members_can_delete_boards']" :key="key" color="primary" hide-details density="compact"
            :model-value="workspace.settings[key as string]" :label="$t(`workspace.${key.replace(/_(\w)/g, (_, c) => c.toUpperCase())}`)"
            @update:model-value="(v) => save({ settings: { [key]: !!v } })"
          />
          <v-btn color="primary" variant="flat" class="mt-4" @click="save({ name: form.name, description: form.description || null, website: form.website || null })">{{ $t('common.save') }}</v-btn>
        </template>
      </v-card-text>
    </v-card>

    <v-card class="mb-6" :title="$t('workspace.members')">
      <v-list>
        <v-list-item v-for="m in members" :key="m.id" :title="m.name" :subtitle="m.email ?? `@${m.username}`">
          <template #prepend><UserAvatar :user="m" :size="36" class="mr-3" /></template>
          <template #append>
            <v-select
              v-if="isAdmin" :model-value="m.role" :items="roles" density="compact" variant="plain" hide-details class="role-select"
              :aria-label="$t('common.role')" @update:model-value="(r) => changeRole(m.id, r)"
            />
            <span v-else class="text-body-medium text-medium-emphasis">{{ $t(`roles.${m.role}`) }}</span>
            <v-btn
              v-if="isAdmin || m.id === replica.me?.id" icon size="small" variant="text"
              :aria-label="m.id === replica.me?.id ? $t('workspace.leave') : $t('common.remove')" @click="m.id === replica.me?.id ? removeMember(m.id) : (expelling = m)"
            >
              <v-icon :icon="mdiClose" />
            </v-btn>
            <PersonMenu :person="m" />
          </template>
        </v-list-item>
      </v-list>
      <v-card-text v-if="isAdmin || workspace.settings.members_can_invite">
        <p class="text-body-medium mb-2">{{ $t('workspace.inviteHint') }}</p>
        <div class="d-flex ga-2">
          <v-text-field
            v-model="who" :label="$t('common.emailOrUsername')" :error-messages="errors.email ?? errors.username" autocapitalize="off" autocomplete="off"
            spellcheck="false" maxlength="255" @keydown.enter="invite"
          />
          <v-select v-if="isAdmin" v-model="role" :items="roles" :label="$t('common.role')" class="role-field" />
        </div>
        <v-btn color="primary" variant="flat" :disabled="!invitee" @click="invite">{{ $t('common.invite') }}</v-btn>
        <template v-if="pending.length">
          <p class="text-title-small mt-6 mb-1">{{ $t('workspace.pending') }}</p>
          <v-list density="compact">
            <v-list-item v-for="p in pending" :key="p.id" :title="p.email ?? `@${p.username}`" :subtitle="$t(`roles.${p.role}`)">
              <template #append><v-btn icon size="small" variant="text" :aria-label="$t('common.remove')" @click="revoke(p.id)"><v-icon :icon="mdiClose" /></v-btn></template>
            </v-list-item>
          </v-list>
        </template>
      </v-card-text>
    </v-card>

    <v-card v-if="isAdmin" :title="$t('workspace.delete')" :subtitle="$t('workspace.deleteHint')">
      <v-card-actions><v-btn color="error" variant="tonal" @click="deleting = true">{{ $t('workspace.delete') }}</v-btn></v-card-actions>
    </v-card>
    <ConfirmDialog
      :model-value="!!expelling" :title="$t('workspace.expel', { name: expelling?.name ?? '' })" :text="$t('workspace.expelHint')" :confirm-label="$t('common.remove')"
      @update:model-value="(open: boolean) => { if (!open) expelling = null }" @confirm="expelling && removeMember(expelling.id)"
    />
    <ConfirmDialog v-model="deleting" :title="$t('workspace.delete')" :text="$t('workspace.deleteHint')" :confirm-label="$t('common.delete')" :type-to-confirm="workspace.name" @confirm="destroy" />
  </v-container>
</template>

<style scoped>
.role-select { width: 170px; }
.role-field { max-width: 180px; }
</style>
