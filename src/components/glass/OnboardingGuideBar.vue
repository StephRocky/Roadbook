<template>
  <transition name="tour-fade">
    <div v-if="store.showOnboarding.value" class="tour-root" role="dialog" aria-modal="false" aria-label="新手功能位置引导">
      <!-- 视觉层：带平滑圆角挖孔的强聚焦暗色遮罩 -->
      <svg class="tour-mask-svg" :viewBox="`0 0 ${vw} ${vh}`" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <mask :id="maskId">
            <rect x="0" y="0" :width="vw" :height="vh" fill="white" />
            <rect
              v-if="hole"
              :x="hole.x"
              :y="hole.y"
              :width="hole.w"
              :height="hole.h"
              :rx="hole.r"
              :ry="hole.r"
              fill="black"
            />
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          :width="vw"
          :height="vh"
          fill="rgba(5, 8, 14, 0.72)"
          :mask="`url(#${maskId})`"
        />
      </svg>

      <!-- 交互层：四周透明拦截面板，确保仅高亮挖孔区域与气泡卡片可交互 -->
      <template v-if="hole">
        <div class="tour-blocker" :style="{ top: '0px', left: '0px', right: '0px', height: `${Math.max(0, hole.y)}px` }" />
        <div class="tour-blocker" :style="{ top: `${hole.y + hole.h}px`, left: '0px', right: '0px', bottom: '0px' }" />
        <div class="tour-blocker" :style="{ top: `${hole.y}px`, left: '0px', width: `${Math.max(0, hole.x)}px`, height: `${hole.h}px` }" />
        <div class="tour-blocker" :style="{ top: `${hole.y}px`, left: `${hole.x + hole.w}px`, right: '0px', height: `${hole.h}px` }" />

        <!-- 目标高亮脉冲框（穿透点击，不阻挡真实按钮） -->
        <div
          class="tour-ring"
          :style="{
            top: `${hole.y}px`,
            left: `${hole.x}px`,
            width: `${hole.w}px`,
            height: `${hole.h}px`,
            borderRadius: `${hole.r}px`
          }"
        />
      </template>
      <div v-else class="tour-blocker full" />

      <!-- 指向真实入口的 Liquid Glass 气泡卡片 -->
      <aside
        ref="popoverRef"
        class="tour-popover liquid-glass-elevated"
        :class="`pos-${popoverLayout.placement}`"
        :style="{ left: `${popoverLayout.left}px`, top: `${popoverLayout.top}px` }"
      >
        <span
          v-if="hole && popoverLayout.placement !== 'center'"
          class="tour-arrow"
          :style="popoverLayout.arrowStyle"
          aria-hidden="true"
        />

        <div class="tour-head">
          <div class="tour-progress" role="tablist" aria-label="引导步骤">
            <button
              v-for="(s, idx) in STEPS"
              :key="s.id"
              type="button"
              class="step-chip"
              :class="{ active: step === idx, done: step > idx }"
              :aria-selected="step === idx"
              :title="`${idx + 1}. ${s.short}`"
              @click="store.setOnboardingStep(idx)"
            >
              <span class="mono">{{ idx + 1 }}</span>
            </button>
            <span class="step-counter mono">{{ step + 1 }}/{{ STEPS.length }}</span>
          </div>

          <button type="button" class="skip-btn" @click="emit('enter-real-map', 'skip')">
            跳过引导
          </button>
        </div>

        <div class="tour-body">
          <div class="tour-badge">{{ currentStep.badge }}</div>
          <h4>{{ currentStep.title }}</h4>
          <p>{{ currentStep.desc }}</p>

          <div v-if="step === 1" class="model-chain" aria-label="站点到日程再到地点的三层结构">
            <span class="chain-node"><strong>站点</strong><small>市 / 省</small></span>
            <span class="chain-arrow">→</span>
            <span class="chain-node"><strong>日程</strong><small>Day 1 · 2</small></span>
            <span class="chain-arrow">→</span>
            <span class="chain-node"><strong>地点</strong><small>时间 / 锚点</small></span>
          </div>

          <div v-if="step === STEPS.length - 1" class="channel-row">
            <span class="channel-tag" :class="channelTagClass">{{ channelLabel }}</span>
          </div>

          <div class="tour-hint">{{ currentStep.hint }}</div>
        </div>

        <div class="tour-foot">
          <button
            v-if="step > 0"
            type="button"
            class="liquid-btn sm"
            @click="store.setOnboardingStep(step - 1)"
          >
            ← 上一步
          </button>
          <span v-else class="foot-spacer" />

          <div class="foot-right">
            <button
              v-if="step < STEPS.length - 1"
              type="button"
              class="liquid-pill primary sm"
              @click="store.setOnboardingStep(step + 1)"
            >
              下一步 →
            </button>
            <button
              v-else
              type="button"
              class="liquid-pill primary sm"
              @click="emit('enter-real-map', 'city')"
            >
              🗺 进入真实地图
            </button>
          </div>
        </div>
      </aside>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{
  (e: 'enter-real-map', target: 'city' | 'markdown' | 'skip'): void
}>()

