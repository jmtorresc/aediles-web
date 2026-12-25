<script setup lang="ts">
import { nextTick, ref } from 'vue'

/** Texto que se edita en su sitio: clic o Intro para editar, Intro guarda, Escape cancela. */
const props = withDefaults(defineProps<{ modelValue: string; maxlength?: number; disabled?: boolean; textClass?: string; label: string }>(), { maxlength: 120, disabled: false, textClass: '' })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const editing = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement | null>(null)

async function start(): Promise<void> {
  if (props.disabled) return
  draft.value = props.modelValue
  editing.value = true
  await nextTick()
  input.value?.focus()
  input.value?.select()
}

function commit(): void {
  const value = draft.value.trim()
  editing.value = false
  if (value && value !== props.modelValue) emit('update:modelValue', value)
}
</script>

<template>
  <input
    v-if="editing" ref="input" v-model="draft" class="inline-edit-input" :class="textClass" :maxlength="maxlength" :aria-label="label"
    @keydown.enter.prevent="commit" @keydown.esc.prevent="editing = false" @blur="commit"
  />
  <span
    v-else class="inline-edit-text" :class="[textClass, { editable: !disabled }]" role="button" :tabindex="disabled ? -1 : 0" :aria-description="disabled ? undefined : label"
    @click="start" @keydown.enter.prevent="start"
  >{{ modelValue }}</span>
</template>

<style scoped>
.inline-edit { display: inline-block; min-width: 0; max-width: 100%; }
.inline-edit-text.editable { cursor: text; border-radius: 6px; padding: 2px 6px; margin: -2px -6px; }
.inline-edit-text.editable:hover { background: rgba(var(--v-theme-on-surface), .06); }
.inline-edit-input {
  font: inherit; color: inherit; width: 100%; padding: 2px 6px; margin: -2px -6px; border-radius: 6px;
  border: 2px solid rgb(var(--v-theme-primary)); background: rgb(var(--v-theme-surface)); outline: none;
}
</style>
