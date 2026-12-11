<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div><h3>Markdown 日程表导入 / 导出</h3><p class="sub">支持 @15:00 硬时间锚点、@夜景 软时段、#图标key、[起点]/[终点]</p></div>
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
      </div>
      <div class="toolbar">
        <button class="liquid-btn" @click="mdText = store.exportMarkdown()">载入当前行程</button>
        <button class="liquid-btn" @click="mdText = getBlankMarkdownTemplate()">载入空白模板</button>
        <button class="liquid-btn" @click="downloadMd">下载 .md 文件</button>
        <label class="liquid-btn file-label">上传 .md<input type="file" accept=".md,.txt" hidden @change="onUpload" /></label>
      </div>
      <textarea v-model="mdText" class="liquid-textarea mono md-editor" rows="13" spellcheck="false" />
      <div class="footer-row">
        <button class="liquid-btn" @click="copyMd">复制 Markdown</button>
        <button class="liquid-pill primary" @click="applyImport">解析并点亮地图</button>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import { getBlankMarkdownTemplate } from '@/core/markdownParser'
import { useTripStore } from '@/core/store'
const emit = defineEmits<{ (e: 'close'): void }>()
const store = useTripStore(), mdText = ref(store.exportMarkdown())
const copyMd = () => { navigator.clipboard?.writeText(mdText.value); store.showToast('已复制 Markdown 日程文本') }
function downloadMd() {
  const url = URL.createObjectURL(new Blob([mdText.value], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = `${store.state.trip.title || 'trip-plan'}.md`; a.click(); URL.revokeObjectURL(url)
}
function onUpload(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return
  const r = new FileReader(); r.onload = () => { mdText.value = String(r.result || '') }; r.readAsText(f, 'utf-8')
}
const applyImport = () => { store.importMarkdown(mdText.value); emit('close') }
</script>
<style scoped>
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.toolbar{display:flex;flex-wrap:wrap;gap:8px}
.md-editor{min-height:250px;resize:vertical;line-height:1.55;font-size:12px}
.footer-row{display:flex;justify-content:flex-end;gap:10px}
.file-label{cursor:pointer}
</style>
