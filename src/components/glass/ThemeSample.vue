<template>
  <span class="sample" :data-skin="item.id" aria-hidden="true">
    <ThemeScenery :skin="item.id" />
    <svg class="route" viewBox="0 0 160 70">
      <path d="M48 53 89 44 105 20 143 17" stroke="#191923" stroke-width="7"/>
      <path d="M48 53 89 44 105 20 143 17" :stroke="item.route" stroke-width="4" />
      <circle cx="89" cy="44" r="5" fill="#15161b" stroke="white" stroke-width="2"/>
      <circle cx="143" cy="17" r="5" :fill="item.route" stroke="#191923" stroke-width="2"/>
    </svg>
    <span class="mini"><b>Day 1</b><i/><i/><i/></span>
  </span>
</template>
<script setup lang="ts">
import type { Theme } from '@/core/appearanceCatalog'
import ThemeScenery from './ThemeScenery.vue'
defineProps<{ item: Theme }>()
</script>
<style scoped>
.sample{display:block;position:relative;width:100%;aspect-ratio:2;overflow:hidden;border-radius:9px;background:linear-gradient(165deg,var(--glass-bg),color-mix(in srgb,var(--gta-gps) 35%,var(--card-bg)));color:var(--text-primary)}
svg{position:absolute;inset:auto 0 0;width:100%}
.route{fill:none;stroke-linejoin:round;stroke-linecap:round}
.mini{position:absolute;inset:8% 60% 9% 4%;border-radius:6px;background:var(--glass-bg-elevated);display:grid;align-content:space-evenly;padding:0 4%;box-shadow:0 2px 6px #0003}
b{font:700 clamp(7px,1.6vw,10px) Arial;text-align:left}
i{background:var(--glass-bg-hover);height:4px;border-radius:2px;border-left:5px solid var(--gta-gps)}
i:first-of-type{border-color:var(--gta-done)}
</style>
