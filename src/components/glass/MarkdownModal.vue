<template>
  <DialogSurface @dismiss="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <h3>行程导入/导出</h3>
      </div>

      <div class="skill-bar">
        <div class="skill-top">
          <span class="skill-tag">RoadBook Skill</span>
          <div class="skill-acts">
            <button class="liquid-btn" @click="copySkill">复制</button>
            <button class="liquid-btn accent" @click="downloadSkill">导出 .md</button>
          </div>
        </div>
        <div class="skill-desc">复制给 AI 助手，生成符合导入格式的行程。</div>
      </div>

      <div class="toolbar">
        <button class="liquid-btn" :disabled="importing" @click="requestBlankReset">空白模板</button>
        <button class="liquid-btn" :disabled="importing" @click="pasteFromClipboard">粘贴</button>
        <button class="liquid-btn" @click="downloadMd">下载 .md</button>
        <label class="liquid-btn file-label">上传 .md<input type="file" :disabled="importing" accept=".md,.txt" hidden @change="onUpload" /></label>
      </div>

      <textarea :value="displayMd" readonly class="liquid-textarea mono md-editor readonly-md" rows="12" spellcheck="false" />
      <div v-if="importError" class="import-error">{{ importError }}</div>

      <div class="footer-row">
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
        <button class="liquid-pill primary" :disabled="importing || !displayMd.trim()" @click="importText()">
          {{ importing ? '导入中…' : '导入' }}
        </button>
      </div>
    </div>

    <ConfirmModal
      v-if="confirmBlankOpen"
      title="确认重置为空白模板？"
      :message="`将清空当前行程的全部站点与路线，并重置为「${store.activeCity.value}」1 天空白行程模板。`"
      confirm-text="确认重置"
      @confirm="executeBlankReset"
      @cancel="confirmBlankOpen = false"
    />

    <ConfirmModal
      v-if="pendingPasteMd !== null"
      title="确认覆盖当前内容？"
      message="粘贴剪贴板内容将覆盖下方文本框中的现有内容，点击「导入」后才会替换当前行程。"
      confirm-text="确认覆盖"
      @confirm="confirmPaste"
      @cancel="pendingPasteMd = null"
    />
  </DialogSurface>
</template>
<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
import { computed, ref } from 'vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import { sanitizeFilename, validateMarkdownPayload, validateUploadFile } from '@/core/inputGuard'
import { exportTripToMarkdown } from '@/core/markdownParser'
import { useLifetime } from '@/core/useLifetime'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{ (e: 'close'): void }>()
const signal = useLifetime()
const store = useTripStore()
const syncedMd = computed(() => exportTripToMarkdown(store.state.trip))
const pastedMd = ref<string | null>(null)
const pendingPasteMd = ref<string | null>(null)
const displayMd = computed(() => pastedMd.value ?? syncedMd.value)
const importing = ref(false), importError = ref(''), confirmBlankOpen = ref(false)

function saveFile(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url)
}
const downloadMd = () => saveFile(displayMd.value, `${sanitizeFilename(store.activeTitle.value || 'roadbook-trip')}.md`)

async function copySkill() {
  const { getAgentSkillMarkdown } = await import('@/core/agentSkillTemplate')
  try {
    await navigator.clipboard.writeText(getAgentSkillMarkdown())
    store.showToast('已复制 RoadBook Skill 规范，发给任意 AI 即可按格式生成路书')
  } catch { store.showToast('无法写入剪贴板，请导出 .md 文件') }
}
async function downloadSkill() {
  const { AGENT_SKILL_FILENAME, getAgentSkillMarkdown } = await import('@/core/agentSkillTemplate')
  saveFile(getAgentSkillMarkdown(), AGENT_SKILL_FILENAME); store.showToast(`已导出 ${AGENT_SKILL_FILENAME}`)
}

async function pasteFromClipboard() {
  if (importing.value) return
  importing.value = true
  importError.value = ''
  try {
    const t = await navigator.clipboard.readText()
    if (signal.aborted) return
    if (!t.trim()) return store.showToast('剪贴板为空')
    const check = validateMarkdownPayload(t)
    if (!check.ok) { importError.value = check.error; store.showToast(check.error); return }
    if (displayMd.value.trim()) {
      pendingPasteMd.value = t
    } else {
      pastedMd.value = t
      store.showToast('已粘贴剪贴板内容，点击下方「导入」生效')
    }
  } catch {
    if (!signal.aborted) store.showToast('浏览器未授权读取剪贴板，请使用「上传 .md」')
  } finally { importing.value = false }
}

function confirmPaste() {
  if (pendingPasteMd.value === null) return
  pastedMd.value = pendingPasteMd.value
  pendingPasteMd.value = null
  store.showToast('已粘贴剪贴板内容，点击下方「导入」生效')
}

async function importText(file?: File) {
  if (importing.value) return
  importing.value = true
  importError.value = ''
  try {
    if (file) pastedMd.value = await file.text()
    if (signal.aborted) return
    const res = await store.importMarkdown(displayMd.value, signal)
    if (signal.aborted) return
    if (res.ok) emit('close')
    else importError.value = res.error || '导入校验未通过'
  } catch {
    if (!signal.aborted) importError.value = '导入失败，请检查文件或网络后重试'
  } finally { importing.value = false }
}

function onUpload(e: Event) {
  const input = e.target as HTMLInputElement, file = input.files?.[0]
  input.value = ''
  if (!file || importing.value) return
  const check = validateUploadFile(file)
  if (!check.ok) {
    importError.value = check.error
    store.showToast(check.error)
    return
  }
  void importText(file)
}

function requestBlankReset() {
  const hasData = store.state.trip.stops.length > 1 || store.state.trip.stops.some(s => s.days.length > 1 || s.days.some(d => d.waypoints.length > 0))
  if (hasData) confirmBlankOpen.value = true
  else executeBlankReset()
}
async function executeBlankReset() {
  if (importing.value) return
  confirmBlankOpen.value = false
  importError.value = ''
  importing.value = true
  try {
    const ok = await store.createBlankCityTrip(store.activeCity.value, 1, undefined, undefined, undefined, store.activeScope.value, signal)
    if (ok) pastedMd.value = null
  } finally { importing.value = false }
}
</script>
<style scoped>
.skill-bar{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(168,85,247,.12);border:1px solid rgba(192,132,252,.32)}
.skill-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.skill-tag{padding:3px 9px;border-radius:999px;font-size:11px;font-weight:800;background:#A855F7;color:#fff;flex-shrink:0}
.skill-desc{font-size:12px;line-height:1.45;color:var(--text-secondary)}
.skill-acts,.toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.md-editor{min-height:min(180px,22dvh);resize:vertical;line-height:1.55;font-size:12px}
.readonly-md{opacity:.92;cursor:default}
.import-error{padding:9px 12px;border-radius:12px;background:rgba(244,63,94,.16);border:1px solid rgba(244,63,94,.42);color:var(--danger-text);font-size:12px;line-height:1.5}
.file-label{cursor:pointer}
</style>
