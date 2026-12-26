<template>
  <DialogSurface @dismiss="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div>
          <h3>设置</h3>
          <p class="sub">配置保存在当前浏览器。使用在线服务时，请求会发送给相应服务商。</p>
        </div>
      </div>

      <div class="form-scroll">
        <SupportPreview v-if="SupportPreview" />
        <div class="section-label">1. AI 助手（DeepSeek）</div>
        <label class="field"><span>DeepSeek API Key</span><input v-model="draft.deepseekApiKey" :maxlength="F.deepseekApiKey.maxLength" type="password" autocomplete="off" class="liquid-input" placeholder="sk-..." /></label>
        <div class="grid-2">
          <label class="field"><span>接口地址（Base URL）</span><input v-model="draft.deepseekBaseUrl" :maxlength="F.deepseekBaseUrl.maxLength" class="liquid-input" placeholder="https://api.deepseek.com" /></label>
          <label class="field"><span>模型名称</span><input v-model="draft.deepseekModel" :maxlength="F.deepseekModel.maxLength" class="liquid-input" placeholder="deepseek-chat" /></label>
        </div>

        <div class="section-label">2. 高德地图</div>
        <div class="key-status-bar">
          <span class="status-pill" :class="amapStatusClass">{{ amapStatusText }}</span>
          <span class="status-note">{{ amapStatusNote }}</span>
        </div>
        <label class="field"><span>高德 Key（可选，填入后优先使用个人额度）</span><input v-model="draft.amapKey" :maxlength="F.amapKey.maxLength" autocomplete="off" class="liquid-input" placeholder="填入高德 Web 端 (JS API) Key" /></label>
        <label class="field"><span>高德安全密钥</span><input v-model="draft.amapSecurityCode" :maxlength="F.amapSecurityCode.maxLength" type="password" autocomplete="off" class="liquid-input" placeholder="填入配套的安全密钥" /></label>
        <div v-if="!draft.amapKey.trim()" class="apply-hint">
          <span>免费申请个人 Key（3 步）：</span>
          <a href="https://lbs.amap.com/" target="_blank" rel="noopener noreferrer">高德开放平台</a>
          <span>→ 控制台创建应用 → 添加「Web 端 (JS API)」即可获得 Key 与安全密钥。</span>
        </div>

        <p class="security-tip">在公共电脑使用时，可将下方「密钥保存」切为「仅本次会话」，关闭网页后自动清除。</p>

        <div class="section-label">3. 偏好与安全</div>
        <div class="pref-list">
          <div class="pref-row">
            <span class="pref-label">打卡与重播音效</span>
            <button class="liquid-btn" role="switch" :aria-checked="soundEnabled" aria-label="打卡与重播音效" @click="toggleSound">{{ soundEnabled ? '已开启' : '已关闭' }}</button>
          </div>
          <div class="pref-row">
            <span class="pref-label">底图主题</span>
            <div class="seg-group" role="radiogroup" aria-label="底图主题">
              <button type="button" class="seg-btn" :class="{ active: store.state.settings.mapTheme === 'dark' }" @click="setTheme('dark')">深色</button>
              <button type="button" class="seg-btn" :class="{ active: store.state.settings.mapTheme === 'light' }" @click="setTheme('light')">浅色</button>
            </div>
          </div>

          <div class="pref-row">
            <span class="pref-label">底图模式</span>
            <div class="seg-group" role="radiogroup" aria-label="底图模式">
              <button type="button" class="seg-btn" :class="{ active: store.state.settings.mapMode === 'amap' }" @click="setMapMode('amap')">高德地图</button>
              <button type="button" class="seg-btn" :class="{ active: store.state.settings.mapMode === 'tactical' }" @click="setMapMode('tactical')">模拟地图</button>
            </div>
          </div>

          <div class="pref-row">
            <span class="pref-label">密钥保存</span>
            <div class="seg-group" role="radiogroup" aria-label="密钥保存">
              <button type="button" class="seg-btn" :class="{ active: store.state.settings.keyStorageMode === 'local' }" @click="setKeyStorage('local')">本地保存</button>
              <button type="button" class="seg-btn" :class="{ active: store.state.settings.keyStorageMode === 'session' }" @click="setKeyStorage('session')">仅本次会话</button>
            </div>
          </div>
        </div>

        <div class="action-row">
          <button type="button" class="liquid-btn" @click="$emit('open-icons')">浏览图标包 (20)</button>
          <button type="button" class="liquid-btn" @click="confirmReplay = true">重看演示引导</button>
          <button type="button" class="liquid-btn danger" @click="onClearKeys">清空已存密钥</button>
        </div>

        <div class="section-label">4. 反馈与联系</div>
        <div class="contact-card">
          <div class="contact-info">
            <span class="contact-desc">使用建议、Bug 反馈或交流合作，欢迎联系作者</span>
            <a class="contact-email mono" :href="CONTACT_MAILTO">{{ CONTACT_EMAIL }}</a>
          </div>
          <div class="contact-actions">
            <button type="button" class="liquid-btn" @click="copyContactEmail">{{ copiedEmail ? '已复制' : '复制邮箱' }}</button>
            <a class="liquid-btn contact-mail-btn" :href="CONTACT_MAILTO">发邮件</a>
          </div>
        </div>
      </div>

      <div class="footer-row">
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
        <button type="button" class="liquid-pill primary" @click="handleSave">完成</button>
      </div>
    </div>
    <ConfirmModal v-if="confirmReplay" title="重看演示引导？" message="这会将当前离线行程替换为洛圣都示例。如需保留，请先导出路书。高德行程不受影响。" confirm-text="重置并重看" @cancel="confirmReplay = false" @confirm="onReplayOnboarding" />
  </DialogSurface>
