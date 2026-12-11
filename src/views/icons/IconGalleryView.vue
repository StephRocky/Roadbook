<template>
  <div class="gallery-page">
    <div class="gallery-header liquid-glass">
      <div>
        <h2>GTA 战术雷达图标库 · 全套 20 枚</h2>
        <p class="sub">统一 44×44 viewBox · #0A0C0F 粗黑描边 · 双态材质（未打卡 / 已点亮）</p>
      </div>
      <div class="header-actions">
        <button class="liquid-pill" @click="previewChecked = !previewChecked">
          当前预览：{{ previewChecked ? '已打卡点亮态' : '未打卡潜行态' }}
        </button>
        <button class="liquid-pill primary" @click="exportJson">
          ⬇ 导出 20 枚 SVG JSON
        </button>
      </div>
    </div>

    <div class="cat-bar">
      <button
        v-for="cat in ICON_CATEGORIES"
        :key="cat.key"
        class="liquid-pill"
        :class="{ primary: activeCat === cat.key }"
        @click="activeCat = cat.key"
      >
        {{ cat.label }}
      </button>
    </div>

    <div class="cards-grid">
      <div
        v-for="spec in filteredIcons"
        :key="spec.key"
        class="icon-card liquid-glass"
        @click="copySvg(spec.key)"
      >
        <div class="card-top">
          <span class="cat-badge">{{ spec.categoryLabel }}</span>
          <span class="mono key-tag">#{{ spec.key }}</span>
        </div>

        <div class="dual-stage">
          <GtaIcon :icon-key="spec.key" :checked="previewChecked" :size="58" :show-badge="previewChecked" />
        </div>

        <div class="card-name">{{ spec.name }}</div>
        <div class="card-en mono">{{ spec.enName }}</div>
        <div class="kw-list">{{ spec.keywords.slice(0, 4).join(' · ') }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { buildStandaloneSvgString, GTA_ICON_LIST, ICON_CATEGORIES } from '@/assets/gta-icons/icons'
import { useTripStore } from '@/core/store'
import type { GtaIconKey, IconCategory } from '@/core/types'

const store = useTripStore()
const activeCat = ref<IconCategory | 'all'>('all')
const previewChecked = ref(true)

const filteredIcons = computed(() => {
  if (activeCat.value === 'all') return GTA_ICON_LIST
  return GTA_ICON_LIST.filter((i) => i.category === activeCat.value)
})

function copySvg(key: GtaIconKey) {
  const svg = buildStandaloneSvgString(key, previewChecked.value, 44)
  navigator.clipboard?.writeText(svg)
  store.showToast(`已复制 #${key} 独立 SVG 代码`)
}

function exportJson() {
  const payload = GTA_ICON_LIST.map((item) => ({
    key: item.key,
    name: item.name,
    category: item.category,
    accentColor: item.accentColor,
    keywords: item.keywords,
    svgChecked: buildStandaloneSvgString(item.key, true, 44),
    svgUnchecked: buildStandaloneSvgString(item.key, false, 44)
  }))
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'gta-travel-icons-20.json'
  a.click()
  URL.revokeObjectURL(url)
  store.showToast('已导出 20 枚 GTA 图标包 JSON')
}
</script>

<style scoped>
.gallery-page {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  padding: 20px 24px 80px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.gallery-header {
  border-radius: 24px;
  padding: 18px 22px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.gallery-header h2 {
  font-size: 19px;
  font-weight: 800;
}

.sub {
  font-size: 12.5px;
  color: var(--text-secondary);
  margin-top: 4px;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.cat-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 14px;
}

.icon-card {
  border-radius: 22px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease;
}

.icon-card:hover {
  transform: translateY(-3px);
  border-color: var(--gta-gps);
}

.card-top {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
}

.cat-badge {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--text-secondary);
}

.key-tag {
  color: var(--text-muted);
}

.dual-stage {
  margin: 18px 0 12px;
}

.card-name {
  font-size: 14px;
  font-weight: 700;
}

.card-en {
  font-size: 10.5px;
  color: var(--gta-gps);
  margin-top: 2px;
}

.kw-list {
  margin-top: 8px;
  font-size: 11px;
  color: var(--text-muted);
  text-align: center;
}
</style>
