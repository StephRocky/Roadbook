<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div>
          <h3>引擎与 API 设置（纯本地存储）</h3>
          <p class="sub">无账号、无自建后端，密钥仅保存于当前浏览器 localStorage</p>
        </div>
        <button class="liquid-btn" @click="$emit('close')">完成</button>
      </div>

      <div class="form-scroll">
        <div class="section-label">1. DeepSeek AI 对话接口</div>
        <label class="field">
          <span>DeepSeek API Key</span>
          <input
            v-model="store.state.settings.deepseekApiKey"
            type="password"
            class="liquid-input"
            placeholder="sk-..."
          />
        </label>
        <div class="grid-2">
          <label class="field">
            <span>Base URL</span>
            <input
              v-model="store.state.settings.deepseekBaseUrl"
              class="liquid-input"
              placeholder="https://api.deepseek.com"
            />
          </label>
          <label class="field">
            <span>模型名称</span>
            <input
              v-model="store.state.settings.deepseekModel"
              class="liquid-input"
              placeholder="deepseek-chat"
            />
          </label>
        </div>

        <div class="section-label">2. 高德地图 JS API（可选，用于真实极简底图与 POI 坐标）</div>
        <label class="field">
          <span>高德 Web端 (JS API) Key</span>
          <input
            v-model="store.state.settings.amapKey"
            class="liquid-input"
            placeholder="填入后可切换真实极简底图并精准检索景点坐标"
          />
        </label>
        <label class="field">
          <span>高德安全密钥 (securityJsCode)</span>
          <input
            v-model="store.state.settings.amapSecurityCode"
            type="password"
            class="liquid-input"
            placeholder="与 JS API Key 配套的安全密钥"
          />
        </label>

        <div class="section-label">3. 地图视图与行程数据</div>
        <div class="action-row">
          <button class="liquid-btn" @click="store.toggleTheme()">
            底图主题：{{ store.state.settings.mapTheme === 'dark' ? 'GTA 深色战术' : '浅色清爽' }}
          </button>
          <button class="liquid-btn" @click="store.toggleMapMode()">
            底图模式：{{ store.state.settings.mapMode === 'amap' ? '高德极简底图' : '离线战术雷达' }}
          </button>
          <button class="liquid-btn danger" @click="store.resetDemoTrip()">
            重置成都示例
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useTripStore } from '@/core/store'
defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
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

.form-scroll {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 4px;
}

.section-label {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #C084FC;
  letter-spacing: 0.3px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  color: var(--text-secondary);
}

.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.action-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.danger {
  color: #FDA4AF;
  border-color: rgba(244, 63, 94, 0.35);
}
</style>
