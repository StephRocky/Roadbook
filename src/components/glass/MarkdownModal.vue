<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div>
          <h3>Markdown 行程数据（单一事实来源）</h3>
          <p class="sub">行程仅支持通过地图与列表交互修改，此处实时同步为只读 Markdown；也可通过外部 AI Skill 导入</p>
        </div>
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
      </div>
      <div class="skill-bar">
        <div class="skill-info">
          <span class="skill-tag">AI Skill</span>
          <span>导出一次给豆包 / DeepSeek / Kimi / ChatGPT，后续直接粘贴或上传 AI 输出即可</span>
        </div>
        <div class="skill-acts">
          <button class="liquid-btn" @click="copySkill">复制 Skill</button>
          <button class="liquid-btn accent" @click="downloadSkill">导出 Skill .md</button>
        </div>
      </div>
      <div class="toolbar">
        <span class="sync-badge">● 已实时同步 · 只读</span>
        <button class="liquid-btn" @click="requestBlankReset">载入空白模板</button>
        <button class="liquid-btn" @click="downloadMd">下载行程 .md</button>
        <label class="liquid-btn file-label">上传并导入 .md<input type="file" accept=".md,.txt" hidden @change="onUpload" /></label>
      </div>
      <textarea :value="mdText" readonly class="liquid-textarea mono md-editor readonly-md" rows="12" spellcheck="false" />
      <div v-if="importError" class="import-error">{{ importError }}</div>
      <div class="footer-row">
        <button class="liquid-btn" @click="copyMd">复制 Markdown</button>
        <button class="liquid-pill primary" :disabled="importing" @click="pasteAndImport">
          {{ importing ? '正在校验真实地址…' : '粘贴剪贴板并导入' }}
        </button>
      </div>
    </div>

    <ConfirmModal
      v-if="confirmBlankOpen"
      title="确认重置为空白模板？"
      :message="`将清空当前「${store.state.trip.city}」的现有地点与路线，并重置为 1 天空白行程模板。`"
      confirm-text="确认重置"
      @confirm="executeBlankReset"
      @cancel="confirmBlankOpen = false"
    />
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import { useTripStore } from '@/core/store'
const emit = defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
const mdText = computed(() => store.exportMarkdown())
const importing = ref(false)
const importError = ref('')
const confirmBlankOpen = ref(false)

const copyMd = () => { navigator.clipboard?.writeText(mdText.value); store.showToast('已复制 Markdown 日程文本') }
function saveFile(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url)
}
const downloadMd = () => saveFile(mdText.value, `${store.state.trip.title || 'trip-plan'}.md`)
async function copySkill() {
  const { getAgentSkillMarkdown } = await import('@/core/agentSkillTemplate')
  await navigator.clipboard?.writeText(getAgentSkillMarkdown())
  store.showToast('已复制 AI Skill 规范，发给任意 AI 即可按格式生成路书')
}
async function downloadSkill() {
  const { AGENT_SKILL_FILENAME, getAgentSkillMarkdown } = await import('@/core/agentSkillTemplate')
  saveFile(getAgentSkillMarkdown(), AGENT_SKILL_FILENAME)
  store.showToast(`已导出 ${AGENT_SKILL_FILENAME}`)
}
async function importText(raw: string) {
  if (importing.value) return
  importing.value = true
  importError.value = ''
  try {
    const res = await store.importMarkdown(raw)
    if (res.ok) emit('close')
    else importError.value = res.error || '导入校验未通过'
  } finally {
    importing.value = false
  }
}
function onUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]; if (!f) return
  importError.value = ''
  const r = new FileReader()
  r.onload = () => { importText(String(r.result || '')); input.value = '' }
  r.readAsText(f, 'utf-8')
}
async function pasteAndImport() {
  try {
    const t = await navigator.clipboard.readText()
    if (!t.trim()) return store.showToast('剪贴板为空')
    await importText(t)
  } catch { store.showToast('浏览器未授权读取剪贴板，请使用「上传并导入 .md」') }
}
function requestBlankReset() {
  const hasWps = store.state.trip.days.some((d) => d.waypoints.length > 0) || store.state.trip.days.length > 1
  if (hasWps) { confirmBlankOpen.value = true; return }
  executeBlankReset()
}
async function executeBlankReset() {
  confirmBlankOpen.value = false
  importError.value = ''
  await store.createBlankCityTrip(store.state.trip.city, 1)
}
</script>
<style scoped>
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.skill-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(168,85,247,.12);border:1px solid rgba(192,132,252,.32)}
.skill-info{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-primary);flex:1;min-width:200px}
.skill-tag{padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:800;background:#A855F7;color:#fff;flex-shrink:0}
.skill-acts,.toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.sync-badge{font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:999px;background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.35);color:#34D399}
.md-editor{min-height:220px;resize:vertical;line-height:1.55;font-size:12px}
.readonly-md{opacity:.92;cursor:default}
.import-error{padding:9px 12px;border-radius:12px;background:rgba(244,63,94,.16);border:1px solid rgba(244,63,94,.42);color:#FDA4AF;font-size:12px;line-height:1.5}
.footer-row{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.file-label{cursor:pointer}
</style>
