<template>
  <span
    class="gta-blip-wrap"
    :class="{ checked, active, stamp: activePack === 'stamps' }"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      '--blip-color': checked ? spec.accentColor : spec.mutedColor,
      '--blip-glow': spec.accentColor
    }"
  >
    <svg
      :width="size"
      :height="size"
      viewBox="0 0 44 44"
      class="gta-blip-svg"
      v-html="spec.svgBody"
    />
    <span v-if="checked && showBadge" class="gta-check-pip">✓</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { pack } from '@/core/appearance'
import type { Pack } from '@/core/appearanceCatalog'
import { displayIcon } from './icons'
import type { GtaIconKey } from '@/core/types'

const props = withDefaults(defineProps<{
  iconKey: GtaIconKey
  packId?: Pack['id']
  size?: number
  checked?: boolean
  active?: boolean
  showBadge?: boolean
}>(), {
  size: 34,
  checked: false,
  active: false,
  showBadge: false
})

const activePack = computed(() => props.packId ?? pack.value.id)
const spec = computed(() => displayIcon(props.iconKey, activePack.value))
</script>

<style scoped>
.gta-blip-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--blip-color);
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), filter 0.25s ease;
  flex-shrink: 0;
}

.gta-blip-svg {
  display: block;
  overflow: visible;
  filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.52));
}

.gta-blip-wrap.checked .gta-blip-svg {
  filter: drop-shadow(0 0 9px var(--blip-glow)) drop-shadow(0 3px 6px rgba(0, 0, 0, 0.6));
}

.gta-blip-wrap.stamp .gta-blip-svg {
  background: #192c32;
  border-radius: 50%;
  filter: none;
}

.gta-blip-wrap.active {
  transform: scale(1.16);
}

.gta-check-pip {
  position: absolute;
  right: -3px;
  top: -3px;
  width: 15px;
  height: 15px;
  border-radius: 999px;
  background: #10B981;
  color: #06130E;
  font-size: 10px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #0A0C0F;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
}
</style>
