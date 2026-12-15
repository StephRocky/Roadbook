<template>
  <svg viewBox="0 0 160 70" fill="none" aria-hidden="true" preserveAspectRatio="xMaxYMax meet">
    <g v-if="id === 'road'">
      <circle cx="114" cy="31" r="23" fill="#ef9843" />
      <path d="M0 44 27 27 52 38 79 16 117 44 141 25 160 35V70H0Z" fill="#ba7242" />
      <path d="M0 49 34 37 86 52 128 38 160 49V70H0Z" fill="#656638" />
      <path d="M0 55Q80 44 160 54V70H0Z" fill="#3a472f" />
      <path d="M78 70Q79 60 108 56T111 48Q152 52 125 58T116 70Z" fill="#f6cd83" />
      <path d="M96 70Q95 61 117 57T117 49" stroke="#66452c" stroke-width="1.6" stroke-dasharray="5 3" />
      <path d="M145 60V31M136 40V45Q136 49 145 49M152 36V40Q152 43 145 43" stroke="#263829" stroke-width="5" stroke-linecap="round" />
    </g>
    <g v-else-if="id === 'coast'">
      <circle cx="110" cy="35" r="25" fill="#ff895d" />
      <path d="M0 39Q34 30 87 40T160 34V70H0Z" fill="#419a9c" />
      <path d="M0 56Q21 40 62 52T160 47V70H0Z" fill="#246671" />
      <path d="M148 25q-4-2-9 2-2-5-8-5M77 14q-4-2-9 1-2-5-7-5" stroke="currentColor" stroke-width="2"/>
      <path d="M97 43h28m-34 5h23m-12 5h21m-15 5h7M23 59q20-8 42 0t29 5" stroke="#ffe5be" stroke-width="2" stroke-linecap="round"/>
    </g>
    <g v-else>
      <path d="M0 55H37V28H54V40H77V23H92V9H112V37H121V25H144V43H160V70H0Z" fill="#8864dc"/>
      <path d="M0 62H64V42H86V32H105V53H114V41H135V59H160V70H0Z" fill="#443978"/>
      <path d="M98 15v12m7-12v12m-13 12v16m6-16v9m30-16v6m-6 9v9" stroke="#b2ffdd" stroke-width="3" stroke-dasharray="3 3"/>
      <path d="M102 9V2M44 65l38-4h44l34 5" stroke="#b599ff" stroke-width="2"/>
    </g>
  </svg>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { theme } from '@/core/appearance'
import type { Theme } from '@/core/appearanceCatalog'
const props = defineProps<{ skin?: Theme['id'] }>()
const id = computed(() => props.skin ?? theme.value.id)
</script>
