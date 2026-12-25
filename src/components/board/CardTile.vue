<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  mdiCardMultipleOutline, mdiCheckboxMarkedOutline, mdiCheckCircle, mdiClockOutline, mdiCommentOutline, mdiEyeOutline, mdiLinkVariant, mdiPaperclip,
  mdiTextLong, mdiCheckboxMarked, mdiLockOutline, mdiBellRing,
} from '@mdi/js'
import type { Card } from '@/api/types'
import { useMirror } from '@/composables/useMirror'
import { formatValue, frontFields } from '@/lib/customFields'
import { dueState } from '@/lib/dates'
import { isBlocked } from '@/lib/dependencies'
import { LABEL_COLORS } from '@/lib/palette'
import { tileCover } from '@/lib/covers'
import { coverImageUrl } from '@/composables/useCardCover'
import { useClock } from '@/composables/useClock'
import { useReplicaStore } from '@/stores/replica'
import LabelChip from '@/components/common/LabelChip.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'

const props = defineProps<{ card: Card }>()
const emit = defineEmits<{ open: [] }>()
const replica = useReplicaStore()
const { d, t, locale } = useI18n()

// Una espejo se pinta con el contenido de su original (docs/personalizacion.md#tarjetas-espejo)
const mirror = useMirror(toRef(props, 'card'))
const shown = computed(() => (mirror.value.status === 'ok' ? mirror.value.original : props.card))
const mirrorBoard = computed(() => (mirror.value.status === 'ok' && mirror.value.original.board_id !== props.card.board_id ? replica.boards[mirror.value.original.board_id ?? '']?.name : null))
const placeholder = computed(() => mirror.value.status === 'loading' || mirror.value.status === 'unavailable')

const labels = computed(() => shown.value.label_ids.map((id) => replica.labels[id]).filter((l) => !!l).sort((a, b) => (a!.position < b!.position ? -1 : 1)))
const members = computed(() => shown.value.member_ids.map((id) => replica.userById(id)).filter((u) => !!u))
// El color del vencimiento cambia solo al pasar la hora
const clock = useClock()
const due = computed(() => dueState(shown.value.due_at, shown.value.completed_at, clock.value))
const dueColor = computed(() => ({ done: 'success', overdue: 'error', soon: 'warning', later: undefined, none: undefined })[due.value])
const badges = computed(() => shown.value.badges)
const blocked = computed(() => !placeholder.value && isBlocked(shown.value))
// Recordatorio personal de quien mira (en la tarjeta o en su original, si es espejo)
const reminder = computed(() => replica.reminders[props.card.id] ?? replica.reminders[shown.value.id] ?? null)
// Portada: color, o imagen si el tablero donde está la tarjeta muestra portadas
// (docs/personalizacion.md#portadas-con-imagen); las espejo, la de su original
const showCovers = computed(() => replica.boards[props.card.board_id ?? '']?.settings?.show_covers !== false)
const cover = computed(() => tileCover(shown.value, showCovers.value))
const coverColor = computed(() => (cover.value.kind === 'color' ? cover.value.color : null))
const coverImage = computed(() => (cover.value.kind === 'image' ? cover.value : null))
const coverUrl = computed(() => (coverImage.value ? coverImageUrl(shown.value.id, coverImage.value.attachmentId) : null))
const fullCover = computed(() => coverImage.value?.size === 'full')
const fullCoverStyle = computed(() => (coverUrl.value ? { backgroundImage: `url("${coverUrl.value}")` } : undefined))
const fields = computed(() => frontFields(shown.value, shown.value.board_id ? replica.fieldsOf(shown.value.board_id) : [])
  .map(({ field, value }) => {
    const color = field.type === 'list' ? field.options.find((o) => o.id === value)?.color : null
    return { field, value, color: color ? LABEL_COLORS[color].light : null, text: formatValue(field, value, locale.value, (date) => d(date, 'short')) }
  }))

/**
 * Resumen para lectores de pantalla: las insignias por sí solas («1», «1/1») no se entienden.
 * Es el nombre accesible de la tarjeta y empieza por el título, que es el único texto visible: el
 * resto (insignias, fechas, campos, etiquetas) se pinta con CSS y va con aria-hidden, para que el
 * nombre contenga el texto visible tal cual (WCAG 2.5.3, «label in name»).
 */