interface TourStepDef {
  id: string
  short: string
  badge: string
  title: string
  desc: string
  hint: string
  selector: string
  fallbackSelector?: string
  padding: number
  radius: number
  preferDesktop: 'bottom' | 'top' | 'right' | 'left'
  preferMobile: 'bottom' | 'top'
}

const STEPS: TourStepDef[] = [
  {
    id: 'optimize',
    short: '路线优化',
    badge: '入口 1 · 排线与打卡',
    title: '「⚡ 优化路线」在这里',
    desc: '设好起终点与时间约束后，点这个高亮按钮即可按顺路原则重排并绘制紫色 GPS 路线。平时直接点地图上的任意图标即可「打卡点亮」。',
    hint: '💡 可直接点击高亮按钮试一次排线，或点「下一步」',
    selector: '[data-tour="optimize"]',
    padding: 7,
    radius: 999,
    preferDesktop: 'bottom',
    preferMobile: 'top'
  },
  {
    id: 'stops',
    short: '站点日程',
    badge: '入口 2 · 站点 → 日程',
    title: '从这里新增城市 / 省级站点',
    desc: '点高亮的「添加站点」可新建城市或省级大区；选中站点后，日程栏末尾的「+」按钮可随时增减 Day 1、Day 2 等多日安排。',
    hint: '💡 点高亮按钮可立即预览新建站点弹窗',
    selector: '[data-tour="add-stop"]',
    fallbackSelector: '[data-tour="stop-tabs"]',
    padding: 7,
    radius: 999,
    preferDesktop: 'bottom',
    preferMobile: 'bottom'
  },
  {
    id: 'quick-add',
    short: '添加地点',
    badge: '入口 3 · 搜索添加地点',
    title: '在这个搜索框添加行程地点',
    desc: '输入地点名回车即可搜索候选并加入当日行程。添加后，点击地图上的任意标点即可修改时间约束、设为起终点或更换图标。',
    hint: '💡 试试在输入框里敲一个地名并回车',
    selector: '[data-tour="quick-add"]',
    padding: 8,
    radius: 16,
    preferDesktop: 'right',
    preferMobile: 'top'
  },
  {
    id: 'markdown',
    short: 'MD / Skill',
    badge: '入口 4 · 批量路书导入',
    title: 'Markdown 路书 & AI Skill 入口',
    desc: '不想逐个填表？点这里打开导入/导出面板，可一键下载内置 AI Skill 交给大模型生成标准路书，或直接粘贴 .md 批量建好全套行程。',
    hint: '💡 点高亮按钮可直接查看 MD / Skill 面板',
    selector: '[data-tour="markdown"]',
    padding: 7,
    radius: 999,
    preferDesktop: 'bottom',
    preferMobile: 'bottom'
  },
  {
    id: 'settings',
    short: '设置与真实地图',
    badge: '入口 5 · 真实高德地图',
    title: '「⚙ 设置」与真实地图开关',
    desc: '在这里切换「离线模拟 / 真实高德地图」、配置高德或 DeepSeek Key、切换明暗主题，或随时点击「重看演示引导」。',
    hint: '💡 点击下方按钮可直接切入真实高德地图开始规划',
    selector: '[data-tour="settings"]',
    padding: 7,
    radius: 999,
    preferDesktop: 'bottom',
    preferMobile: 'bottom'
  }
]

