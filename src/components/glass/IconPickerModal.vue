<template>
  <DialogSurface @dismiss="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div>
          <h3>选择图标 ({{ GTA_ICON_LIST.length }})</h3>
          <p class="sub">地点图标同步到地图，海报使用已保存的图标包</p>
        </div>
      </div>
      <div class="icon-grid">
        <button
          v-for="item in GTA_ICON_LIST"
          :key="item.key"
          type="button"
          class="icon-cell"
          :aria-pressed="item.key === selectedKey"
          :class="{ active: item.key === selectedKey }"
          @click="selectedKey = item.key"
        >
          <GtaIcon :icon-key="item.key" :checked="true" :size="36" />
          <span class="icon-label">{{ item.name }}</span>
        </button>
      </div>
      <div class="footer-row">
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
        <button type="button" class="liquid-pill primary" :disabled="!selectedKey" @click="confirm">确定</button>
      </div>
    </div>
  </DialogSurface>
</template>
<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
import { ref, watch } from 'vue'
import { GTA_ICON_LIST } from '@/assets/gta-icons/icons'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import type { GtaIconKey } from '@/core/types'

const props = defineProps<{ currentKey?: GtaIconKey }>()
const emit = defineEmits<{ (e: 'select', key: GtaIconKey): void; (e: 'close'): void }>()

const selectedKey = ref<GtaIconKey | undefined>(props.currentKey)
watch(() => props.currentKey, v => { selectedKey.value = v })

function confirm() {
  if (!selectedKey.value) return
  emit('select', selectedKey.value)
}
</script>
<style scoped>
.icon-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;overflow-y:auto;padding-right:4px}
.icon-cell{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 6px;border-radius:16px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);cursor:pointer;transition:all .16s ease}
.icon-cell:hover{border-color:var(--gta-gps);background:var(--badge-bg)}
.icon-cell.active{border-color:var(--gta-gps);background:var(--accent-chip-bg);box-shadow:0 0 0 1px var(--gta-gps)}
.icon-label{font-size:11px;color:var(--text-secondary);text-align:center}
.icon-cell.active .icon-label{color:var(--text-primary);font-weight:600}
</style>
