<template>
  <div class="ai-panel">
    <div class="ai-header">
      <div class="ai-title">AI 助手</div>
      <button v-if="closable" class="liquid-btn" @click="$emit('close')">收起</button>
    </div>
    <div class="quick-prompts">
      <button v-for="p in prompts" :key="p" class="chip-btn" :disabled="store.state.aiLoading" @click="store.sendAiPrompt(p)">{{ p }}</button>
    </div>
    <div ref="scrollBox" class="chat-feed">
      <div v-for="msg in store.state.chatMessages" :key="msg.id" class="msg-row" :class="msg.role">
        <div class="msg-bubble">
          <div v-if="msg.toolLogs?.length" class="tool-logs">
            <div v-for="(log, i) in msg.toolLogs" :key="i" class="tool-pill mono">⚡ {{ log }}</div>
          </div>
          <div class="msg-text">{{ msg.content }}</div>
          <div class="msg-time mono">{{ msg.timestamp }}</div>
        </div>
      </div>
      <div v-if="store.state.aiLoading" class="msg-row assistant"><div class="msg-bubble typing">正在规划中…</div></div>
    </div>
    <form class="chat-input-bar" @submit.prevent="submit">
      <input v-model="draft" :maxlength="PROMPT_MAX" class="liquid-input" placeholder="输入你的行程想法…" :disabled="store.state.aiLoading" />
      <button type="submit" class="liquid-pill primary" :disabled="store.state.aiLoading || !draft.trim()">发送</button>
    </form>
  </div>
</template>
<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { validateField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import { useTripStore } from '@/core/store'
defineProps<{ closable?: boolean }>()
defineEmits<{ (e: 'close'): void }>()
const store = useTripStore(), draft = ref(''), scrollBox = ref<HTMLElement | null>(null)
const PROMPT_MAX = SECURITY_CONFIG.fields.aiPrompt.maxLength
const prompts = ['帮我优化今天的路线', '加一个看夜景的地点', '晚上 9 点去逛夜市']
async function submit() {
  const check = validateField(draft.value, 'aiPrompt', { required: true })
  if (!check.ok) { store.showToast(check.error); return }
  draft.value = ''
  await store.sendAiPrompt(check.value)
}
watch(() => store.state.chatMessages.length, async () => { await nextTick(); if (scrollBox.value) scrollBox.value.scrollTop = scrollBox.value.scrollHeight })
</script>
<style scoped>
.ai-panel{display:flex;flex-direction:column;height:100%;gap:10px}
.ai-header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ai-title{font-size:15px;font-weight:700}
.quick-prompts{display:flex;flex-wrap:wrap;gap:6px}
.chip-btn{padding:5px 10px;border-radius:999px;font-size:11.5px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);cursor:pointer;transition:all .16s ease}
.chip-btn:hover{color:var(--text-primary);border-color:var(--gta-gps)}
.chat-feed{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-right:4px}
.msg-row{display:flex}
.msg-row.user{justify-content:flex-end}
.msg-bubble{max-width:90%;padding:10px 13px;border-radius:16px;font-size:13px;line-height:1.55;white-space:pre-wrap;background:var(--badge-bg);border:1px solid var(--divider)}
.msg-row.user .msg-bubble{background:linear-gradient(135deg,rgba(168,85,247,.34),rgba(124,58,237,.32));border-color:rgba(192,132,252,.42)}
.tool-logs{display:flex;flex-direction:column;gap:4px;margin-bottom:8px}
.tool-pill{font-size:10.5px;padding:3px 7px;border-radius:8px;background:rgba(16,185,129,.14);color:#6EE7B7;border:1px solid rgba(52,211,153,.25)}
.msg-time{margin-top:4px;font-size:10px;color:var(--text-muted);text-align:right}
.typing{color:var(--text-secondary);font-style:italic}
.chat-input-bar{display:flex;gap:8px}
</style>
