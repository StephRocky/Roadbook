<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated poster-modal">
      <div class="modal-head">
        <div>
          <h3>导出路线海报</h3>
          <p class="sub">包含真实路线轨迹缩略图与行程卡片，可直接保存分享</p>
        </div>
      </div>
      <div class="mode-bar">
        <button class="liquid-btn" :class="{ accent: exportMode === 'single' }" @click="switchMode('single')">单日竖版卡片 (Day {{ store.activeDay.value?.dayIndex }})</button>
        <button class="liquid-btn" :class="{ accent: exportMode === 'all' }" @click="switchMode('all')">多日汇总长图 ({{ store.state.trip.days.length }} 天)</button>
      </div>
      <div class="preview-wrap">
        <div v-if="rendering" class="loading-box">正在生成高清路线海报…</div>
        <img v-else-if="dataUrl" :src="dataUrl" class="poster-img" alt="Route Poster" />
      </div>
      <div class="footer-row">
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
        <button class="liquid-pill primary" :disabled="!dataUrl" @click="downloadPng">⬇ 下载高清 PNG</button>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useTripStore } from '@/core/store'
defineEmits<{ (e: 'close'): void }>()
const store = useTripStore(), exportMode = ref<'single' | 'all'>('single'), rendering = ref(false), dataUrl = ref('')
async function renderPoster() {
  if (!store.activeDay.value) return
  rendering.value = true
  try {
    const { generateMissionPosterDataUrl } = await import('@/components/map/posterExporter')
    dataUrl.value = await generateMissionPosterDataUrl({ trip: store.state.trip, mode: exportMode.value, activeDay: store.activeDay.value, theme: store.state.settings.mapTheme })
  } finally { rendering.value = false }
}
const switchMode = (m: 'single' | 'all') => { exportMode.value = m; renderPoster() }
function downloadPng() {
  if (!dataUrl.value) return
  const a = document.createElement('a'); a.href = dataUrl.value
  a.download = `waypoint-${exportMode.value === 'single' ? `day${store.activeDay.value?.dayIndex}` : 'full-trip'}.png`
  a.click(); store.showToast('高清路线海报已导出')
}
onMounted(renderPoster)
</script>
<style scoped>
.poster-modal{max-width:520px}
.mode-bar{display:flex;gap:8px}
.mode-bar .liquid-btn{flex:1}
.preview-wrap{flex:1;min-height:300px;max-height:52vh;overflow-y:auto;border-radius:18px;background:rgba(0,0,0,.25);display:flex;align-items:flex-start;justify-content:center;padding:12px}
.poster-img{width:100%;height:auto;border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
.loading-box{align-self:center;color:var(--text-secondary);font-size:13px}
</style>
