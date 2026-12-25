<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { mdiNewBox } from '@mdi/js'
import { APP_VERSION, releasesUpTo, releaseText } from '@/lib/releases'
import { useUiStore } from '@/stores/ui'

/** «Novedades»: el historial de versiones de la web (src/lib/releases.ts). */
const ui = useUiStore()
const { locale } = useI18n()
const releases = computed(() => releasesUpTo(APP_VERSION))
const date = (value: string): string => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`))
</script>

<template>
  <v-dialog v-model="ui.releaseNotesOpen" max-width="600" scrollable :aria-label="$t('releases.title')">
    <v-card :title="$t('releases.title')" :subtitle="$t('releases.current', { version: APP_VERSION })" :prepend-icon="mdiNewBox">
      <v-card-text tabindex="0" role="region" :aria-label="$t('releases.title')">
        <section v-for="(r, i) in releases" :key="r.version" class="release" :class="{ 'mt-5': i > 0 }">
          <h3 class="text-title-medium">
            {{ releaseText(r.title, locale) }}
            <span class="text-body-medium text-medium-emphasis ml-1">{{ $t('releases.version', { version: r.version }) }} · <time :datetime="r.date">{{ date(r.date) }}</time></span>
          </h3>
          <ul class="text-body-medium mt-1">
            <li v-for="(note, j) in releaseText(r.notes, locale)" :key="j">{{ note }}</li>
          </ul>
        </section>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="ui.releaseNotesOpen = false">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.release ul { padding-left: 1.2em; }
.release li + li { margin-top: 2px; }
</style>
