<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div><h3>Markdown 日程表导入 / 导出</h3><p class="sub">可直接粘贴外部 AI 按 Skill 规范生成的 Markdown（支持代码块自动提取）</p></div>
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
      </div>
      <div class="skill-bar">
        <div class="skill-info">
          <span class="skill-tag">AI Skill</span>
          <span>导出一次给豆包 / DeepSeek / Kimi / ChatGPT，后续直接粘贴 AI 输出即可</span>
        </div>
        <div class="skill-acts">
          <button class="liquid-btn" @click="copySkill">复制 Skill</button>
          <button class="liquid-btn accent" @click="downloadSkill">导出 Skill .md</button>
        </div>
      </div>
      <div class="toolbar">
        <button class="liquid-btn" @click="mdText = store.exportMarkdown()">载入当前行程</button>
        <button class="liquid-btn" @click="mdText = getBlankMarkdownTemplate()">载入空白模板</button>
        <button class="liquid-btn" @click="downloadMd">下载行程 .md</button>
        <label class="liquid-btn file-label">上传 .md<input type="file" accept=".md,.txt" hidden @change="onUpload" /></label>
      </div>
      <textarea v-model="mdText" class="liquid-textarea mono md-editor" rows="12" spellcheck="false" placeholder="粘贴 AI 生成的 Markdown 行程文本（可直接整段复制代码块）…" @input="importError = ''" />
      <div v-if="importError" class="import-error">{{ importError }}</div>
      <div class="footer-row">
        <button class="liquid-btn" @click="copyMd">复制 Markdown</button>
        <button class="liquid-btn" :disabled="importing" @click="pasteAndImport">粘贴剪贴板并导入</button>
        <button class="liquid-pill primary" :disabled="importing" @click="applyImport">
          {{ importing ? '正在校验真实地址…' : '解析并点亮地图' }}
        </button>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { getBlankMarkdownTemplate } from '@/core/markdownParser'
import { useTripStore } from '@/core/store'
const emit = defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
const mdText = ref(store.exportMarkdown())
const importing = ref(false)
const importError = ref('')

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
function onUpload(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return
  importError.value = ''
  const r = new FileReader(); r.onload = () => { mdText.value = String(r.result || '') }; r.readAsText(f, 'utf-8')
}
async function pasteAndImport() {
  try {
    const t = await navigator.clipboard.readText()
    if (!t.trim()) return store.showToast('剪贴板为空')
    mdText.value = t
    await applyImport()
  } catch { store.showToast('浏览器未授权读取剪贴板，请手动 Ctrl/Cmd+V 粘贴') }
}
async function applyImport() {
  if (importing.value) return
  importing.value = true
  importError.value = ''
  try {
    const res = await store.importMarkdown(mdText.value)
    if (res.ok) emit('close')
    else importError.value = res.error || '导入校验未通过'
  } finally {
    importing.value = false
  }
}
</script>
<style scoped>
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.skill-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(168,85,247,.12);border:1px solid rgba(192,132,252,.32)}
.skill-info{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-primary);flex:1;min-width:200px}
.skill-tag{padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:800;background:#A855F7;color:#fff;flex-shrink:0}
.skill-acts,.toolbar{display:flex;flex-wrap:wrap;gap:8px}
.md-editor{min-height:220px;resize:vertical;line-height:1.55;font-size:12px}
.import-error{padding:9px 12px;border-radius:12px;background:rgba(244,63,94,.16);border:1px solid rgba(244,63,94,.42);color:#FDA4AF;font-size:12px;line-height:1.5}
.footer-row{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.file-label{cursor:pointer}
</style>
