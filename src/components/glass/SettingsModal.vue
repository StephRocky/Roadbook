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

        <div class="section-row">
          <div class="section-label">2. 高德地图 JS API 2.0（@amap/amap-jsapi-loader）</div>
          <button type="button" class="guide-toggle" @click="showGuide = !showGuide">
            {{ showGuide ? '收起配置与暗黑战术调色指南 ▲' : '如何获取 Key & 配出暗黑战术风底图 ▼' }}
          </button>
        </div>
        <div class="key-status-bar">
          <span class="status-pill" :class="{ ok: !!draft.amapKey.trim() }">
            {{ draft.amapKey.trim() ? '✓ 已检测到高德 Key' : '未配置高德 Key（当前使用离线矢量图）' }}
          </span>
          <span class="status-note">
            {{ store.state.settings.mapMode === 'amap' ? '高德底图与离线底图行程已独立隔离，仅允许真实合法地址' : '离线底图独立存储（含洛圣都示例），切至高德底图将启用真实城市行程' }}
          </span>
        </div>
        <label class="field"><span>高德 Web端 (JS API) Key</span><input v-model="draft.amapKey" autocomplete="off" class="liquid-input" placeholder="填入并点击「完成」后将自动切换为高德城市详图" /></label>
        <label class="field"><span>高德安全密钥 (securityJsCode)</span><input v-model="draft.amapSecurityCode" type="password" autocomplete="off" class="liquid-input" placeholder="与 JS API Key 配套的安全密钥" /></label>
        <label class="field">
          <span>高德自定义地图样式 ID（可选 · 用于暗黑战术风底图）</span>
          <input v-model="draft.amapStyleId" autocomplete="off" class="liquid-input" placeholder="粘贴 amap://styles/xxxx 或纯样式 ID，留空则使用默认深/浅色" />
        </label>

        <div v-if="showGuide" class="guide-box">
          <div class="guide-head">
            <strong>高德底图与暗黑战术风配置指南</strong>
            <div class="guide-links">
              <a :href="AMAP_CONSOLE_URL" target="_blank" rel="noopener noreferrer" class="guide-link">高德控制台 ↗</a>
              <a :href="AMAP_STYLE_STUDIO_URL" target="_blank" rel="noopener noreferrer" class="guide-link">自定义地图平台 ↗</a>
            </div>
          </div>

          <div class="guide-step">
            <div class="step-title">一、申请高德 Key（个人开发者免费）</div>
            <ol class="step-list">
              <li>登录高德开放平台并完成「个人开发者」实名认证。</li>
              <li>进入「应用管理 → 我的应用 → 创建新应用」，点击「添加 Key」，服务平台务必选 <strong>Web 端 (JS API)</strong>。</li>
              <li>将生成的 <code>Key</code> 和 <code>安全密钥 (jscode)</code> 粘贴到上方即可自动切换真实底图。</li>
            </ol>
          </div>

          <div class="guide-step">
            <div class="step-title">二、制作暗黑战术风自定义底图（与 Key 同账号免费创建）</div>
            <ol class="step-list">
              <li>打开「自定义地图平台」，新建样式并选择 <strong>「幻影黑」</strong> 或 <strong>「雅士灰」</strong> 作为底板。</li>
              <li>按下方参考色板调整配色（点击色值即可复制），并<strong>关闭杂乱的商业 POI 图标</strong>。</li>
              <li>点击右上角「保存 → 发布」，在「使用与分享」中复制 <code>样式 ID</code> 贴回上方输入框即刻生效。</li>
            </ol>
          </div>

          <div class="palette-list">
            <div v-for="item in TACTICAL_AMAP_PALETTE" :key="item.element" class="palette-row">
              <span class="p-group">{{ item.group }}</span>
              <span class="p-name">{{ item.element }}</span>
              <div class="p-chips">
                <button v-if="item.color.startsWith('#')" type="button" class="color-chip mono" :title="`点击复制 ${item.color}`" @click="copyHex(item.color)">
                  <i class="swatch" :style="{ background: item.color }" />{{ item.color }}
                </button>
                <span v-else class="p-tag">{{ item.color }}</span>
                <button v-if="item.stroke" type="button" class="color-chip mono" :title="`点击复制描边色 ${item.stroke}`" @click="copyHex(item.stroke)">
                  <i class="swatch" :style="{ background: item.stroke }" />边 {{ item.stroke }}
                </button>
              </div>
              <span class="p-note">{{ item.note }}</span>
            </div>
          </div>

          <div class="guide-actions">
            <button type="button" class="liquid-btn" @click="copyFullGuide">📋 复制完整配置指南</button>
            <button type="button" class="liquid-btn" @click="downloadGuideMd">⬇ 导出配置指南 (.md)</button>
          </div>
        </div>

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
import { reactive, ref } from 'vue'
import { AMAP_CONSOLE_URL, AMAP_STYLE_STUDIO_URL, TACTICAL_AMAP_PALETTE, buildAmapTacticalGuideMarkdown } from '@/core/amapGtaGuide'
import { resetAmapLoader } from '@/core/services/amap'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{ (e: 'close'): void; (e: 'open-icons'): void }>()
const store = useTripStore()
const draft = reactive({
  deepseekApiKey: store.state.settings.deepseekApiKey,
  deepseekBaseUrl: store.state.settings.deepseekBaseUrl,
  deepseekModel: store.state.settings.deepseekModel,
  amapKey: store.state.settings.amapKey,
  amapSecurityCode: store.state.settings.amapSecurityCode,
  amapStyleId: store.state.settings.amapStyleId
})
const hadAmapKey = !!store.state.settings.amapKey.trim()
const prevAmapSig = `${store.state.settings.amapKey.trim()}|${store.state.settings.amapSecurityCode.trim()}`
const showGuide = ref(false)

