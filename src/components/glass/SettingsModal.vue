<template>
  <div class="modal-backdrop" @click.self="handleClose">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div><h3>引擎与 API 设置（纯前端本地配置）</h3><p class="sub">无账号、不上传任何后端，密钥仅保存在当前浏览器</p></div>
        <button class="liquid-btn" @click="handleClose">完成</button>
      </div>
      <div class="form-scroll">
        <div class="section-label">1. DeepSeek AI 对话接口</div>
        <label class="field"><span>DeepSeek API Key</span><input v-model="store.state.settings.deepseekApiKey" type="password" autocomplete="off" class="liquid-input" placeholder="sk-..." /></label>
        <div class="grid-2">
          <label class="field"><span>Base URL</span><input v-model="store.state.settings.deepseekBaseUrl" class="liquid-input" placeholder="https://api.deepseek.com" /></label>
          <label class="field"><span>模型名称</span><input v-model="store.state.settings.deepseekModel" class="liquid-input" placeholder="deepseek-chat" /></label>
        </div>
        <div class="section-label">2. 高德地图 JS API 2.0（@amap/amap-jsapi-loader）</div>
        <label class="field"><span>高德 Web端 (JS API) Key</span><input v-model="store.state.settings.amapKey" autocomplete="off" class="liquid-input" placeholder="填入并点击「完成」后将自动切换为高德城市详图" /></label>
        <label class="field"><span>高德安全密钥 (securityJsCode)</span><input v-model="store.state.settings.amapSecurityCode" type="password" autocomplete="off" class="liquid-input" placeholder="与 JS API Key 配套的安全密钥" /></label>
        <p class="security-tip">安全建议：在高德控制台为该 Key 绑定域名白名单与每日配额；若在公共设备使用，建议下方切换为「仅本次会话」。</p>
        <div class="section-label">3. 地图视图与密钥安全存储</div>
        <div class="action-row">
          <button class="liquid-btn" @click="store.toggleTheme()">底图主题：{{ store.state.settings.mapTheme === 'dark' ? 'GTA 深色战术' : '浅色清爽' }}</button>
          <button class="liquid-btn" @click="store.toggleMapMode()">底图模式：{{ store.state.settings.mapMode === 'amap' ? '高德城市详图' : '离线 GTA 城市图' }}</button>
          <button class="liquid-btn" @click="store.toggleKeyStorageMode()">密钥存储：{{ store.state.settings.keyStorageMode === 'session' ? '仅本次会话 (关闭即清)' : '本地持久 (localStorage)' }}</button>
          <button class="liquid-btn danger" @click="store.clearSensitiveKeys()">清空已存密钥</button>
          <button class="liquid-btn danger" @click="store.resetDemoTrip()">重置洛圣都示例</button>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { useTripStore } from '@/core/store'
const emit = defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
const hadAmapKey = !!store.state.settings.amapKey.trim()

function handleClose() {
  if (!hadAmapKey && store.state.settings.amapKey.trim() && store.state.settings.mapMode === 'tactical') {
    store.state.settings.mapMode = 'amap'
    store.showToast('已检测到高德 Key，自动切换为高德城市详图')
  }
  emit('close')
}
</script>
<style scoped>
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.form-scroll{overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-right:4px}
.section-label{margin-top:6px;font-size:12px;font-weight:700;color:#C084FC;letter-spacing:.3px}
.field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--text-secondary)}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.security-tip{font-size:11.5px;line-height:1.5;color:var(--text-secondary);background:var(--badge-bg);border:1px solid var(--divider);border-radius:12px;padding:8px 10px}
.action-row{display:flex;flex-wrap:wrap;gap:8px}
.danger{color:#FDA4AF;border-color:rgba(244,63,94,.35)}
</style>
