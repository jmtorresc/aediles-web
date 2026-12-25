<script setup lang="ts">
import { computed, ref } from 'vue'
import { mdiCardPlusOutline, mdiCheckboxMarkedOutline, mdiClose, mdiDeleteOutline, mdiDotsHorizontal } from '@mdi/js'
import type { Card, Checklist, ChecklistItem } from '@/api/types'
import { useActions } from '@/composables/useActions'
import { useReplicaStore } from '@/stores/replica'
import { useUiStore } from '@/stores/ui'
import InlineEdit from '@/components/common/InlineEdit.vue'
import ConvertItemDialog from './ConvertItemDialog.vue'

const props = defineProps<{ card: Card; editable: boolean }>()
const replica = useReplicaStore()
const actions = useActions()
const drafts = ref<Record<string, string>>({})
const checklists = computed(() => replica.checklistsOf(props.card.id))
const ui = useUiStore()
// Convertir en tarjeta va por REST: hace falta conexión
const converting = ref<ChecklistItem | null>(null)

function progress(c: Checklist): number {
  const items = replica.itemsOf(c.id)
  return items.length ? Math.round((items.filter((i) => i.checked).length / items.length) * 100) : 0
}

function addItem(c: Checklist): void {
  const text = (drafts.value[c.id] ?? '').trim()
  if (text) actions.createItem(c.id, text)
  drafts.value[c.id] = ''
}
</script>

<template>
  <section v-for="c in checklists" :key="c.id" class="mb-6">
    <div class="d-flex align-center mb-1">
      <v-icon :icon="mdiCheckboxMarkedOutline" class="mr-2" size="20" />
      <InlineEdit :model-value="c.title" :disabled="!editable" text-class="text-title-medium font-weight-bold" :label="$t('card.checklist')" :maxlength="255" @update:model-value="(t) => actions.updateChecklist(c, t)" />
      <v-spacer />
      <v-btn v-if="editable" icon size="small" variant="text" :aria-label="$t('card.deleteChecklist')" @click="actions.deleteChecklist(c)"><v-icon :icon="mdiDeleteOutline" /></v-btn>
    </div>
    <div class="d-flex align-center ga-2 mb-1">
      <span class="text-body-small text-medium-emphasis pct">{{ progress(c) }}%</span>
      <v-progress-linear :model-value="progress(c)" :color="progress(c) === 100 ? 'success' : 'primary'" rounded height="6" :aria-label="$t('card.checklistProgress', { title: c.title, n: progress(c) })" />
    </div>
    <div v-for="item in replica.itemsOf(c.id)" :key="item.id" class="d-flex align-center item">
      <v-checkbox-btn :model-value="item.checked" :disabled="!editable" density="compact" class="flex-grow-0" :aria-label="item.text" @update:model-value="(v) => actions.updateItem(item, { checked: !!v })" />
      <InlineEdit
        :model-value="item.text" :disabled="!editable" :text-class="item.checked ? 'text-decoration-line-through text-medium-emphasis' : ''"
        :label="$t('card.editItem')" :maxlength="1000" class="flex-grow-1" @update:model-value="(text) => actions.updateItem(item, { text })"
      />
      <v-menu v-if="editable" location="bottom end">
        <template #activator="{ props: menu }">
          <v-btn v-bind="menu" icon size="x-small" variant="text" class="remove" :aria-label="$t('card.itemActions')"><v-icon :icon="mdiDotsHorizontal" /></v-btn>
        </template>
        <v-list density="compact" role="menu">
          <v-list-item :prepend-icon="mdiCardPlusOutline" :title="$t('card.convertItem')" :disabled="!ui.online" role="menuitem" @click="converting = item" />
        </v-list>
      </v-menu>
      <v-btn v-if="editable" icon size="x-small" variant="text" class="remove" :aria-label="$t('common.remove')" @click="actions.deleteItem(item)"><v-icon :icon="mdiClose" /></v-btn>
    </div>
    <v-text-field
      v-if="editable" v-model="drafts[c.id]" :placeholder="$t('card.addItem')" density="compact" variant="plain" hide-details class="ml-9"
      maxlength="1000" @keydown.enter="addItem(c)"
    />
  </section>
  <ConvertItemDialog v-if="converting" :model-value="true" :item="converting" :card="card" @update:model-value="(open) => !open && (converting = null)" />
</template>

<style scoped>
.pct { width: 36px; }
.item .remove { opacity: 0; }
.item:hover .remove, .item:focus-within .remove { opacity: 1; }
</style>