function commitDraft() {
  const nextKey = draft.amapKey.trim()
  const nextSec = draft.amapSecurityCode.trim()
  const nextSig = `${nextKey}|${nextSec}`
  if (nextSig !== prevAmapSig) resetAmapLoader()
  store.state.settings.deepseekApiKey = draft.deepseekApiKey.trim()
  store.state.settings.deepseekBaseUrl = draft.deepseekBaseUrl.trim() || 'https://api.deepseek.com'
  store.state.settings.deepseekModel = draft.deepseekModel.trim() || 'deepseek-chat'
  store.state.settings.amapKey = nextKey
  store.state.settings.amapSecurityCode = nextSec
  store.state.settings.amapStyleId = draft.amapStyleId.trim()
}

function onToggleMapMode() {
  commitDraft()
  store.toggleMapMode()
}

function onClearKeys() {
  draft.deepseekApiKey = ''
  draft.amapKey = ''
  draft.amapSecurityCode = ''
  store.clearSensitiveKeys()
}

function handleSave() {
  const nextKey = draft.amapKey.trim()
  const keyChanged = `${nextKey}|${draft.amapSecurityCode.trim()}` !== prevAmapSig
  commitDraft()
  if (!nextKey && store.state.settings.mapMode === 'amap') {
    store.setMapMode('tactical')
    store.showToast('高德 Key 为空，已保存设置并切回离线战术图')
  } else if (nextKey && (!hadAmapKey || keyChanged) && store.state.settings.mapMode === 'tactical') {
    if (store.setMapMode('amap')) {
      store.showToast('已保存高德 Key，已切换至高德城市详图（离线示例行程已独立保留）')
    }
  } else {
    store.showToast('设置已保存')
  }
  emit('close')
}

async function copyHex(hex: string) {
  try {
    await navigator.clipboard.writeText(hex)
    store.showToast(`已复制色值 ${hex}`)
  } catch {
    store.showToast(`色值：${hex}`)
  }
}

async function copyFullGuide() {
  try {
    await navigator.clipboard.writeText(buildAmapTacticalGuideMarkdown())
    store.showToast('已复制高德与暗黑战术底图配置指南')
  } catch {
    store.showToast('复制失败，请使用导出 .md 按钮')
  }
}

function downloadGuideMd() {
  const blob = new Blob([buildAmapTacticalGuideMarkdown()], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'waypoint-amap-tactical-guide.md'
  a.click()
  URL.revokeObjectURL(url)
  store.showToast('已导出 waypoint-amap-tactical-guide.md')
}
</script>
<style scoped>
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.head-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.form-scroll{overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-right:4px}
.section-row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}
.section-label{margin-top:6px;font-size:12px;font-weight:700;color:#C084FC;letter-spacing:.3px}
.section-row .section-label{margin-top:0}
.guide-toggle{background:rgba(168,85,247,.16);border:1px solid rgba(192,132,252,.35);color:#E9D5FF;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:999px;cursor:pointer;transition:background .16s ease}
.guide-toggle:hover{background:rgba(168,85,247,.28)}
.key-status-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 10px;border-radius:12px;background:var(--badge-bg);border:1px solid var(--divider);font-size:11.5px}
.status-pill{padding:2px 8px;border-radius:999px;font-weight:700;background:rgba(148,163,184,.16);color:var(--text-secondary)}
.status-pill.ok{background:rgba(16,185,129,.18);color:#34D399}
.status-note{color:var(--text-muted);line-height:1.4}
.field{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--text-secondary)}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.guide-box{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:16px;background:var(--badge-bg);border:1px solid var(--glass-border);font-size:11.5px;line-height:1.55;color:var(--text-secondary)}
.guide-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;color:var(--text-primary)}
.guide-links{display:flex;gap:10px}
.guide-link{color:#C084FC;text-decoration:none;font-weight:600}
.guide-link:hover{text-decoration:underline}
.guide-step{display:flex;flex-direction:column;gap:4px}
.step-title{font-weight:700;color:var(--text-primary)}
.step-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:3px}
.step-list code{font-family:var(--font-mono);font-size:11px;padding:1px 5px;border-radius:5px;background:rgba(168,85,247,.16);color:#E9D5FF}
.palette-list{display:flex;flex-direction:column;gap:6px;padding-top:4px;border-top:1px solid var(--divider)}
.palette-row{display:grid;grid-template-columns:46px 136px auto 1fr;align-items:center;gap:6px;font-size:11px}
.p-group{color:#C084FC;font-weight:700}
.p-name{color:var(--text-primary);font-weight:600}
.p-chips{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.color-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:6px;border:1px solid var(--divider);background:rgba(15,23,42,.45);color:var(--text-primary);font-size:10.5px;cursor:pointer}
.color-chip:hover{border-color:#C084FC}
.swatch{width:10px;height:10px;border-radius:3px;border:1px solid rgba(255,255,255,.35);display:inline-block}
.p-tag{padding:2px 6px;border-radius:6px;background:rgba(244,63,94,.16);color:#FDA4AF;font-weight:700;font-size:10.5px}
.p-note{color:var(--text-muted);font-size:10.5px}
.guide-actions{display:flex;gap:8px;flex-wrap:wrap;padding-top:4px}
.security-tip{font-size:11.5px;line-height:1.5;color:var(--text-secondary);background:var(--badge-bg);border:1px solid var(--divider);border-radius:12px;padding:8px 10px}
.action-row{display:flex;flex-wrap:wrap;gap:8px}
.danger{color:#FDA4AF;border-color:rgba(244,63,94,.35)}
@media (max-width:640px){.palette-row{grid-template-columns:44px 1fr;row-gap:3px}.p-chips,.p-note{grid-column:1 / -1}}
</style>
