<script setup lang="ts">
import { computed, ref, watch } from 'vue'

/** Confirmación solo para lo irreversible (docs/diseno.md: deshacer mejor que confirmar). */
const props = defineProps<{ modelValue: boolean; title: string; text?: string; confirmLabel: string; typeToConfirm?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: [] }>()
const typed = ref('')
watch(() => props.modelValue, () => (typed.value = ''))
const allowed = computed(() => !props.typeToConfirm || typed.value === props.typeToConfirm)
</script>

<template>
  <v-dialog :model-value="modelValue" max-width="440" :aria-label="title" @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="title">
      <v-card-text>
        <p v-if="text" class="mb-4">{{ text }}</p>
        <v-text-field v-if="typeToConfirm" v-model="typed" :label="$t('common.confirmName', { name: typeToConfirm })" autofocus hide-details />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="error" variant="flat" :disabled="!allowed" @click="emit('confirm'); emit('update:modelValue', false)">{{ confirmLabel }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
