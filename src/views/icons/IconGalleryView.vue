<template>
  <div class="gallery-page">
    <div class="gallery-header liquid-glass">
      <div><h2>战术雷达图标库 · 全套 20 枚</h2><p class="sub">统一 44×44 viewBox · #0A0C0F 粗黑描边 · 双态材质（未打卡 / 已点亮）</p></div>
      <div class="header-actions">
        <button class="liquid-pill" @click="$emit('close')">← 返回地图</button>
        <button class="liquid-pill" @click="previewChecked = !previewChecked">当前预览：{{ previewChecked ? '已打卡点亮态' : '未打卡潜行态' }}</button>
        <button class="liquid-pill primary" @click="exportJson">⬇ 导出 20 枚 SVG JSON</button>
      </div>
    </div>
    <div class="cat-bar">
      <button v-for="cat in ICON_CATEGORIES" :key="cat.key" class="liquid-pill" :class="{ primary: activeCat === cat.key }" @click="activeCat = cat.key">{{ cat.label }}</button>
    </div>
    <div class="cards-grid">
      <div v-for="spec in filteredIcons" :key="spec.key" class="icon-card liquid-glass" @click="copySvg(spec.key)">
        <div class="card-top"><span class="cat-badge">{{ spec.categoryLabel }}</span><span class="mono key-tag">#{{ spec.key }}</span></div>
        <div class="dual-stage"><GtaIcon :icon-key="spec.key" :checked="previewChecked" :size="58" :show-badge="previewChecked" /></div>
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
defineEmits<{ (e: 'close'): void }>()
const store = useTripStore(), activeCat = ref<IconCategory | 'all'>('all'), previewChecked = ref(true)
const filteredIcons = computed(() => activeCat.value === 'all' ? GTA_ICON_LIST : GTA_ICON_LIST.filter(i => i.category === activeCat.value))
function copySvg(key: GtaIconKey) { navigator.clipboard?.writeText(buildStandaloneSvgString(key, previewChecked.value, 44)); store.showToast(`已复制 #${key} 独立 SVG 代码`) }
function exportJson() {
  const data = GTA_ICON_LIST.map(({ key, name, category, accentColor, keywords }) => ({ key, name, category, accentColor, keywords, svgChecked: buildStandaloneSvgString(key, true, 44), svgUnchecked: buildStandaloneSvgString(key, false, 44) }))
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = 'waypoint-tactical-icons-20.json'; a.click(); URL.revokeObjectURL(url)
  store.showToast('已导出 20 枚战术图标包 JSON')
}
</script>
<style scoped>
.gallery-page{width:100%;height:100%;overflow-y:auto;padding:20px 24px 80px;display:flex;flex-direction:column;gap:16px}
.gallery-header{border-radius:24px;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}
.gallery-header h2{font-size:19px;font-weight:800}
.sub{font-size:12.5px;color:var(--text-secondary);margin-top:4px}
.header-actions,.cat-bar{display:flex;flex-wrap:wrap;gap:8px}
.cards-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}
.icon-card{border-radius:22px;padding:14px;display:flex;flex-direction:column;align-items:center;cursor:pointer;transition:transform .2s ease,border-color .2s ease}
.icon-card:hover{transform:translateY(-3px);border-color:var(--gta-gps)}
.card-top{width:100%;display:flex;justify-content:space-between;align-items:center;font-size:11px}
.cat-badge{padding:2px 7px;border-radius:999px;background:var(--badge-bg);color:var(--text-secondary)}
.key-tag{color:var(--text-muted)}
.dual-stage{margin:18px 0 12px}
.card-name{font-size:14px;font-weight:700}
.card-en{font-size:10.5px;color:var(--gta-gps);margin-top:2px}
.kw-list{margin-top:8px;font-size:11px;color:var(--text-muted);text-align:center}
</style>
