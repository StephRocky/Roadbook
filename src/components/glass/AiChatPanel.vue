<template>
  <div class="ai-panel">
    <div class="ai-header">
      <div>
        <div class="ai-title">DeepSeek 战术助手</div>
        <div class="ai-sub mono">
          {{ hasKey ? `${store.state.settings.deepseekModel} · LIVE` : '演示模式 · 填入 Key 解锁完整能力' }}
        </div>
      </div>
      <button v-if="closable" class="liquid-btn" @click="$emit('close')">收起</button>
    </div>

    <div class="quick-prompts">
      <button
        v-for="p in quickPrompts"
        :key="p"
        class="chip-btn"
        :disabled="store.state.aiLoading"
        @click="send(p)"
      >
        {{ p }}
      </button>
    </div>

    <div ref="scrollBox" class="chat-feed">
      <div
        v-for="msg in store.state.chatMessages"
        :key="msg.id"
        class="msg-row"
        :class="msg.role"
      >
        <div class="msg-bubble">
          <div v-if="msg.toolLogs?.length" class="tool-logs">
            <div v-for="(log, i) in msg.toolLogs" :key="i" class="tool-pill mono">
              ⚡ {{ log }}
            </div>
          </div>
          <div class="msg-text">{{ msg.content }}</div>
          <div class="msg-time mono">{{ msg.timestamp }}</div>
        </div>
      </div>
      <div v-if="store.state.aiLoading" class="msg-row assistant">
        <div class="msg-bubble typing">正在调度高德坐标与 DeepSeek 规划引擎…</div>
      </div>
    </div>

    <form class="chat-input-bar" @submit.prevent="handleSubmit">
      <input
        v-model="draft"
        class="liquid-input"
        placeholder="贴一段零散行程，或说“晚上想看夜景”…"
        :disabled="store.state.aiLoading"
      />
      <button
        type="submit"
        class="liquid-pill primary"
        :disabled="store.state.aiLoading || !draft.trim()"
      >
        发送
      </button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useTripStore } from '@/core/store'

defineProps<{ closable?: boolean }>()
defineEmits<{ (e: 'close'): void }>()

const store = useTripStore()
const draft = ref('')
const scrollBox = ref<HTMLElement | null>(null)

const hasKey = computed(() => Boolean(store.state.settings.deepseekApiKey.trim()))

const quickPrompts = [
  '帮我按时空平衡优化今天路线',
  '加一个锦里古街看夜景',
  '加一个玉林路小酒馆 @21:00'
]

async function send(text: string) {
  await store.sendAiPrompt(text)
}

async function handleSubmit() {
  const val = draft.value.trim()
  if (!val) return
  draft.value = ''
  await send(val)
}

watch(
  () => store.state.chatMessages.length,
  async () => {
    await nextTick()
    if (scrollBox.value) {
      scrollBox.value.scrollTop = scrollBox.value.scrollHeight
    }
  }
)
</script>

<style scoped>
.ai-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 12px;
}

.ai-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ai-title {
  font-size: 15px;
  font-weight: 700;
}

.ai-sub {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}

.quick-prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-btn {
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  border: 1px solid var(--divider);
  background: var(--badge-bg);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.16s ease;
}

.chip-btn:hover {
  color: var(--text-primary);
  border-color: var(--gta-gps);
}

.chat-feed {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
}

.msg-row {
  display: flex;
}

.msg-row.user {
  justify-content: flex-end;
}

.msg-bubble {
  max-width: 90%;
  padding: 10px 13px;
  border-radius: 16px;
  font-size: 13px;
  line-height: 1.55;
  white-space: pre-wrap;
  background: var(--badge-bg);
  border: 1px solid var(--divider);
}

.msg-row.user .msg-bubble {
  background: linear-gradient(135deg, rgba(168, 85, 247, 0.34), rgba(124, 58, 237, 0.32));
  border-color: rgba(192, 132, 252, 0.42);
}

.tool-logs {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 8px;
}

.tool-pill {
  font-size: 10.5px;
  padding: 3px 7px;
  border-radius: 8px;
  background: rgba(16, 185, 129, 0.14);
  color: #6EE7B7;
  border: 1px solid rgba(52, 211, 153, 0.25);
}

.msg-time {
  margin-top: 4px;
  font-size: 10px;
  color: var(--text-muted);
  text-align: right;
}

.typing {
  color: var(--text-secondary);
  font-style: italic;
}

.chat-input-bar {
  display: flex;
  gap: 8px;
}
</style>
