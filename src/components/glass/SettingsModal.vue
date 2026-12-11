<template>
  <div class="modal-backdrop" @mousedown.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div><h3>引擎与 API 设置（纯前端本地配置）</h3><p class="sub">无账号、不上传任何后端，输入密钥后请点击右上角「完成」保存</p></div>
        <div class="head-actions">
          <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
          <button type="button" class="liquid-pill primary" @click="handleSave">完成</button>
        </div>
      </div>
      <div class="form-scroll">
        <div class="section-label">1. DeepSeek AI 对话接口</div>
        <label class="field"><span>DeepSeek API Key</span><input v-model="draft.deepseekApiKey" type="password" autocomplete="off" class="liquid-input" placeholder="sk-..." /></label>
        <div class="grid-2">
          <label class="field"><span>Base URL</span><input v-model="draft.deepseekBaseUrl" class="liquid-input" placeholder="https://api.deepseek.com" /></label>
          <label class="field"><span>模型名称</span><input v-model="draft.deepseekModel" class="liquid-input" placeholder="deepseek-chat" /></label>
        </div>

        <div class="section-label">2. 高德地图 JS API 2.0（内置暗黑战术样式渲染）</div>
        <div class="key-status-bar">
          <span class="status-pill" :class="{ ok: !!draft.amapKey.trim() }">{{ draft.amapKey.trim() ? '✓ 已检测到高德 Key' : '未配置高德 Key（当前使用离线矢量图）' }}</span>
          <span class="status-note">{{ store.state.settings.mapMode === 'amap' ? '高德底图已自动应用内置暗黑战术滤镜与网格叠加，无需额外配置样式' : '离线底图独立存储（含洛圣都示例），切至高德底图将启用真实城市行程' }}</span>
        </div>
        <label class="field"><span>高德 Web端 (JS API) Key</span><input v-model="draft.amapKey" autocomplete="off" class="liquid-input" placeholder="填入并点击「完成」后将自动切换为高德城市详图" /></label>
        <label class="field"><span>高德安全密钥 (securityJsCode)</span><input v-model="draft.amapSecurityCode" type="password" autocomplete="off" class="liquid-input" placeholder="与 JS API Key 配套的安全密钥" /></label>

        <p class="security-tip">安全建议：在高德控制台为该 Key 绑定域名白名单与每日配额；若在公共设备使用，建议下方切换为「仅本次会话」。</p>
        <div class="section-label">3. 地图视图、图标库与密钥安全存储</div>
        <div class="action-row">
          <button class="liquid-btn" @click="store.toggleTheme()">底图主题：{{ store.state.settings.mapTheme === 'dark' ? '暗黑战术' : '浅色清爽' }}</button>
          <button class="liquid-btn" @click="onToggleMapMode">底图模式：{{ store.state.settings.mapMode === 'amap' ? '高德城市详图' : '离线战术城市图' }}</button>
          <button class="liquid-btn" @click="$emit('open-icons')">浏览战术图标库 (20)</button>
          <button class="liquid-btn" @click="store.toggleKeyStorageMode()">密钥存储：{{ store.state.settings.keyStorageMode === 'session' ? '仅本次会话 (关闭即清)' : '本地持久 (localStorage)' }}</button>
          <button class="liquid-btn danger" @click="onClearKeys">清空已存密钥</button>
          <button class="liquid-btn danger" @click="store.resetDemoTrip()">重置示例行程</button>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { reactive } from 'vue'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{ (e: 'close'): void; (e: 'open-icons'): void }>()
const store = useTripStore(), s = store.state.settings
const draft = reactive({ deepseekApiKey: s.deepseekApiKey, deepseekBaseUrl: s.deepseekBaseUrl, deepseekModel: s.deepseekModel, amapKey: s.amapKey, amapSecurityCode: s.amapSecurityCode })
const hadAmapKey = !!s.amapKey.trim(), prevAmapSig = `${s.amapKey.trim()}|${s.amapSecurityCode.trim()}`

async function commitDraft() {
  const nextKey = draft.amapKey.trim(), nextSec = draft.amapSecurityCode.trim()
  if (`${nextKey}|${nextSec}` !== prevAmapSig) (await import('@/core/services/amap')).resetAmapLoader()
  s.deepseekApiKey = draft.deepseekApiKey.trim()
  s.deepseekBaseUrl = draft.deepseekBaseUrl.trim() || 'https://api.deepseek.com'
  s.deepseekModel = draft.deepseekModel.trim() || 'deepseek-chat'
  s.amapKey = nextKey; s.amapSecurityCode = nextSec
}
async function onToggleMapMode() { await commitDraft(); store.toggleMapMode() }
function onClearKeys() { draft.deepseekApiKey = draft.amapKey = draft.amapSecurityCode = ''; store.clearSensitiveKeys() }
async function handleSave() {
  const nextKey = draft.amapKey.trim(), keyChanged = `${nextKey}|${draft.amapSecurityCode.trim()}` !== prevAmapSig
  await commitDraft()
  if (!nextKey && s.mapMode === 'amap') { store.setMapMode('tactical'); store.showToast('高德 Key 为空，已保存设置并切回离线战术图') }
  else if (nextKey && (!hadAmapKey || keyChanged) && s.mapMode === 'tactical') { if (store.setMapMode('amap')) store.showToast('已保存高德 Key，已切换至高德城市详图（离线示例行程已独立保留）') }
  else store.showToast('设置已保存')
  emit('close')
}
</script>
<style scoped>
.head-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
.section-label{margin-top:6px;font-size:12px;font-weight:700;color:#C084FC;letter-spacing:.3px}
.key-status-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 10px;border-radius:12px;background:var(--badge-bg);border:1px solid var(--divider);font-size:11.5px}
.status-pill{padding:2px 8px;border-radius:999px;font-weight:700;background:rgba(148,163,184,.16);color:var(--text-secondary)}
.status-pill.ok{background:rgba(16,185,129,.18);color:#34D399}
.status-note{color:var(--text-muted);line-height:1.4}
.security-tip{font-size:11.5px;line-height:1.5;color:var(--text-secondary);background:var(--badge-bg);border:1px solid var(--divider);border-radius:12px;padding:8px 10px}
.action-row{display:flex;flex-wrap:wrap;gap:8px}
.danger{color:#FDA4AF;border-color:rgba(244,63,94,.35)}
</style>
