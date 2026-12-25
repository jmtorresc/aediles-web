<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiClose } from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Board, BoardMember } from '@/api/types'
import { parseInvitee } from '@/lib/invitations'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import UserAvatar from '@/components/common/UserAvatar.vue'
import PersonMenu from '@/components/moderation/PersonMenu.vue'

const props = defineProps<{ modelValue: boolean; board: Board }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const replica = useReplicaStore()
const ui = useUiStore()
const { t } = useI18n()
const who = ref('')
const invitee = computed(() => parseInvitee(who.value))
const sending = ref(false)
const role = ref<'member' | 'observer' | 'admin'>('member')
const errors = ref<Record<string, string[]>>({})
const isAdmin = computed(() => props.board.my_role === 'admin')
const members = computed(() => replica.membersOf(props.board.id))
const candidates = computed(() => replica.workspaceMembersOf(props.board.workspace_id)
  .filter((m) => !members.value.some((b) => b.user.id === m.user.id))
  .map((m) => ({ value: m.user.id, title: m.user.name, subtitle: `@${m.user.username}` })))
const roles = computed(() => (['admin', 'member', 'observer'] as const).map((r) => ({ value: r, title: t(`roles.${r}`) })))

function store(data: BoardMember): void {
  const { role: r, joined_at, ...user } = data
  replica.boardMembers[`${props.board.id}|${user.id}`] = { board_id: props.board.id, user, role: r, joined_at }
}

async function add(userId: string): Promise<void> {
  const { data } = await api<{ data: BoardMember }>(`/boards/${props.board.id}/members`, { method: 'POST', body: { user_id: userId, role: 'member' } })
  store(data)
}

async function changeRole(userId: string, newRole: string): Promise<void> {
  try {
    const { data } = await api<{ data: BoardMember }>(`/boards/${props.board.id}/members/${userId}`, { method: 'PATCH', body: { role: newRole } })
    store(data)
  } catch (error) {
    if (error instanceof ApiError) ui.error(error.message)
  }
}

async function removeMember(userId: string): Promise<void> {
  try {
    await api(`/boards/${props.board.id}/members/${userId}`, { method: 'DELETE' })
    delete replica.boardMembers[`${props.board.id}|${userId}`]
  } catch (error) {
    if (error instanceof ApiError) ui.error(error.message)
  }
}

async function invite(): Promise<void> {
  if (!invitee.value || sending.value) return
  errors.value = {}
  sending.value = true
  try {
    const { data } = await api<{ data: { status: 'invited' | 'added'; member?: BoardMember } }>(
      `/boards/${props.board.id}/invitations`, { method: 'POST', body: { ...invitee.value, role: role.value } },
    )
    // Quien ya es del espacio de trabajo entra sin invitación
    if (data.member) store(data.member)
    ui.notify(t(data.status === 'added' ? 'board.memberAdded' : 'board.invitationSent', { who: data.member?.name ?? who.value.trim() }), { color: 'success' })
    who.value = ''
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    errors.value = error.errors
    if (!Object.keys(error.errors).length) ui.error(error.message)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="560" scrollable :aria-label="$t('board.members')" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('board.members')">
      <v-card-text>
        <v-list density="comfortable">
          <v-list-item v-for="m in members" :key="m.user.id" :title="m.user.name" :subtitle="`@${m.user.username}`">
            <template #prepend><UserAvatar :user="m.user" :size="36" class="mr-3" /></template>
            <template #append>
              <v-select
                v-if="isAdmin" :model-value="m.role" :items="roles" density="compact" variant="plain" hide-details class="role-select"
                :aria-label="$t('common.role')" @update:model-value="(r) => changeRole(m.user.id, r)"
              />
              <span v-else class="text-body-medium text-medium-emphasis">{{ $t(`roles.${m.role}`) }}</span>
              <v-btn
                v-if="isAdmin || m.user.id === replica.me?.id" icon size="small" variant="text" :aria-label="$t('common.remove')"
                @click="removeMember(m.user.id)"
              >
                <v-icon :icon="mdiClose" />
              </v-btn>
              <PersonMenu :person="m.user" />
            </template>
          </v-list-item>
        </v-list>

        <template v-if="board.my_role === 'admin' || (board.my_role === 'member' && board.settings.members_can_invite)">
          <v-autocomplete
            v-if="candidates.length" :items="candidates" item-props :label="$t('board.addMember')" class="mt-4" hide-details
            :model-value="null" @update:model-value="(id) => id && add(id)"
          />
          <p class="text-body-medium mt-4 mb-2">{{ $t('board.inviteHint') }}</p>
          <div class="d-flex ga-2">
            <v-text-field
              v-model="who" :label="$t('common.emailOrUsername')" :error-messages="errors.email ?? errors.username" autocapitalize="off" autocomplete="off"
              spellcheck="false" maxlength="255" @keydown.enter="invite" @update:model-value="errors = {}"
            />
            <v-select v-model="role" :items="roles" :label="$t('common.role')" class="flex-grow-0 role-field" />
          </div>
          <v-btn color="primary" variant="flat" :disabled="!invitee" :loading="sending" @click="invite">{{ $t('common.invite') }}</v-btn>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.role-select { width: 160px; }
.role-field { width: 170px; }
</style>