</template>
<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
import { supportPreview } from '@/core/support'
import { toggleSound, soundEnabled } from '@/core/sound'
import ConfirmModal from './ConfirmModal.vue'
import { computed, defineAsyncComponent, reactive, ref } from 'vue'
import { getPublicAmapConfig } from '@/core/amapGuard'
import { validateApiBaseUrl, validateField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import { useLifetime } from '@/core/useLifetime'
import { useTripStore } from '@/core/store'

const SupportPreview = import.meta.env.DEV && supportPreview
  ? defineAsyncComponent(() => import('./SupportPreview.vue'))
  : null
const CONTACT_EMAIL = '1970689114@qq.com'
const CONTACT_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('RoadBook 反馈与交流')}`
const confirmReplay = ref(false)
const copiedEmail = ref(false)
let copyTimer: number | undefined
const emit = defineEmits<{ (e: 'close'): void; (e: 'open-icons'): void }>()
const store = useTripStore(), s = store.state.settings, F = SECURITY_CONFIG.fields
const draft = reactive({ deepseekApiKey: s.deepseekApiKey, deepseekBaseUrl: s.deepseekBaseUrl, deepseekModel: s.deepseekModel, amapKey: s.amapKey, amapSecurityCode: s.amapSecurityCode })
const signal = useLifetime()
let submission = 0
const pubAmap = getPublicAmapConfig()
const hasPublicProxy = !!(pubAmap.key && pubAmap.serviceHost)

const amapStatusClass = computed(() => (draft.amapKey.trim() ? 'ok' : hasPublicProxy ? 'proxy' : ''))
const amapStatusText = computed(() => (draft.amapKey.trim() ? '✓ 个人 Key' : hasPublicProxy ? '✦ 公共体验代理' : '未配置 Key'))
const amapStatusNote = computed(() => {
  if (draft.amapKey.trim()) return s.mapMode === 'amap' ? '正在使用你的个人高德 Key' : '点击「完成」即可切换至个人高德真实地图'
  if (hasPublicProxy) return '可直接体验真实地图（含每日限额），填入个人 Key 后不受公共限额影响'
  return '填入高德 Key 并点击「完成」即可启用真实城市地图'
})

async function commitDraft(): Promise<boolean> {
  const request = ++submission
  const apiKey = validateField(draft.deepseekApiKey, 'deepseekApiKey', { required: false })
  if (!apiKey.ok) { store.showToast(apiKey.error); return false }
  const baseUrl = validateApiBaseUrl(draft.deepseekBaseUrl)
  if (!baseUrl.ok) { store.showToast(baseUrl.error); return false }
  const model = validateField(draft.deepseekModel, 'deepseekModel', { required: false })
  if (!model.ok) { store.showToast(model.error); return false }
  const amapKey = validateField(draft.amapKey, 'amapKey', { required: false })
  if (!amapKey.ok) { store.showToast(amapKey.error); return false }
  const amapSec = validateField(draft.amapSecurityCode, 'amapSecurityCode', { required: false })
  if (!amapSec.ok) { store.showToast(amapSec.error); return false }

  const nextKey = amapKey.value, nextSec = amapSec.value
  if (nextKey !== s.amapKey || nextSec !== s.amapSecurityCode) {
    const sdk = await import('@/core/services/amap').catch(() => null)
    if (signal.aborted || request !== submission) return false
    if (!sdk) { store.showToast('无法加载地图服务，请检查网络后重试'); return false }
    sdk.resetAmapLoader()
  }
  s.deepseekApiKey = apiKey.value
  s.deepseekBaseUrl = baseUrl.value
  s.deepseekModel = model.value || 'deepseek-chat'
  s.amapKey = nextKey; s.amapSecurityCode = nextSec
  return true
}
function setTheme(theme: 'dark' | 'light') { if (s.mapTheme !== theme) store.toggleTheme() }
async function setMapMode(mode: 'amap' | 'tactical') { if (s.mapMode === mode) return; if (!(await commitDraft())) return; store.setMapMode(mode) }
function setKeyStorage(mode: 'local' | 'session') { if (s.keyStorageMode !== mode) store.toggleKeyStorageMode() }
function onReplayOnboarding() { store.restartOnboarding(); emit('close') }
function onClearKeys() { submission++; draft.deepseekApiKey = draft.amapKey = draft.amapSecurityCode = ''; store.clearSensitiveKeys() }
async function copyContactEmail() {
  try {
    await navigator.clipboard.writeText(CONTACT_EMAIL)
    copiedEmail.value = true
    window.clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => { copiedEmail.value = false }, 2000)
    store.showToast(`已复制联系邮箱：${CONTACT_EMAIL}`)
  } catch {
    store.showToast(`请手动复制邮箱：${CONTACT_EMAIL}`)
  }
}
async function handleSave() {
  const nextKey = draft.amapKey.trim(), hadAmapKey = !!s.amapKey
  const keyChanged = nextKey !== s.amapKey || draft.amapSecurityCode.trim() !== s.amapSecurityCode
  if (!(await commitDraft())) return
  if (!nextKey && !hasPublicProxy && s.mapMode === 'amap') { if (store.setMapMode('tactical')) store.showToast('高德 Key 为空，已保存设置并切回模拟地图'); else store.showToast('设置已保存，请先处理行程保存提示') }
  else if (!nextKey && hasPublicProxy && hadAmapKey) { store.showToast('已清空个人 Key，当前已回落至公共体验代理') }
  else if (nextKey && (!hadAmapKey || keyChanged) && s.mapMode === 'tactical') { if (store.setMapMode('amap')) store.showToast('已保存高德 Key，已切换至高德地图（个人 Key）') }
  else if (nextKey && (!hadAmapKey || keyChanged) && s.mapMode === 'amap') { store.showToast('已保存并切换为个人高德 Key') }
  else store.showToast('设置已保存')
  emit('close')
}
</script>
<style scoped>
.section-label{margin-top:6px;font-size:12px;font-weight:700;color:var(--accent-text);letter-spacing:.3px}
.key-status-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px 10px;border-radius:12px;background:var(--badge-bg);border:1px solid var(--divider);font-size:11.5px}
.status-pill{padding:2px 8px;border-radius:999px;font-weight:700;background:rgba(148,163,184,.16);color:var(--text-secondary)}
.status-pill.ok{background:rgba(16,185,129,.18);color:var(--tag-done-text)}
.status-pill.proxy{background:var(--accent-chip-bg);color:var(--accent-text)}
.status-note{color:var(--text-muted);line-height:1.4}
.apply-hint{font-size:11.5px;line-height:1.55;color:var(--text-secondary);background:rgba(168,85,247,.08);border:1px dashed rgba(192,132,252,.35);border-radius:12px;padding:8px 10px}
.apply-hint a{color:var(--accent-text);font-weight:700;text-decoration:underline;margin:0 2px}
.security-tip{font-size:11.5px;line-height:1.5;color:var(--text-secondary);background:var(--badge-bg);border:1px solid var(--divider);border-radius:12px;padding:8px 10px}
.pref-list{display:flex;flex-direction:column;gap:8px}
.pref-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border-radius:14px;background:var(--badge-bg);border:1px solid var(--divider)}
.pref-label{font-size:13px;font-weight:600;color:var(--text-primary)}
.seg-group{display:inline-flex;align-items:center;padding:3px;border-radius:999px;background:var(--input-bg);border:1px solid var(--divider);gap:2px}
.seg-btn{padding:5px 12px;border-radius:999px;border:none;background:transparent;color:var(--text-secondary);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .18s ease}
.seg-btn:hover{color:var(--text-primary)}
.seg-btn.active{background:var(--accent-chip-bg);color:var(--accent-text)}
.action-row{display:flex;flex-wrap:wrap;gap:8px;padding-top:2px}
.contact-card{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:14px;background:var(--badge-bg);border:1px solid var(--divider)}
.contact-info{display:flex;flex-direction:column;gap:3px;min-width:0}
.contact-desc{font-size:12px;color:var(--text-secondary)}
.contact-email{font-size:13px;font-weight:700;color:var(--accent-text);text-decoration:none;word-break:break-all}
.contact-email:hover{text-decoration:underline}
.contact-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}
.contact-mail-btn{text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.danger{color:var(--danger-text);border-color:var(--danger-border)}
</style>
