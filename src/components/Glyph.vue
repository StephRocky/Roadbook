<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
<script lang="ts">
const paths = {
  palette: 'M12 2a10 10 0 1 0 0 20c2 0 2.8-1.6 1.7-3.2C12.2 16.6 13.5 15 16 15h2a4 4 0 0 0 4-4C22 6 17 2 12 2ZM6.5 12h.1M9 7.5h.1M14 6.5h.1M18 10h.1',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  pin: 'M12 22S4 15 4 10a8 8 0 0 1 16 0c0 5-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', down: 'm6 9 6 6 6-6', right: 'm9 6 6 6-6 6',
  cross: 'm6 6 12 12M6 18 18 6', check: 'm4 12 5 5L20 6',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm0 0v6h6M8 13h8m-8 4h6',
  poster: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm-2 14 5-5 4 4 4-5 5 6M15 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  ai: 'M10 3C9 10 8 11 2 12c6 1 7 2 8 9 1-7 2-8 8-9-6-1-7-2-8-9Zm9-1v6m-3-3h6m-3 12v4m-2-2h4',
  settings: 'm10 2 4 0 .7 2.5 2 .9 2.5-1 2.1 3.5-1.9 1.9v4.4l1.9 1.9-2.1 3.5-2.5-1-2 .9L14 22h-4l-.7-2.5-2-.9-2.5 1-2.1-3.5 1.9-1.9V9.8L2.7 8l2.1-3.5 2.5 1 2-1ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  calendar: 'M7 2v4m10-4v4M3 10h18M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z',
  edit: 'm4 16 13-13q1-1 2 0l2 2q1 1 0 2L8 20l-6 2zm11-11 4 4',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z', play:'M6 4v16l14-8z',
  focus: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v4m0 12v4M2 12h4m12 0h4M12 11v2',
  guide: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3v.2',
  layers: 'M2 7 12 2 22 7 12 12zM2 12l10 5 10-5M2 17l10 5 10-5',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7',
  route: 'M8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM22 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM16 6H7a3 3 0 0 0 0 6h10a3 3 0 0 1 0 6H8'
}
</script>
<script setup lang="ts">
withDefaults(defineProps<{ name: keyof typeof paths; size?: number }>(), { size: 18 })
</script>
