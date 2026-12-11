<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated poster-modal">
      <div class="modal-head">
        <div>
          <h3>导出 GTA 战术路线海报 (PNG)</h3>
          <p class="sub">去地理化曲线路线 + 打卡时间戳 + 20 枚 GTA 矢量图标</p>
        </div>
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
      </div>

      <div class="mode-bar">
        <button
          class="liquid-btn"
          :class="{ accent: exportMode === 'single' }"
          @click="switchMode('single')"
        >
          单日竖版卡片 (Day {{ store.activeDay.value?.dayIndex }})
        </button>
        <button
          class="liquid-btn"
          :class="{ accent: exportMode === 'all' }"
          @click="switchMode('all')"
        >
          多日汇总长图 ({{ store.state.trip.days.length }} 天)
        </button>
      </div>

      <div class="preview-wrap">
        <div v-if="rendering" class="loading-box">正在渲染高清 2x 战术海报…</div>
        <img v-else-if="dataUrl" :src="dataUrl" class="poster-img" alt="GTA Route Poster" />
      </div>

      <div class="footer-row">
        <button class="liquid-pill primary" :disabled="!dataUrl" @click="downloadPng">
          ⬇ 下载高清 PNG 海报
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { generateMissionPosterDataUrl } from '@/components/map/posterExporter'
import { useTripStore } from '@/core/store'

defineEmits<{ (e: 'close'): void }>()

const store = useTripStore()
const exportMode = ref<'single' | 'all'>('single')
const rendering = ref(false)
const dataUrl = ref('')

async function renderPoster() {
  if (!store.activeDay.value) return
  rendering.value = true
  try {
    dataUrl.value = await generateMissionPosterDataUrl({
      trip: store.state.trip,
      mode: exportMode.value,
      activeDay: store.activeDay.value,
      theme: store.state.settings.mapTheme
    })
  } finally {
    rendering.value = false
  }
}

function switchMode(m: 'single' | 'all') {
  exportMode.value = m
  renderPoster()
}

function downloadPng() {
  if (!dataUrl.value) return
  const a = document.createElement('a')
  a.href = dataUrl.value
  a.download = `waypoint-${exportMode.value === 'single' ? `day${store.activeDay.value?.dayIndex}` : 'full-trip'}.png`
  a.click()
  store.showToast('高清战术海报已导出')
}

onMounted(renderPoster)
</script>

<style scoped>
.poster-modal {
  max-width: 520px;
}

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

.mode-bar {
  display: flex;
  gap: 8px;
}

.mode-bar .liquid-btn {
  flex: 1;
}

.preview-wrap {
  flex: 1;
  min-height: 300px;
  max-height: 52vh;
  overflow-y: auto;
  border-radius: 18px;
  background: rgba(0, 0, 0, 0.25);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 12px;
}

.poster-img {
  width: 100%;
  height: auto;
  border-radius: 14px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

.loading-box {
  align-self: center;
  color: var(--text-secondary);
  font-size: 13px;
}

.footer-row {
  display: flex;
  justify-content: flex-end;
}
</style>
