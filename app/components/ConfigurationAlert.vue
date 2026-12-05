<script setup lang="ts">
/** Public compatibility wrapper; preserve Configuration's error-focus default. */
withDefaults(defineProps<{ tone?: 'error' | 'success' | 'info' | 'warning', title?: string, focusOnMount?: boolean }>(), { tone: 'info', focusOnMount: true })
</script>

<template>
  <UiAlert :tone="tone" :title="title" :focus-on-mount="focusOnMount"><slot /></UiAlert>
</template>
