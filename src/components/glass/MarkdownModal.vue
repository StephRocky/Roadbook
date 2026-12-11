<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <div class="modal-card liquid-glass-elevated">
      <div class="modal-head">
        <div>
          <h3>Markdown 日程表导入 / 导出</h3>
          <p class="sub">支持 @15:00 硬时间锚点、@夜景 软时段、#图标key、[起点]/[终点]</p>
        </div>
        <button class="liquid-btn" @click="$emit('close')">关闭</button>
      </div>

      <div class="toolbar">
        <button class="liquid-btn" @click="loadCurrent">载入当前行程</button>
        <button class="liquid-btn" @click="loadBlank">载入空白模板</button>
        <button class="liquid-btn" @click="downloadMd">下载 .md 文件</button>
        <label class="liquid-btn file-label">
          上传 .md
          <input type="file" accept=".md,.txt" hidden @change="onFileUpload" />
        </label>
      </div>

      <textarea
        v-model="mdText"
        class="liquid-textarea mono md-editor"
        rows="13"
        spellcheck="false"
      />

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
const store = useTripStore()
const mdText = ref(store.exportMarkdown())

function loadCurrent() {
  mdText.value = store.exportMarkdown()
}

function loadBlank() {
  mdText.value = getBlankMarkdownTemplate()
}

function copyMd() {
  navigator.clipboard?.writeText(mdText.value)
  store.showToast('已复制 Markdown 日程文本')
}

function downloadMd() {
  const blob = new Blob([mdText.value], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${store.state.trip.title || 'trip-plan'}.md`
  a.click()
  URL.revokeObjectURL(url)
}

function onFileUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    mdText.value = String(reader.result || '')
  }
  reader.readAsText(file, 'utf-8')
}

function applyImport() {
  store.importMarkdown(mdText.value)
  emit('close')
}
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

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.md-editor {
  min-height: 250px;
  resize: vertical;
  line-height: 1.55;
  font-size: 12px;
}

.footer-row {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.file-label {
  cursor: pointer;
}
</style>
