<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api, ApiError } from '@/api/http'
import { useReplicaStore } from '@/stores/replica'

const props = defineProps<{ token: string }>()
const replica = useReplicaStore()
const router = useRouter()
const { t } = useI18n()
const invitation = ref<{ target_type: string; target_name: string; inviter: string | null; role: string; email_matches: boolean } | null>(null)
const invalid = ref(false)
const error = ref('')

onMounted(async () => {
  try {
    invitation.value = (await api<{ data: NonNullable<typeof invitation.value> }>(`/invitations/token/${props.token}`)).data
  } catch {
    invalid.value = true
  }
})

async function accept(): Promise<void> {
  try {
    const { data } = await api<{ data: { type: string; id: string } }>(`/invitations/token/${props.token}/accept`, { method: 'POST' })
    await replica.sync()
    await router.replace(data.type === 'board' ? { name: 'board', params: { boardId: data.id } } : { name: 'home' })
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : t('errors.generic')
  }
}
</script>

<template>
  <v-container max-width="520" class="py-12">
    <v-card :title="$t('invitation.title')" class="pa-2">
      <v-card-text v-if="invalid">{{ $t('invitation.invalid') }}</v-card-text>
      <v-card-text v-else-if="invitation">
        <p class="text-body-large mb-4">{{ $t('invitation.body', { inviter: invitation.inviter ?? '', target: invitation.target_name, role: $t(`roles.${invitation.role}`) }) }}</p>
        <v-alert v-if="!invitation.email_matches" type="warning" variant="tonal" class="mb-4">{{ $t('invitation.otherEmail') }}</v-alert>
        <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>
        <v-btn color="primary" variant="flat" :disabled="!invitation.email_matches" @click="accept">{{ $t('invitation.accept') }}</v-btn>
      </v-card-text>
      <v-card-text v-else><v-progress-circular indeterminate /></v-card-text>
    </v-card>
  </v-container>
</template>
