<template>
  <transition name="guide-pop">
    <aside v-if="store.showOnboarding.value" class="guide-dock liquid-glass-elevated" aria-label="新手演示引导">
      <div class="guide-head">
        <div class="step-dots" role="tablist" aria-label="引导步骤">
          <button
            v-for="(s, idx) in STEPS"
            :key="s.id"
            type="button"
            class="step-dot"
            :class="{ active: step === idx, done: step > idx }"
            :aria-selected="step === idx"
            @click="store.setOnboardingStep(idx)"
          >
            <span class="dot-num mono">{{ idx + 1 }}</span>
            <span class="dot-label">{{ s.short }}</span>
          </button>
        </div>

        <button type="button" class="skip-btn" @click="emit('enter-real-map', 'skip')">
          跳过，直接去真实地图
        </button>
      </div>

      <!-- Step 1: 地图打卡与路线优化 -->
      <div v-if="step === 0" class="guide-body">
        <div class="guide-copy">
          <h4>1/4 · 先在洛圣都演示地图练练手</h4>
          <p>点击地图上的任意图标即可「打卡点亮」，或点一下「⚡ 优化路线」体验自动顺路排线（完成后会自动进入下一步）。</p>
        </div>
        <div class="guide-actions">
          <button type="button" class="liquid-pill primary" @click="tryOptimize">⚡ 试一次路线优化</button>
          <button type="button" class="liquid-btn" @click="store.setOnboardingStep(1)">下一步 →</button>
        </div>
      </div>

      <!-- Step 2: 站点 -> 日程 -> 地点 表单模型 -->
      <div v-else-if="step === 1" class="guide-body">
        <div class="guide-copy">
          <h4>2/4 · 表单输入：三层行程结构</h4>
          <div class="model-chain" aria-label="站点到日程再到地点的三层结构">
            <span class="chain-node">
              <strong>站点</strong>
              <small>城市 / 省级大区</small>
            </span>
            <span class="chain-arrow">→</span>
            <span class="chain-node">
              <strong>日程</strong>
              <small>Day 1 · Day 2</small>
            </span>
            <span class="chain-arrow">→</span>
            <span class="chain-node">
              <strong>地点</strong>
              <small>时间 / 锚点 / 坐标</small>
            </span>
          </div>
          <p>用表单逐步搭建行程：先建城市或大区站点，再在每一天里添加打卡地点并设定时间与起终点。</p>
        </div>
        <div class="guide-actions">
          <button type="button" class="liquid-btn accent" @click="emit('open-city-switch')">＋ 试试新增站点</button>
          <button type="button" class="liquid-btn" @click="emit('open-add-waypoint')">＋ 试试地点表单</button>
          <button type="button" class="liquid-pill primary" @click="store.setOnboardingStep(2)">下一步 →</button>
        </div>
      </div>

      <!-- Step 3: Markdown 路书 & AI Skill -->
      <div v-else-if="step === 2" class="guide-body">
        <div class="guide-copy">
          <h4>3/4 · 批量输入：Markdown 路书 &amp; AI Skill</h4>
          <p>不想逐个填表？可一键下载内置 <strong>AI Skill</strong> 交给 ChatGPT / Claude / DeepSeek 生成标准路书，或自己编写 <code>.md</code> 粘贴导入，自动建好全套站点与日程。</p>
        </div>
        <div class="guide-actions">
          <button type="button" class="liquid-btn accent" @click="emit('open-markdown')">📄 打开 MD / Skill 面板</button>
          <button type="button" class="liquid-pill primary" @click="store.setOnboardingStep(3)">下一步 →</button>
        </div>
      </div>

      <!-- Step 4: 进入高德真实地图 -->
      <div v-else class="guide-body">
        <div class="guide-copy">
          <h4>4/4 · 切入真实高德地图，开始你的行程</h4>
          <p>
            选一种顺手的方式立即出发：
            <span class="channel-tag" :class="channelTagClass">{{ channelLabel }}</span>
          </p>
        </div>
        <div class="guide-actions">
          <button type="button" class="liquid-pill primary" @click="emit('enter-real-map', 'city')">🗺 真实地图 · 新建站点</button>
          <button type="button" class="liquid-btn accent" @click="emit('enter-real-map', 'markdown')">📄 真实地图 · 导入 MD</button>
        </div>
      </div>
    </aside>
  </transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{
  (e: 'open-city-switch'): void
  (e: 'open-add-waypoint'): void
  (e: 'open-markdown'): void
  (e: 'enter-real-map', target: 'city' | 'markdown' | 'skip'): void
}>()

const store = useTripStore()
const step = computed(() => store.state.onboardingStep)

const STEPS = [
  { id: 'play', short: '打卡排线' },
  { id: 'form', short: '表单模型' },
  { id: 'md', short: 'MD / Skill' },
  { id: 'go', short: '真实地图' }
] as const

const channelTagClass = computed(() => {
  const mode = store.amapAuth.value.mode
  return mode === 'byok' ? 'ok' : mode === 'proxy' ? 'proxy' : 'warn'
})

const channelLabel = computed(() => {
  const mode = store.amapAuth.value.mode
  if (mode === 'byok') return '已就绪 · 个人高德 Key'
  if (mode === 'proxy') return '免 Key 体验 · 公共代理已就绪'
  return '需先在设置填入高德 Key'
})

