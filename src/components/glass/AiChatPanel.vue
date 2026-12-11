<template>
  <div class="ai-panel">
    <div class="ai-header">
      <div>
        <div class="ai-title">AI 战术助手</div>
        <div class="ai-sub mono">{{ hasKey ? `${store.state.settings.deepseekModel} · LIVE` : '免 Key 模式 · 可导出 Skill 联动外部免费 AI' }}</div>
      </div>
      <button v-if="closable" class="liquid-btn" @click="$emit('close')">收起</button>
    </div>
    <div class="skill-card">
      <div class="skill-desc"><strong>零成本联动外部 AI：</strong>导出 Skill 规范给豆包 / DeepSeek / Kimi / ChatGPT，聊完后把 AI 输出的文档粘贴到「MD 导入」即可点亮地图。</div>
      <div class="skill-btns">
        <button class="chip-btn" @click="copySkill">复制 Skill 规范</button>
        <button class="chip-btn primary" @click="downloadSkill">⬇ 导出 Skill .md</button>
      </div>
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
      <div v-if="store.state.aiLoading" class="msg-row assistant"><div class="msg-bubble typing">正在调度高德坐标与 AI 规划引擎…</div></div>
    </div>
    <form class="chat-input-bar" @submit.prevent="submit">
      <input v-model="draft" class="liquid-input" placeholder="贴一段零散行程，或说“晚上想看夜景”…" :disabled="store.state.aiLoading" />
      <button type="submit" class="liquid-pill primary" :disabled="store.state.aiLoading || !draft.trim()">发送</button>
    </form>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useTripStore } from '@/core/store'
defineProps<{ closable?: boolean }>()
defineEmits<{ (e: 'close'): void }>()
const store = useTripStore(), draft = ref(''), scrollBox = ref<HTMLElement | null>(null)
const hasKey = computed(() => !!store.state.settings.deepseekApiKey.trim())
const prompts = ['帮我按时空平衡优化今天路线', '加一个锦里古街看夜景', '加一个玉林路小酒馆 @21:00']
async function copySkill() {
  const { getAgentSkillMarkdown } = await import('@/core/agentSkillTemplate')
  await navigator.clipboard?.writeText(getAgentSkillMarkdown())
  store.showToast('已复制 AI Skill 规范，发给任意 AI 即可按格式生成路书')
}
async function downloadSkill() {
  const { AGENT_SKILL_FILENAME, getAgentSkillMarkdown } = await import('@/core/agentSkillTemplate')
  const url = URL.createObjectURL(new Blob([getAgentSkillMarkdown()], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = AGENT_SKILL_FILENAME; a.click(); URL.revokeObjectURL(url)
  store.showToast(`已导出 ${AGENT_SKILL_FILENAME}`)
}
async function submit() { const v = draft.value.trim(); if (!v) return; draft.value = ''; await store.sendAiPrompt(v) }
watch(() => store.state.chatMessages.length, async () => { await nextTick(); if (scrollBox.value) scrollBox.value.scrollTop = scrollBox.value.scrollHeight })
</script>
<style scoped>
.ai-panel{display:flex;flex-direction:column;height:100%;gap:10px}
.ai-header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ai-title{font-size:15px;font-weight:700}
.ai-sub{font-size:11px;color:var(--text-muted);margin-top:2px}
.skill-card{padding:9px 11px;border-radius:14px;background:rgba(168,85,247,.12);border:1px solid rgba(192,132,252,.3);display:flex;flex-direction:column;gap:7px}
.skill-desc{font-size:11.5px;line-height:1.45;color:var(--text-secondary)}
.skill-desc strong{color:var(--text-primary)}
.skill-btns,.quick-prompts{display:flex;flex-wrap:wrap;gap:6px}
.chip-btn{padding:5px 10px;border-radius:999px;font-size:11.5px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);cursor:pointer;transition:all .16s ease}
.chip-btn:hover{color:var(--text-primary);border-color:var(--gta-gps)}
.chip-btn.primary{background:rgba(168,85,247,.26);border-color:rgba(192,132,252,.48);color:var(--text-primary);font-weight:600}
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