const summary = computed(() => {
  if (placeholder.value) return t('mirror.unavailable')
  const c = shown.value
  const parts = [c.title]
  if (c.is_template) parts.push(t('template.badge'))
  if (props.card.mirror_of_id) parts.push(mirrorBoard.value ? t('mirror.fromBoard', { board: mirrorBoard.value }) : t('mirror.badge'))
  if (c.completed_at) parts.push(t('badges.completed'))
  if (blocked.value) parts.push(t('dependencies.blocked'))
  if (labels.value.length) parts.push(t('badges.labels', { names: labels.value.map((l) => l!.name ?? t(`colors.${l!.color}`)).join(', ') }))
  if (c.due_at) parts.push(t(due.value === 'overdue' ? 'badges.overdue' : 'badges.due', { date: d(new Date(c.due_at), 'short') }))
  if (reminder.value) parts.push(t('reminders.badge', { date: d(new Date(reminder.value), 'short') }))
  if (badges.value.comments) parts.push(t('badges.commentsN', badges.value.comments))
  if (badges.value.attachments) parts.push(t('badges.attachmentsN', badges.value.attachments))
  if (badges.value.checklist_items) parts.push(t('badges.checklistN', { done: badges.value.checklist_items_checked, total: badges.value.checklist_items }))
  if (members.value.length) parts.push(t('badges.membersN', { names: members.value.map((m) => m!.name).join(', ') }))
  for (const f of fields.value) parts.push(f.field.type === 'checkbox' ? f.text : `${f.field.name}: ${f.text}`)
  return parts.join('. ')
})

</script>

<template>
  <v-card
    class="card-tile" :class="{ completed: shown.completed_at && !placeholder, template: shown.is_template, mirror: card.mirror_of_id, 'full-cover': fullCover && !placeholder }" rounded="lg" elevation="1" :ripple="false"
    role="button" tabindex="0" :aria-label="placeholder ? undefined : summary" :data-card-id="card.id" @click="emit('open')" @keydown.enter="emit('open')" @keydown.space.prevent="emit('open')"
  >
    <div v-if="placeholder" class="pa-3 d-flex align-center ga-2 text-medium-emphasis">
      <v-progress-circular v-if="mirror.status === 'loading'" indeterminate size="16" width="2" />
      <v-icon v-else :icon="mdiLinkVariant" size="18" />
      <span class="text-body-medium">{{ mirror.status === 'loading' ? $t('common.loading') : $t('mirror.unavailable') }}</span>
    </div>
    <!-- Portada completa: la imagen de fondo de toda la tarjeta y el título encima, legible sobre un velo -->
    <div v-else-if="fullCover" class="full-cover-body" :style="fullCoverStyle">
      <div class="full-cover-title pa-3 text-body-medium">
        <v-icon v-if="shown.completed_at" :icon="mdiCheckCircle" color="success" size="16" class="mr-1 done" />{{ shown.title }}
      </div>
    </div>
    <template v-else>
      <div v-if="coverColor" class="cover" :style="{ background: coverColor }"></div>
      <div v-else-if="coverImage" class="cover-image" :class="{ loading: !coverUrl }">
        <img v-if="coverUrl" :src="coverUrl" alt="" />
      </div>
      <div class="pa-3">
        <div v-if="shown.is_template" class="template-badge text-label-small mb-2" aria-hidden="true"><v-icon :icon="mdiCardMultipleOutline" size="14" /><span class="gen" :data-text="$t('template.badge')"></span></div>
        <div v-if="labels.length" class="d-flex flex-wrap ga-1 mb-2" aria-hidden="true">
          <LabelChip v-for="l in labels" :key="l!.id" :label="l!" compact generated />
        </div>
        <div class="title text-body-medium">
          <v-icon v-if="shown.completed_at" :icon="mdiCheckCircle" color="success" size="16" class="mr-1 done" />{{ shown.title }}
        </div>
        <div v-if="fields.length" class="d-flex flex-wrap ga-1 mt-2" aria-hidden="true">
          <v-chip
            v-for="f in fields" :key="f.field.id" size="x-small" variant="tonal" class="field-chip" :prepend-icon="f.field.type === 'checkbox' ? mdiCheckboxMarked : undefined"
            :style="f.color ? { background: f.color, color: '#1d1b20' } : undefined"
          >
            <span v-if="f.field.type === 'checkbox'" class="gen" :data-text="f.text"></span>
            <!-- Sobre el color de la opción, el nombre va con el mismo texto oscuro (contraste AA) -->
            <template v-else><span :class="f.color ? 'field-name' : 'text-medium-emphasis'" class="mr-1 gen" :data-text="`${f.field.name}:`"></span><span class="gen" :data-text="f.text"></span></template>
          </v-chip>
        </div>
        <div v-if="blocked || shown.description || badges.comments || badges.attachments || badges.checklist_items || shown.due_at || members.length || replica.watches[shown.id] || reminder" class="d-flex align-center flex-wrap ga-2 mt-2 text-medium-emphasis" aria-hidden="true">
          <v-chip v-if="blocked" size="x-small" variant="tonal" color="warning" :prepend-icon="mdiLockOutline" class="blocked-chip"><span class="gen" :data-text="$t('dependencies.blockedShort')"></span></v-chip>
          <v-chip v-if="shown.due_at" size="x-small" :color="dueColor" :variant="dueColor ? 'flat' : 'tonal'" :prepend-icon="mdiClockOutline">
            <span class="gen" :data-text="d(new Date(shown.due_at), 'short')"></span>
          </v-chip>
          <v-icon v-if="reminder" :icon="mdiBellRing" size="16" :title="$t('reminders.badge', { date: d(new Date(reminder), 'short') })" />
          <v-icon v-if="replica.watches[shown.id]" :icon="mdiEyeOutline" size="16" :title="$t('card.watch')" />
          <v-icon v-if="shown.description" :icon="mdiTextLong" size="16" :title="$t('badges.description')" />
          <span v-if="badges.comments" class="badge" :title="$t('badges.comments')"><v-icon :icon="mdiCommentOutline" size="16" /><span class="gen" :data-text="badges.comments"></span></span>
          <span v-if="badges.attachments" class="badge" :title="$t('badges.attachments')"><v-icon :icon="mdiPaperclip" size="16" /><span class="gen" :data-text="badges.attachments"></span></span>
          <span
            v-if="badges.checklist_items" class="badge" :class="{ 'text-success': badges.checklist_items_checked === badges.checklist_items }"
            :title="$t('badges.checklist')"
          ><v-icon :icon="mdiCheckboxMarkedOutline" size="16" /><span class="gen" :data-text="`${badges.checklist_items_checked}/${badges.checklist_items}`"></span></span>
          <v-spacer />
          <div class="d-flex members">
            <UserAvatar v-for="m in members" :key="m!.id" :user="m" :size="24" />
          </div>
        </div>
        <div v-if="card.mirror_of_id" class="mirror-note text-label-small text-medium-emphasis mt-2" aria-hidden="true">
          <v-icon :icon="mdiLinkVariant" size="14" /><span class="gen" :data-text="mirrorBoard ? $t('mirror.fromBoard', { board: mirrorBoard }) : $t('mirror.badge')"></span>
        </div>
      </div>
    </template>
  </v-card>
