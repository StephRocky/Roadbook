<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div>
          <h3>选择 GTA 战术图标 (20)</h3>
          <p class="sub">切换后将同步生效于雷达地图与 PNG 导出海报</p>
        </div>
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
      </div>

      <div class="icon-grid">
        <button
          v-for="item in GTA_ICON_LIST"
          :key="item.key"
          class="icon-cell"
          :class="{ active: item.key === currentKey }"
          @click="$emit('select', item.key)"
        >
          <GtaIcon :icon-key="item.key" :checked="true" :size="36" />
          <span class="icon-label">{{ item.name }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GTA_ICON_LIST } from '@/assets/gta-icons/icons'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import type { GtaIconKey } from '@/core/types'

defineProps<{ currentKey?: GtaIconKey }>()
defineEmits<{
  (e: 'select', key: GtaIconKey): void
  (e: 'close'): void
}>()
</script>

<style scoped>
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.modal-head h3 {
  font-size: 17px;
  font-weight: 700;
}

.sub {
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 3px;
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  overflow-y: auto;
  padding-right: 4px;
}

.icon-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 6px;
  border-radius: 16px;
  border: 1px solid var(--divider);
  background: var(--badge-bg);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.16s ease;
}

.icon-cell:hover,
.icon-cell.active {
  border-color: var(--gta-gps);
  background: rgba(168, 85, 247, 0.16);
}

.icon-label {
  font-size: 11px;
  color: var(--text-secondary);
  text-align: center;
}
</style>
