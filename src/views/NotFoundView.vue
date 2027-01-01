<script setup lang="ts">
// Página 404: un tablero al que se le ha caído una tarjeta, con el emblema al lado. El dibujo
// es decorativo (aria-hidden); lo que se lee es el título, la excusa y las dos acciones.
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import AppLogo from '@/components/common/AppLogo.vue'

/** Cuántas excusas hay en `notFound.excuses` (es.json y en.json). */
const EXCUSES = 6

const router = useRouter()
const excuse = ref(Math.floor(Math.random() * EXCUSES))

function nextExcuse() {
  excuse.value = (excuse.value + 1) % EXCUSES
}

function goBack() {
  // Sin historial propio (se llegó con un enlace roto), «atrás» saldría de Aediles
  if (window.history.state?.back) router.back()
  else router.push({ name: 'home' })
}
</script>

<template>
  <main class="not-found">
    <div class="scene" aria-hidden="true">
      <div class="board">
        <div class="column">
          <span class="column-title">{{ $t('notFound.todo') }}</span>
          <span class="ghost"></span><span class="ghost short"></span><span class="ghost"></span>
        </div>
        <div class="column">
          <span class="column-title">{{ $t('notFound.doing') }}</span>
          <span class="ghost short"></span>
          <span class="slot">?</span>
        </div>
        <div class="column">
          <span class="column-title">{{ $t('notFound.done') }}</span>
          <span class="ghost"></span><span class="ghost short"></span>
        </div>
      </div>
      <div class="fallen">
        <span class="fallen-number">404</span>
        <span class="ghost"></span><span class="ghost short"></span>
      </div>
      <AppLogo :size="96" class="aedile" />
    </div>

    <p class="numeral">CDIV</p>
    <p class="numeral-note">{{ $t('notFound.numeral') }}</p>
    <h1 class="title">{{ $t('notFound.title') }}</h1>
    <p class="excuse" aria-live="polite">{{ $t(`notFound.excuses.${excuse}`) }}</p>

    <div class="actions">
      <v-btn color="primary" variant="flat" :to="{ name: 'home' }">{{ $t('notFound.home') }}</v-btn>
      <v-btn variant="text" @click="goBack">{{ $t('common.back') }}</v-btn>
      <v-btn variant="text" @click="nextExcuse">{{ $t('notFound.another') }}</v-btn>
    </div>
  </main>
</template>

<style scoped>
.not-found {
  --bronze: #c98029;
  --olive: #2f3b14;
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 560px;
  margin: 0 auto;
  padding: 32px 16px 48px;
  text-align: center;
}

/* ---- El dibujo ---- */
.scene {
  position: relative;
  width: min(100%, 420px);
  height: 264px;
  margin-bottom: 8px;
}
.board {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 10px;
  border-radius: 14px;
  background: linear-gradient(160deg, var(--bronze), #b76d1a);
  box-shadow: 0 6px 18px rgb(0 0 0 / 18%);
  transform: rotate(-2deg);
}
.column {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 120px;
  padding: 8px;
  border-radius: 9px;
  background: rgb(var(--v-theme-surface));
}
.column-title {
  overflow: hidden;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-align: start;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  color: rgb(var(--v-theme-on-surface-variant));
}
.ghost {
  display: block;
  height: 16px;
  border-radius: 5px;
  background: rgb(var(--v-theme-surface-variant));
}
.ghost.short {
  width: 62%;
}
/* El hueco que ha dejado la tarjeta */
.slot {
  display: grid;
  place-items: center;
  height: 44px;
  border: 2px dashed var(--bronze);
  border-radius: 7px;
  font-weight: 700;
  color: var(--bronze);
  animation: blink 2.4s ease-in-out infinite;
}
/* La tarjeta caída: cuelga de una esquina y se balancea */
.fallen {
  position: absolute;
  top: 150px;
  left: 50%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 124px;
  margin-left: -78px;
  padding: 10px;
  border-radius: 9px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 8px 20px rgb(0 0 0 / 22%);
  transform-origin: 12% 0;
  animation: swing 3.2s ease-in-out infinite;
}
.fallen-number {
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1;
  text-align: start;
  color: rgb(var(--v-theme-primary));
}
.aedile {
  position: absolute;
  right: 0;
  bottom: 0;
  filter: drop-shadow(0 4px 8px rgb(0 0 0 / 22%));
  animation: peek 4s ease-in-out infinite;
}

/* ---- El texto ---- */
.numeral {
  margin: 0;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(3rem, 14vw, 4.75rem);
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.08em;
  color: var(--bronze);
}
.numeral-note {
  margin: 4px 0 20px;
  font-size: 0.85rem;
  color: rgb(var(--v-theme-on-surface-variant));
}
.title {
  margin: 0 0 8px;
  font-size: 1.4rem;
  font-weight: 700;
  line-height: 1.25;
}
.excuse {
  min-height: 3em;
  margin: 0 0 20px;
  font-style: italic;
  color: rgb(var(--v-theme-on-surface-variant));
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}

@keyframes swing {
  0%,
  100% {
    transform: rotate(9deg);
  }
  50% {
    transform: rotate(19deg);
  }
}
@keyframes blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}
@keyframes peek {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }
  50% {
    transform: translateY(-6px) rotate(-6deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .slot,
  .fallen,
  .aedile {
    animation: none;
  }
  .fallen {
    transform: rotate(14deg);
  }
}
</style>
