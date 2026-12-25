<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import { useI18n } from 'vue-i18n'
import {
  mdiArchiveArrowDownOutline, mdiArchiveArrowUpOutline, mdiArrowRight, mdiCardMultipleOutline, mdiCheckboxBlankCircleOutline, mdiCheckboxMarkedOutline,
  mdiCheckCircle, mdiClockOutline, mdiClose, mdiContentCopy, mdiDeleteOutline, mdiDotsHorizontal, mdiEyeOffOutline, mdiEyeOutline, mdiFlagOutline, mdiImageOutline,
  mdiLinkVariant, mdiPaperclip, mdiPencilOutline, mdiPound, mdiRobotOutline, mdiBellRing,
} from '@mdi/js'
import { api, ApiError } from '@/api/http'
import type { Attachment, Automation, Card, CardDetail } from '@/api/types'
import { dueState } from '@/lib/dates'
import { LABEL_COLOR_NAMES, LABEL_COLORS } from '@/lib/palette'
import { canBeCover } from '@/lib/covers'
import { coverImageUrl } from '@/composables/useCardCover'
import { useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import LabelChip from '@/components/common/LabelChip.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import MoveCardDialog from '@/components/board/MoveCardDialog.vue'
import CardLabelsMenu from './CardLabelsMenu.vue'
import CardDatesMenu from './CardDatesMenu.vue'
import CardMembersMenu from './CardMembersMenu.vue'
import DescriptionEditor from './DescriptionEditor.vue'
import CardChecklists from './CardChecklists.vue'
import CardAttachments from './CardAttachments.vue'
import CardComments from './CardComments.vue'
import CardCustomFields from './CardCustomFields.vue'
import CardDependencies from './CardDependencies.vue'
import CardReminderMenu from './CardReminderMenu.vue'
import SnoozeMenu from './SnoozeMenu.vue'
import type { SnoozeOption } from '@/lib/snooze'
import { useUiStore } from '@/stores/ui'
import { useModerationStore } from '@/stores/moderation'
import { usePresenceStore } from '@/stores/presence'
import { cardNumberLabel } from '@/lib/cardNumbers'
import { buttonsOf, canUseButtons, loadButtons, pressButton, pressErrorMessage } from '@/composables/useAutomationButtons'

/** `mirrorId`: la espejo desde la que se ha abierto la original (para gestionar la espejo). */
const props = defineProps<{ cardId: string; mirrorId?: string }>()
const emit = defineEmits<{ close: [] }>()
const replica = useReplicaStore()
const actions = useActions()
const ui = useUiStore()
const moderation = useModerationStore()
const router = useRouter()
const { smAndDown } = useDisplay()
const { d, t } = useI18n()

const detail = ref<CardDetail | null>(null)
const missing = ref(false)
const moving = ref(false)
const destination = ref<'copy' | 'template' | 'mirror' | null>(null)
const mirror = computed(() => (props.mirrorId ? replica.cards[props.mirrorId] : null))
const mirrorBoard = computed(() => (mirror.value?.board_id ? replica.boards[mirror.value.board_id] : null))
const mirrorEditable = computed(() => !!mirrorBoard.value && !mirrorBoard.value.closed_at && (mirrorBoard.value.my_role === 'admin' || mirrorBoard.value.my_role === 'member'))
const deleting = ref(false)
const linkUrl = ref('')
const linkName = ref('')
const attachMenu = ref(false)
const checklistTitle = ref('')
const checklistMenu = ref(false)
const attachmentsRef = ref<InstanceType<typeof CardAttachments> | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const titleInput = ref<HTMLTextAreaElement | null>(null)
const labelsMenu = ref<InstanceType<typeof CardLabelsMenu> | null>(null)
const membersMenu = ref<InstanceType<typeof CardMembersMenu> | null>(null)
const datesMenu = ref<InstanceType<typeof CardDatesMenu> | null>(null)

const card = computed(() => replica.cards[props.cardId] ?? detail.value)
const board = computed(() => (card.value?.board_id ? replica.boards[card.value.board_id] : null))
const editable = computed(() => !!card.value && (card.value.inbox || ((board.value?.my_role === 'admin' || board.value?.my_role === 'member') && !board.value?.closed_at)))
// Como en la API: la borra quien la creó o quien administra el tablero (docs/permisos.md)
const canDelete = computed(() => editable.value && !!card.value && (card.value.inbox || board.value?.my_role === 'admin' || card.value.created_by === replica.me?.id))
const canComment = computed(() => !!card.value && (card.value.inbox || (!!board.value?.my_role && !board.value.closed_at && (board.value.my_role !== 'observer' || board.value.settings.observers_can_comment !== false))))
const list = computed(() => (card.value?.list_id ? replica.lists[card.value.list_id] : null))
const labels = computed(() => (card.value?.label_ids ?? []).map((id) => replica.labels[id]).filter((l) => !!l))
const members = computed(() => (card.value?.member_ids ?? []).map((id) => replica.userById(id)).filter((u) => !!u))
const watching = computed(() => !!replica.watches[props.cardId])
const attachments = computed<Attachment[]>(() => detail.value?.attachments ?? [])
// Portada con imagen (docs/personalizacion.md#portadas-con-imagen)
const coverImages = computed(() => attachments.value.filter(canBeCover))
const coverImage = computed(() => (card.value?.cover?.attachment_id ? coverImageUrl(card.value.id, card.value.cover.attachment_id) : null))
function setCover(cover: NonNullable<NonNullable<typeof card.value>['cover']> | null): void {
  if (card.value) actions.updateCard(card.value, { cover })
}
const due = computed(() => dueState(card.value?.due_at, card.value?.completed_at))
// Recordatorio personal de quien mira (docs/personalizacion.md#recordatorios-personales)
const reminder = computed(() => replica.reminders[props.cardId] ?? null)

/** Pospone el vencimiento con «Deshacer». */
function snooze(option: SnoozeOption): void {
  if (!card.value) return
  const before = actions.snoozeCard(card.value, option)
  const after = replica.cards[props.cardId]?.due_at
  ui.notify(t('snooze.done', { date: after ? d(new Date(after), 'long') : '' }), {
    action: { label: t('common.undo'), handler: () => card.value && actions.updateCard(card.value, { due_at: before }) },
  })
}

// Atajos de teclado sobre la tarjeta abierta (docs/personalizacion.md#atajos-de-teclado): se
// ejecutan cuando la tarjeta ya está cargada
watch([() => ui.cardCommand, card], async ([command]) => {
  if (!command || !card.value || command.cardId !== card.value.id) return
  ui.cardCommand = null
  await nextTick()
  switch (command.command) {
    case 'title':
      titleInput.value?.focus()
      titleInput.value?.select()
      break
    case 'complete':
      if (editable.value) actions.completeCard(card.value, !card.value.completed_at)
      break
    case 'labels': labelsMenu.value?.show(); break
    case 'members': membersMenu.value?.show(); break
    case 'dates': datesMenu.value?.show(); break
  }
}, { immediate: true })
const dueColor = computed(() => ({ done: 'success', overdue: 'error', soon: 'warning', later: undefined, none: undefined })[due.value])

// Número corto (#42) y botones de automatización (docs/automatizaciones.md#botones)
const numberLabel = computed(() => cardNumberLabel(card.value?.number))
const buttons = computed(() => (card.value?.board_id && canUseButtons(board.value) && !card.value.archived_at && !card.value.is_template
  ? buttonsOf(card.value.board_id, 'card') : []))
const pressing = ref<string | null>(null)
watch(() => card.value?.board_id, (id) => {
  if (id && canUseButtons(board.value) && ui.online) void loadButtons(id)
}, { immediate: true })

async function press(rule: Automation): Promise<void> {
  pressing.value = rule.id
  try {
    const runs = await pressButton(rule, props.cardId)
    ui.notify(runs > 0 ? t('automations.pressed', { name: rule.name }) : t('automations.pressedNothing', { name: rule.name }), { color: runs > 0 ? 'success' : undefined })
    await load()
  } catch (error) {
    ui.error(pressErrorMessage(error, t('errors.generic')))
  } finally {
    pressing.value = null
  }
}

/** Enlace completo a la tarjeta, para pegarlo en otro sitio. */
async function copy(what: 'link' | 'number'): Promise<void> {
  if (!card.value) return
  const text = what === 'number'
    ? numberLabel.value ?? ''
    : window.location.origin + router.resolve(card.value.board_id
      ? { name: 'board-card', params: { boardId: card.value.board_id, cardId: card.value.id } }
      : { name: 'card', params: { cardId: card.value.id } }).href
  try {
    await navigator.clipboard.writeText(text)
    ui.notify(what === 'number' ? t('card.numberCopied', { number: text }) : t('card.linkCopied'))
  } catch {
    ui.error(t('errors.generic'))
  }
}

// Presencia: quién más tiene abierta la tarjeta y si está editando (docs/sincronizacion.md#presencia)
const presence = usePresenceStore()
watch(() => props.cardId, (id) => presence.setCard(id), { immediate: true })
onBeforeUnmount(() => presence.setCard(null))
const editors = computed(() => presence.editorsOf(props.cardId))

async function load(): Promise<void> {
  try {
    detail.value = (await api<{ data: CardDetail }>(`/cards/${props.cardId}`)).data
    // La tarjeta de la réplica se pone al día con el detalle si es más reciente (p. ej. la
    // portada que pone el servidor con la primera imagen): sin esperar a la sincronización
    if (replica.cards[props.cardId]) {
      const fresh = Object.fromEntries(Object.entries(detail.value).filter(([key]) => !['checklists', 'attachments', 'watching'].includes(key)))
      replica.put(replica.cards, fresh as unknown as Card)
    }
    for (const c of detail.value.checklists) {
      replica.put(replica.checklists, c)
      for (const i of c.items ?? []) replica.put(replica.checklistItems, i)
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) missing.value = true
  }
}
watch(() => props.cardId, () => void load(), { immediate: true })
// Los adjuntos cambian el contador de la tarjeta: se recargan al cambiar
watch(() => card.value?.badges.attachments, () => void load())

function addLink(): void {
  if (!linkUrl.value) return
  void api(`/cards/${props.cardId}/attachments`, { method: 'POST', body: { url: linkUrl.value, name: linkName.value || null } }).then(load)
    .catch((error: unknown) => useUiStore().error(error instanceof ApiError ? error.message : t('errors.generic')))
  linkUrl.value = ''
  linkName.value = ''
  attachMenu.value = false
}

function onFiles(event: Event): void {
  const files = Array.from((event.target as HTMLInputElement).files ?? [])
  attachMenu.value = false
  void attachmentsRef.value?.upload(files)
}

function addChecklist(): void {
  actions.createChecklist(props.cardId, checklistTitle.value.trim() || t('card.checklist'))
  checklistTitle.value = ''
  checklistMenu.value = false
}

function archive(archived: boolean): void {
  if (card.value) actions.archiveCard(card.value, archived)
}

function destroy(): void {
  if (card.value) actions.deleteCard(card.value)
  emit('close')
}

/** Tarjeta creada al copiar, a partir de una plantilla o como espejo: aviso con «Abrir». */
function created(id: string, boardId: string | null): void {
  const text = destination.value === 'mirror' ? t('mirror.created') : t('card.created')
  ui.notify(text, {
    color: 'success',
    action: {
      label: t('common.open'),
      handler: () => void router.push(boardId ? { name: 'board-card', params: { boardId, cardId: id } } : { name: 'inbox', query: { card: id } }),
    },
  })
}

function removeMirror(): void {
  if (mirror.value) actions.deleteCard(mirror.value)
  emit('close')
}
</script>

<template>
  <v-dialog :model-value="true" :fullscreen="smAndDown" max-width="980" scrollable :aria-label="card?.title ?? $t('card.title')" @update:model-value="!$event && emit('close')">
    <v-card v-if="card && card.mirror_of_id" :title="$t('mirror.unavailable')" :text="$t('mirror.unavailableHint')" :prepend-icon="mdiLinkVariant">
      <v-card-actions>
        <v-btn v-if="editable" color="error" @click="deleting = true">{{ $t('mirror.remove') }}</v-btn>
        <v-spacer />
        <v-btn @click="emit('close')">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
    <v-card v-else-if="card" class="card-dialog">
      <div v-if="card.cover?.color" class="cover" :style="{ background: LABEL_COLORS[card.cover.color].light }"></div>
      <div v-else-if="card.cover?.attachment_id" class="cover-image" :class="{ loading: !coverImage }">
        <img v-if="coverImage" :src="coverImage" alt="" />
      </div>
      <v-alert v-if="mirror" type="info" variant="tonal" density="compact" rounded="0" :icon="mdiLinkVariant">
        {{ $t('mirror.openedFrom', { board: mirrorBoard?.name ?? '' }) }}
        <template v-if="mirrorEditable" #append><v-btn size="small" variant="text" @click="removeMirror">{{ $t('mirror.remove') }}</v-btn></template>
      </v-alert>
      <v-alert v-if="card.is_template" type="info" variant="tonal" density="compact" rounded="0" :icon="mdiCardMultipleOutline">
        {{ $t('template.cardHint') }}
        <template #append><v-btn size="small" variant="flat" color="primary" class="text-none" @click="destination = 'template'">{{ $t('template.create') }}</v-btn></template>
      </v-alert>
      <v-alert v-if="card.archived_at" type="warning" variant="tonal" density="compact" rounded="0" :icon="mdiArchiveArrowDownOutline">
        {{ $t('card.archived') }}
        <template #append><v-btn v-if="editable" size="small" variant="text" @click="archive(false)">{{ $t('card.restore') }}</v-btn></template>
      </v-alert>

      <v-alert v-for="e in editors" :key="e.user_id" type="info" variant="tonal" density="compact" rounded="0" :icon="mdiPencilOutline" role="status">
        {{ e.editing === 'title' ? $t('presence.editingTitle', { name: e.name }) : $t('presence.editingDescription', { name: e.name }) }}
      </v-alert>

      <div class="d-flex align-start pa-4 pb-0 ga-2">
        <v-btn
          icon variant="text" :disabled="!editable" :aria-label="card.completed_at ? $t('card.uncomplete') : $t('card.complete')"
          :title="card.completed_at ? $t('card.uncomplete') : $t('card.complete')" @click="actions.completeCard(card, !card.completed_at)"
        >
          <v-icon :icon="card.completed_at ? mdiCheckCircle : mdiCheckboxBlankCircleOutline" :color="card.completed_at ? 'success' : undefined" />
        </v-btn>
        <div class="flex-grow-1 pt-1 min-w-0">
          <div class="text-headline-small font-weight-bold">
            <textarea
              ref="titleInput" :value="card.title" class="title-input" rows="1" maxlength="512" :readonly="!editable" :aria-label="$t('card.title')"
              @change="(e) => { const v = (e.target as HTMLTextAreaElement).value.trim(); if (v && v !== card!.title) actions.updateCard(card!, { title: v }) }"
              @keydown.enter.prevent="(e) => (e.target as HTMLTextAreaElement).blur()"
              @focus="editable && presence.setEditing('title')" @blur="presence.editing === 'title' && presence.setEditing(null)"
            ></textarea>
          </div>
          <div class="text-body-medium text-medium-emphasis">
            <span v-if="numberLabel" class="card-number" :title="$t('card.number')">{{ numberLabel }} · </span>{{ card.inbox ? $t('card.inInbox') : $t('card.in', { list: list?.name ?? '' }) }}
          </div>
        </div>
        <v-menu location="bottom end">
          <template #activator="{ props: menu }">
            <v-btn v-bind="menu" icon variant="text" :aria-label="$t('card.actions')"><v-icon :icon="mdiDotsHorizontal" /></v-btn>
          </template>
          <v-list role="menu" density="compact" min-width="220">
            <v-list-item role="menuitem" :prepend-icon="watching ? mdiEyeOffOutline : mdiEyeOutline" :title="watching ? $t('card.unwatch') : $t('card.watch')" @click="actions.watchCard(card, !watching)" />
            <v-list-item role="menuitem" :prepend-icon="mdiLinkVariant" :title="$t('card.copyLink')" @click="copy('link')" />
            <v-list-item v-if="numberLabel" role="menuitem" :prepend-icon="mdiPound" :title="$t('card.copyNumber', { number: numberLabel })" @click="copy('number')" />
            <v-list-item v-if="editable" role="menuitem" :prepend-icon="mdiArrowRight" :title="$t('card.move')" @click="moving = true" />
            <v-list-item role="menuitem" :prepend-icon="mdiContentCopy" :title="$t('card.copy')" @click="destination = 'copy'" />
            <v-list-item
              v-if="card.board_id && !card.is_template && !card.archived_at" role="menuitem" :prepend-icon="mdiLinkVariant" :title="$t('mirror.createMenu')"
              @click="destination = 'mirror'"
            />
            <v-list-item
              v-if="editable && card.board_id" role="menuitem" :prepend-icon="mdiCardMultipleOutline"
              :title="card.is_template ? $t('template.unmake') : $t('template.make')" @click="actions.updateCard(card, { is_template: !card.is_template })"
            />
            <v-list-item v-if="editable && !card.archived_at" role="menuitem" :prepend-icon="mdiArchiveArrowDownOutline" :title="$t('card.archive')" @click="archive(true)" />
            <v-list-item v-if="editable && card.archived_at" role="menuitem" :prepend-icon="mdiArchiveArrowUpOutline" :title="$t('card.restore')" @click="archive(false)" />
            <!-- Las de la bandeja de entrada solo las ve su dueño: no hay a quién denunciar -->
            <v-list-item
              v-if="moderation.available && card.board_id" role="menuitem" :prepend-icon="mdiFlagOutline" :title="$t('moderation.report')"
              @click="moderation.reporting = { type: 'card', id: card.id }"
            />
            <v-list-item v-if="canDelete" role="menuitem" :prepend-icon="mdiDeleteOutline" :title="$t('card.delete')" base-color="error" @click="deleting = true" />
          </v-list>
        </v-menu>
        <v-btn icon variant="text" :aria-label="$t('common.close')" @click="emit('close')"><v-icon :icon="mdiClose" /></v-btn>
      </div>

      <v-card-text class="pt-2">
        <v-row>
          <v-col cols="12" md="7">
            <div class="d-flex flex-wrap ga-2 mb-4">
              <CardLabelsMenu ref="labelsMenu" :card="card" :editable="editable" />
              <CardDatesMenu ref="datesMenu" :card="card" :editable="editable" />
              <v-menu v-model="checklistMenu" :close-on-content-click="false">
                <template #activator="{ props: menu }">
                  <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="mdiCheckboxMarkedOutline" :disabled="!editable" class="text-none">{{ $t('card.checklist') }}</v-btn>
                </template>
                <v-card width="280" :title="$t('card.newChecklist')">
                  <v-card-text>
                    <v-text-field v-model="checklistTitle" :placeholder="$t('card.checklist')" density="compact" autofocus maxlength="255" @keydown.enter="addChecklist" />
                    <v-btn color="primary" variant="flat" size="small" @click="addChecklist">{{ $t('common.add') }}</v-btn>
                  </v-card-text>
                </v-card>
              </v-menu>
              <CardMembersMenu ref="membersMenu" :card="card" :editable="editable" />
              <CardReminderMenu :card-id="card.id" />
              <v-menu v-model="attachMenu" :close-on-content-click="false">
                <template #activator="{ props: menu }">
                  <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="mdiPaperclip" :disabled="!editable" class="text-none">{{ $t('card.attach') }}</v-btn>
                </template>
                <v-card width="320" :title="$t('card.attach')">
                  <v-card-text>
                    <v-btn block variant="tonal" class="mb-4 text-none" @click="fileInput?.click()">{{ $t('card.uploadFile') }}</v-btn>
                    <v-text-field v-model="linkUrl" type="url" :label="$t('card.linkUrl')" density="compact" />
                    <v-text-field v-model="linkName" :label="$t('card.linkName')" density="compact" maxlength="255" />
                    <v-btn color="primary" variant="flat" size="small" :disabled="!/^https?:\/\//.test(linkUrl)" @click="addLink">{{ $t('card.addLink') }}</v-btn>
                  </v-card-text>
                </v-card>
              </v-menu>
              <input ref="fileInput" type="file" multiple hidden @change="onFiles" />
              <v-menu>
                <template #activator="{ props: menu }">
                  <v-btn v-bind="menu" variant="tonal" size="small" :prepend-icon="mdiImageOutline" :disabled="!editable" class="text-none">{{ $t('card.cover') }}</v-btn>
                </template>
                <v-card width="264" class="pa-3">
                  <div class="text-label-medium mb-2">{{ $t('card.coverColors') }}</div>
                  <div class="cover-grid" role="radiogroup" :aria-label="$t('card.coverColors')">
                    <button
                      v-for="c in LABEL_COLOR_NAMES" :key="c" type="button" class="cover-swatch" role="radio" :aria-checked="card.cover?.color === c"
                      :aria-label="$t(`colors.${c}`)" :style="{ background: LABEL_COLORS[c].light }" :class="{ selected: card.cover?.color === c }"
                      @click="setCover({ color: c, size: 'normal' })"
                    ></button>
                  </div>
                  <template v-if="coverImages.length">
                    <div class="text-label-medium mt-3 mb-2">{{ $t('card.coverImages') }}</div>
                    <div class="cover-images" role="radiogroup" :aria-label="$t('card.coverImages')">
                      <button
                        v-for="a in coverImages" :key="a.id" type="button" class="cover-thumb" role="radio" :aria-checked="card.cover?.attachment_id === a.id"
                        :aria-label="a.name" :class="{ selected: card.cover?.attachment_id === a.id }"
                        @click="setCover({ attachment_id: a.id, size: card.cover?.attachment_id ? card.cover.size ?? 'normal' : 'normal' })"
                      >
                        <img :src="a.thumbnail_url ?? ''" alt="" />
                      </button>
                    </div>
                  </template>
                  <template v-if="card.cover?.attachment_id">
                    <div class="text-label-medium mt-3 mb-2">{{ $t('card.coverSize') }}</div>
                    <v-btn-toggle
                      :model-value="card.cover.size ?? 'normal'" mandatory density="compact" variant="outlined" divided class="w-100"
                      @update:model-value="(size: 'normal' | 'full') => setCover({ attachment_id: card!.cover!.attachment_id, size })"
                    >
                      <v-btn value="normal" class="flex-grow-1 text-none">{{ $t('card.coverNormal') }}</v-btn>
                      <v-btn value="full" class="flex-grow-1 text-none">{{ $t('card.coverFull') }}</v-btn>
                    </v-btn-toggle>
                  </template>
                  <div v-else-if="!coverImages.length" class="text-body-small text-medium-emphasis mt-3">{{ $t('card.coverImagesHint') }}</div>
                  <v-btn v-if="card.cover" block size="small" variant="text" class="mt-2" @click="setCover(null)">{{ $t('card.removeCover') }}</v-btn>
                </v-card>
              </v-menu>
            </div>

            <div v-if="buttons.length" class="d-flex flex-wrap align-center ga-2 mb-4" role="group" :aria-label="$t('automations.buttons')">
              <v-btn
                v-for="rule in buttons" :key="rule.id" size="small" variant="outlined" color="primary" class="text-none" :prepend-icon="mdiRobotOutline"
                :loading="pressing === rule.id" :disabled="!ui.online || (pressing !== null && pressing !== rule.id)" @click="press(rule)"
              >
                {{ rule.name }}
              </v-btn>
            </div>

            <div class="d-flex flex-wrap ga-6 mb-5">
              <div v-if="labels.length">
                <div class="text-body-small text-medium-emphasis mb-1">{{ $t('card.labels') }}</div>
                <div class="d-flex flex-wrap ga-1"><LabelChip v-for="l in labels" :key="l!.id" :label="l!" class="label-big" /></div>
              </div>
              <div v-if="members.length">
                <div class="text-body-small text-medium-emphasis mb-1">{{ $t('card.members') }}</div>
                <div class="d-flex ga-1"><UserAvatar v-for="m in members" :key="m!.id" :user="m" :size="32" /></div>
              </div>
              <div v-if="card.due_at">
                <div class="text-body-small text-medium-emphasis mb-1">{{ $t('card.due') }}</div>
                <div class="d-flex align-center ga-1">
                  <v-chip :color="dueColor" :variant="dueColor ? 'flat' : 'tonal'" :prepend-icon="mdiClockOutline" size="small">
                    {{ d(new Date(card.due_at), 'long') }}<template v-if="card.completed_at"> · {{ $t('card.completed') }}</template>
                  </v-chip>
                  <SnoozeMenu v-if="editable && !card.completed_at" :due-at="card.due_at" size="x-small" @snooze="snooze" />
                </div>
              </div>
              <div v-if="reminder">
                <div class="text-body-small text-medium-emphasis mb-1">{{ $t('reminders.mine') }}</div>
                <v-chip size="small" variant="tonal" color="primary" :prepend-icon="mdiBellRing" closable :close-label="$t('reminders.remove')" @click:close="actions.setReminder(card.id, null)">
                  {{ d(new Date(reminder), 'long') }}
                </v-chip>
              </div>
            </div>

            <CardCustomFields :card="card" :editable="editable" />
            <CardDependencies v-if="card.board_id" :card="card" :editable="editable" />
            <DescriptionEditor :card="card" :editable="editable" :attachments="attachments" class="mb-6" @uploaded="load" />
            <CardAttachments ref="attachmentsRef" :card="card" :attachments="attachments" :editable="editable" :admin="!!card.inbox || board?.my_role === 'admin'" @changed="load" />
            <CardChecklists :card="card" :editable="editable" />
          </v-col>
          <v-col cols="12" md="5">
            <CardComments :card="card" :can-comment="canComment" :can-pin="editable" :attachments="attachments" @uploaded="load" />
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>
    <v-card v-else-if="missing" :title="$t('common.notFound')" :text="$t('card.notFound')">
      <v-card-actions><v-spacer /><v-btn @click="emit('close')">{{ $t('common.close') }}</v-btn></v-card-actions>
    </v-card>
    <v-card v-else class="pa-12 d-flex justify-center"><v-progress-circular indeterminate color="primary" /></v-card>

    <MoveCardDialog v-if="card" v-model="moving" :card="card" />
    <MoveCardDialog
      v-if="card" :model-value="destination !== null" :card="card" :mode="destination ?? 'copy'"
      @update:model-value="!$event && (destination = null)" @created="created"
    />
    <ConfirmDialog v-model="deleting" :title="$t('card.deleteConfirm')" :text="card?.title" :confirm-label="$t('common.delete')" @confirm="destroy" />
  </v-dialog>
</template>

<style scoped>
.cover { height: 72px; }
.title-input {
  width: 100%; resize: none; border: 0; outline: none; background: transparent; color: inherit; font: inherit; field-sizing: content;
  border-radius: 6px; padding: 0 4px; margin-left: -4px;
}
.title-input:focus { outline: 2px solid rgb(var(--v-theme-primary)); }
.min-w-0 { min-width: 0; }
.card-number { font-variant-numeric: tabular-nums; }
.label-big { min-height: 28px; }
.cover-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; }
.cover-swatch { height: 28px; border-radius: 6px; border: 0; cursor: pointer; }
.cover-swatch.selected, .cover-thumb.selected { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.cover-images { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.cover-thumb { height: 48px; padding: 0; border: 0; border-radius: 6px; overflow: hidden; cursor: pointer; background: rgba(var(--v-theme-on-surface), .06); }
.cover-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cover-swatch:focus-visible, .cover-thumb:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.cover-image { background: rgba(var(--v-theme-on-surface), .08); display: flex; justify-content: center; }
.cover-image.loading { height: 120px; }
.cover-image img { display: block; max-width: 100%; max-height: 200px; object-fit: contain; }
</style>
