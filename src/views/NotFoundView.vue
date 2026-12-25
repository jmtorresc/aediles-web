<template>
  <v-empty-state headline="404" :title="$t('common.notFound')" :action-text="$t('common.back')" @click:action="$router.push({ name: 'home' })" />
</template>
