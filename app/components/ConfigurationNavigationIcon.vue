<script setup lang="ts">
/** Configuration navigation glyphs; decorative, inherit the active semantic pen. */
const props = defineProps<{ name: string }>()
const shapes: Record<string, readonly string[]> = {
  all: ['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  general: ['M4 7h16 M4 17h16 M8 4v6 M16 14v6'],
  localisation: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20', 'M2 12h20 M12 2c5 5 5 15 0 20 M12 2c-5 5-5 15 0 20'],
  appearance: ['M3 4h18v12H3z M8 20h8 M12 16v4'],
  organisation: ['M4 21V3h12v18 M16 11h4v10 M2 21h20 M8 7h4 M8 11h4 M8 15h4'],
  contact: ['M3 5h18v14H3z M3 6l9 7 9-7'],
  social: ['M20 11a8 8 0 0 1-8 8H7l-4 3 1-7a8 8 0 1 1 16-4z'],
  legal: ['M12 3v18 M5 21h14 M4 7h16 M6 7l-4 7h8z M18 7l-4 7h8z'],
  seo: ['M4 20V4h16v16H4z M7 9h10 M7 13h10 M7 17h5'],
  clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 6v6l4 2'],
  logging: ['M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h8'],
  'message-queue': ['M3 5h18v4H3z M3 11h18v4H3z M3 17h18v4H3z'],
  other: ['M4 6h16 M4 12h16 M4 18h16'],
  search: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6'],
  pending: ['M8 4H5v17h14V4h-3 M8 2h8v4H8z M8 13l3 3 5-6'],
  history: ['M3 12a9 9 0 1 1 3 7 M3 5v7h7 M12 7v5l4 2'],
  refresh: ['M20 4v6h-6 M20 10a8 8 0 1 0 1 5'],
  edit: ['M4 16l-1 5 5-1L20 8l-4-4z M14 6l4 4'],
}
const paths = computed(() => shapes[props.name] ?? shapes.other)
</script>
<template>
  <svg aria-hidden="true" focusable="false" class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path v-for="path in paths" :key="path" :d="path" />
  </svg>
</template>