</template>

<style scoped>
.card-tile { cursor: pointer; overflow: hidden; transition: box-shadow .15s; }
.card-tile:hover { box-shadow: 0 2px 8px rgba(0, 0, 0, .18) !important; }
.card-tile:focus-visible { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.card-tile.completed .title { color: rgba(var(--v-theme-on-surface), .6); }
.cover { height: 32px; }
/* Imagen de portada: a todo el ancho, recortada y como mucho 160 px de alto; un hueco mientras llega */
.cover-image { background: rgba(var(--v-theme-on-surface), .08); display: flex; justify-content: center; }
.cover-image.loading { height: 96px; }
.cover-image img { display: block; width: 100%; max-height: 160px; object-fit: cover; }
.full-cover-body { min-height: 148px; display: flex; align-items: flex-end; background: #4b5563 center / cover no-repeat; }
.full-cover-title { width: 100%; color: #fff; font-weight: 600; overflow-wrap: anywhere; line-height: 1.35;
  background: linear-gradient(to top, rgba(0, 0, 0, .72), rgba(0, 0, 0, .35) 70%, transparent); padding-top: 32px !important; }
.card-tile.completed .full-cover-title { color: rgba(255, 255, 255, .78); }
.title { overflow-wrap: anywhere; line-height: 1.35; }
.done { vertical-align: -3px; }
.badge { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; }
.members > * + * { margin-left: -6px; box-shadow: 0 0 0 2px rgb(var(--v-theme-surface)); }
.card-tile.template { outline: 2px dashed rgba(var(--v-theme-primary), .55); outline-offset: -2px; }
.card-tile.mirror { border-left: 4px solid rgba(var(--v-theme-primary), .7); }
.template-badge, .mirror-note { display: inline-flex; align-items: center; gap: 4px; }
.template-badge { color: rgb(var(--v-theme-primary)); font-weight: 600; }
.field-chip { max-width: 100%; }
.field-name { opacity: .8; }
/* Texto secundario pintado con CSS: lo dice el resumen oculto, no se repite (WCAG 2.5.3) */
.gen::before { content: attr(data-text); }
</style>