const store = useTripStore()
const step = computed(() => Math.max(0, Math.min(STEPS.length - 1, store.state.onboardingStep)))
const currentStep = computed(() => STEPS[step.value])
const maskId = `tour-mask-${Math.random().toString(36).slice(2, 8)}`

const vw = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)
const vh = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const hole = ref<{ x: number; y: number; w: number; h: number; r: number } | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const popSize = ref({ w: 332, h: 220 })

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

function findTargetElement(def: TourStepDef): HTMLElement | null {
  const candidates = [def.selector, def.fallbackSelector].filter(Boolean) as string[]
  for (const sel of candidates) {
    const el = document.querySelector<HTMLElement>(sel)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) return el
  }
  return null
}

function measure() {
  vw.value = window.innerWidth
  vh.value = window.innerHeight
  if (!store.showOnboarding.value) {
    hole.value = null
    return
  }
  const def = currentStep.value
  const el = findTargetElement(def)
  if (!el) {
    hole.value = null
  } else {
    const rect = el.getBoundingClientRect()
    const pad = def.padding
    const x = Math.max(4, rect.left - pad)
    const y = Math.max(4, rect.top - pad)
    const w = Math.min(vw.value - x - 4, rect.width + pad * 2)
    const h = Math.min(vh.value - y - 4, rect.height + pad * 2)
    const r = Math.min(def.radius, Math.round(Math.min(w, h) / 2))
    hole.value = { x, y, w, h, r }
  }
  if (popoverRef.value) {
    const pr = popoverRef.value.getBoundingClientRect()
    if (pr.width > 0 && pr.height > 0) {
      popSize.value = { w: pr.width, h: pr.height }
    }
  }
}

let trackRaf = 0
let trackEndAt = 0
function startTrackingWindow(durationMs = 460) {
  trackEndAt = performance.now() + durationMs
  if (trackRaf) return
  const tick = () => {
    measure()
    if (performance.now() < trackEndAt && store.showOnboarding.value) {
      trackRaf = requestAnimationFrame(tick)
    } else {
      trackRaf = 0
    }
  }
  trackRaf = requestAnimationFrame(tick)
}