function tryOptimize() {
  store.optimizeCurrentDay()
}
</script>

<style scoped>
.guide-dock{
  position:fixed;
  left:50%;
  bottom:22px;
  transform:translateX(-50%);
  z-index:48;
  width:min(680px, calc(100vw - 32px));
  padding:12px 15px;
  border-radius:20px;
  display:flex;
  flex-direction:column;
  gap:10px;
  pointer-events:auto;
  box-shadow:0 16px 42px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.18);
}
.guide-head{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:10px;
  flex-wrap:wrap;
}
.step-dots{
  display:flex;
  align-items:center;
  gap:6px;
  flex-wrap:wrap;
}
.step-dot{
  display:inline-flex;
  align-items:center;
  gap:5px;
  padding:4px 9px;
  border-radius:999px;
  border:1px solid var(--divider);
  background:var(--badge-bg);
  color:var(--text-secondary);
  font-size:11.5px;
  font-weight:600;
  cursor:pointer;
  transition:all .16s ease;
}
.step-dot:hover{border-color:var(--glass-border);color:var(--text-primary)}
.step-dot.active{
  border-color:rgba(192,132,252,.6);
  background:rgba(168,85,247,.24);
  color:var(--text-primary);
}
.step-dot.done{
  border-color:rgba(52,211,153,.4);
  color:#34D399;
}
:global([data-theme="light"]) .step-dot.done{color:#059669}
.dot-num{
  width:16px;
  height:16px;
  border-radius:999px;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  font-size:10.5px;
  font-weight:800;
  background:rgba(255,255,255,.12);
}
.step-dot.active .dot-num{background:var(--gta-gps);color:#fff}
.skip-btn{
  border:none;
  background:transparent;
  color:var(--text-secondary);
  font-size:12px;
  font-weight:600;
  cursor:pointer;
  padding:4px 6px;
  border-radius:8px;
  transition:color .15s, background .15s;
}
.skip-btn:hover{color:var(--text-primary);background:var(--badge-bg)}

.guide-body{
  display:flex;
  align-items:flex-end;
  justify-content:space-between;
  gap:14px;
  flex-wrap:wrap;
}
.guide-copy{
  flex:1 1 320px;
  min-width:0;
  display:flex;
  flex-direction:column;
  gap:6px;
}
.guide-copy h4{
  margin:0;
  font-size:14px;
  font-weight:800;
  color:var(--text-primary);
  letter-spacing:.2px;
}
.guide-copy p{
  margin:0;
  font-size:12.5px;
  line-height:1.55;
  color:var(--text-secondary);
}
.guide-copy code{
  padding:1px 5px;
  border-radius:6px;
  background:var(--badge-bg);
  border:1px solid var(--divider);
  font-size:11.5px;
  color:var(--text-primary);
}
.model-chain{
  display:flex;
  align-items:center;
  gap:6px;
  flex-wrap:wrap;
  margin:2px 0;
}
.chain-node{
  display:inline-flex;
  align-items:baseline;
  gap:5px;
  padding:4px 9px;
  border-radius:10px;
  background:rgba(168,85,247,.14);
  border:1px solid rgba(192,132,252,.35);
}
.chain-node strong{font-size:12px;color:var(--text-primary)}
.chain-node small{font-size:10.5px;color:var(--text-secondary)}
.chain-arrow{font-size:12px;font-weight:800;color:#C084FC}

.channel-tag{
  display:inline-block;
  margin-left:4px;
  padding:1px 8px;
  border-radius:999px;
  font-size:11px;
  font-weight:700;
}
.channel-tag.ok{background:rgba(16,185,129,.18);color:#34D399}
.channel-tag.proxy{background:rgba(168,85,247,.2);color:#D8B4FE}
.channel-tag.warn{background:rgba(245,158,11,.18);color:#FBBF24}
:global([data-theme="light"]) .channel-tag.proxy{color:#7E22CE}
:global([data-theme="light"]) .channel-tag.warn{color:#B45309}

.guide-actions{
  display:flex;
  align-items:center;
  gap:8px;
  flex-wrap:wrap;
  flex-shrink:0;
}
.guide-actions .liquid-btn,
.guide-actions .liquid-pill{
  font-size:12px;
  padding:7px 12px;
}

.guide-pop-enter-active,.guide-pop-leave-active{transition:all .24s cubic-bezier(.22,1,.36,1)}
.guide-pop-enter-from,.guide-pop-leave-to{opacity:0;transform:translate(-50%, 14px) scale(.98)}

@media (max-width: 860px){
  .guide-dock{
    top:64px;
    bottom:auto;
    width:calc(100vw - 20px);
    padding:10px 12px;
    border-radius:16px;
  }
  .dot-label{display:none}
  .guide-copy h4{font-size:13px}
  .guide-copy p{font-size:12px}
  .guide-actions{width:100%}
  .guide-actions .liquid-btn,
  .guide-actions .liquid-pill{flex:1 1 auto;justify-content:center}
  .guide-pop-enter-from,.guide-pop-leave-to{opacity:0;transform:translate(-50%, -10px) scale(.98)}
}
</style>