const popoverLayout = computed(() => {
  const margin = 12
  const gap = 14
  const pw = Math.min(popSize.value.w || 332, vw.value - margin * 2)
  const ph = popSize.value.h || 220
  const h = hole.value

  if (!h) {
    return {
      placement: 'center' as const,
      left: Math.round((vw.value - pw) / 2),
      top: Math.round((vh.value - ph) / 2),
      arrowStyle: {}
    }
  }

  const isMobile = vw.value <= 860
  const preferred = isMobile ? currentStep.value.preferMobile : currentStep.value.preferDesktop
  const order: Array<'bottom' | 'top' | 'right' | 'left'> =
    preferred === 'right'
      ? ['right', 'top', 'bottom', 'left']
      : preferred === 'top'
        ? ['top', 'bottom', 'right', 'left']
        : preferred === 'left'
          ? ['left', 'bottom', 'top', 'right']
          : ['bottom', 'top', 'right', 'left']

  const space = {
    bottom: vh.value - (h.y + h.h) - margin,
    top: h.y - margin,
    right: vw.value - (h.x + h.w) - margin,
    left: h.x - margin
  }

  let placement = order.find(p => (p === 'bottom' || p === 'top' ? space[p] >= ph + gap : space[p] >= pw + gap))
  if (!placement) {
    // 若各方向都偏紧，挑选垂直可用空间更大的一侧
    placement = space.bottom >= space.top ? 'bottom' : 'top'
  }

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val))
  const targetCx = h.x + h.w / 2
  const targetCy = h.y + h.h / 2

  let left = 0
  let top = 0
  const arrowStyle: Record<string, string> = {}

  if (placement === 'bottom') {
    top = clamp(h.y + h.h + gap, margin, vh.value - ph - margin)
    left = clamp(targetCx - pw / 2, margin, vw.value - pw - margin)
    arrowStyle.left = `${Math.round(clamp(targetCx - left, 22, pw - 22))}px`
  } else if (placement === 'top') {
    top = clamp(h.y - ph - gap, margin, vh.value - ph - margin)
    left = clamp(targetCx - pw / 2, margin, vw.value - pw - margin)
    arrowStyle.left = `${Math.round(clamp(targetCx - left, 22, pw - 22))}px`
  } else if (placement === 'right') {
    left = clamp(h.x + h.w + gap, margin, vw.value - pw - margin)
    top = clamp(targetCy - ph / 2, margin, vh.value - ph - margin)
    arrowStyle.top = `${Math.round(clamp(targetCy - top, 22, ph - 22))}px`
  } else {
    left = clamp(h.x - pw - gap, margin, vw.value - pw - margin)
    top = clamp(targetCy - ph / 2, margin, vh.value - ph - margin)
    arrowStyle.top = `${Math.round(clamp(targetCy - top, 22, ph - 22))}px`
  }

  return {
    placement,
    left: Math.round(left),
    top: Math.round(top),
    arrowStyle
  }
})

function onKeydown(e: KeyboardEvent) {
  if (!store.showOnboarding.value) return
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (e.key === 'ArrowRight' && step.value < STEPS.length - 1) {
    e.preventDefault()
    store.setOnboardingStep(step.value + 1)
  } else if (e.key === 'ArrowLeft' && step.value > 0) {
    e.preventDefault()
    store.setOnboardingStep(step.value - 1)
  }
}

const onViewportChange = () => measure()

watch(
  () => [store.showOnboarding.value, step.value] as const,
  async ([active]) => {
    if (!active) {
      hole.value = null
      return
    }
    await nextTick()
    // 持续追踪 ~480ms 以平滑跟随异步视图挂载及移动端抽屉展开/收起动画
    startTrackingWindow(480)
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
  window.addEventListener('keydown', onKeydown)
  nextTick(() => startTrackingWindow(600))
})

onBeforeUnmount(() => {
  if (trackRaf) cancelAnimationFrame(trackRaf)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.tour-root{
  position:fixed;
  inset:0;
  z-index:65;
  pointer-events:none;
}
.tour-mask-svg{
  position:fixed;
  inset:0;
  width:100%;
  height:100%;
  pointer-events:none;
}
.tour-blocker{
  position:fixed;
  background:transparent;
  pointer-events:auto;
}
.tour-blocker.full{
  inset:0;
}
.tour-ring{
  position:fixed;
  pointer-events:none;
  border:2px solid var(--gta-gps);
  box-shadow:0 0 0 4px rgba(168,85,247,.28), 0 0 28px rgba(168,85,247,.55);
  animation:tour-glow 1.8s ease-in-out infinite;
  transition:top .18s cubic-bezier(.22,1,.36,1), left .18s cubic-bezier(.22,1,.36,1), width .18s cubic-bezier(.22,1,.36,1), height .18s cubic-bezier(.22,1,.36,1), border-radius .18s ease;
}
@keyframes tour-glow{
  0%,100%{box-shadow:0 0 0 4px rgba(168,85,247,.26), 0 0 24px rgba(168,85,247,.48)}
  50%{box-shadow:0 0 0 7px rgba(192,132,252,.36), 0 0 34px rgba(168,85,247,.72)}
}

.tour-popover{
  position:fixed;
  width:min(340px, calc(100vw - 24px));
  padding:14px 16px;
  border-radius:20px;
  pointer-events:auto;
  display:flex;
  flex-direction:column;
  gap:10px;
  box-shadow:0 20px 52px rgba(0,0,0,.52), inset 0 1px 0 var(--glass-specular);
  transition:top .2s cubic-bezier(.22,1,.36,1), left .2s cubic-bezier(.22,1,.36,1);
}

.tour-arrow{
  position:absolute;
  width:12px;
  height:12px;
  background:var(--glass-bg-elevated);
  border:1px solid var(--glass-border);
  transform:translate(-50%, -50%) rotate(45deg);
  pointer-events:none;
}
.pos-bottom .tour-arrow{
  top:0;
  border-right:none;
  border-bottom:none;
}
.pos-top .tour-arrow{
  bottom:-12px;
  border-left:none;
  border-top:none;
}
.pos-right .tour-arrow{
  left:0;
  border-top:none;
  border-right:none;
}
.pos-left .tour-arrow{
  right:-12px;
  border-bottom:none;
  border-left:none;
}

.tour-head{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
}
.tour-progress{
  display:flex;
  align-items:center;
  gap:5px;
}
.step-chip{
  width:22px;
  height:22px;
  border-radius:999px;
  border:1px solid var(--divider);
  background:var(--badge-bg);
  color:var(--text-secondary);
  font-size:11px;
  font-weight:700;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  cursor:pointer;
  transition:all .16s ease;
}
.step-chip:hover{border-color:var(--glass-border);color:var(--text-primary)}
.step-chip.active{
  background:var(--gta-gps);
  border-color:rgba(233,213,255,.55);
  color:#fff;
  box-shadow:0 0 12px rgba(168,85,247,.5);
}
.step-chip.done{
  border-color:rgba(52,211,153,.45);
  color:var(--tag-done-text);
  background:rgba(16,185,129,.14);
}
.step-counter{
  margin-left:4px;
  font-size:11px;
  color:var(--text-muted);
}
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

.tour-body{
  display:flex;
  flex-direction:column;
  gap:6px;
}
.tour-badge{
  align-self:flex-start;
  font-size:11px;
  font-weight:700;
  padding:2px 8px;
  border-radius:999px;
  background:var(--accent-chip-bg);
  color:var(--accent-chip-text);
}
.tour-body h4{
  margin:0;
  font-size:15px;
  font-weight:800;
  color:var(--text-primary);
  letter-spacing:.2px;
}
.tour-body p{
  margin:0;
  font-size:12.5px;
  line-height:1.58;
  color:var(--text-secondary);
}
.tour-hint{
  margin-top:2px;
  font-size:11.5px;
  color:var(--accent-text);
  line-height:1.45;
}

.model-chain{
  display:flex;
  align-items:center;
  gap:5px;
  flex-wrap:wrap;
  margin-top:2px;
}
.chain-node{
  display:inline-flex;
  align-items:baseline;
  gap:4px;
  padding:3px 8px;
  border-radius:9px;
  background:rgba(168,85,247,.14);
  border:1px solid rgba(192,132,252,.35);
}
.chain-node strong{font-size:11.5px;color:var(--text-primary)}
.chain-node small{font-size:10px;color:var(--text-secondary)}
.chain-arrow{font-size:11px;font-weight:800;color:#C084FC}

.channel-row{margin-top:2px}
.channel-tag{
  display:inline-block;
  padding:2px 9px;
  border-radius:999px;
  font-size:11px;
  font-weight:700;
}
.channel-tag.ok{background:rgba(16,185,129,.18);color:var(--tag-done-text)}
.channel-tag.proxy{background:var(--accent-chip-bg);color:var(--accent-text)}
.channel-tag.warn{background:rgba(245,158,11,.18);color:var(--warn-text)}

.tour-foot{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:8px;
  padding-top:4px;
  border-top:1px solid var(--divider);
}
.foot-spacer{flex:1}
.foot-right{display:flex;align-items:center;gap:8px}
.tour-foot .sm{font-size:12px;padding:6px 12px}

.tour-fade-enter-active,.tour-fade-leave-active{transition:opacity .22s ease}
.tour-fade-enter-from,.tour-fade-leave-to{opacity:0}
</style>
