<template>
  <aside class="tour" @keydown.esc="open = false">
    <button class="guide liquid-glass" :aria-expanded="open" @click="open = !open">
      <Glyph name="guide" :size="17" />新手指引 <small>{{ step + 1 }}/{{ steps.length }}</small>
    </button>
    <div v-if="open" class="lesson liquid-glass-elevated">
      <div class="steps">
        <button v-for="([title],i) of steps" :key="i" :title="title" :aria-pressed="step === i" @click="go(i)">{{ i+1 }}</button>
        <button class="skip" @click="$emit('enter-real-map','skip')">跳过引导</button>
      </div>
      <h3>{{ steps[step][0] }}</h3>
      <p>{{ steps[step][1] }}</p>
      <div class="steps">
        <button v-if="step" class="liquid-btn" @click="go(step - 1)">上一步</button>
        <button v-if="step < steps.length - 1" class="liquid-pill primary" @click="go(step + 1)">下一步</button>
        <button v-else class="liquid-pill primary" @click="$emit('enter-real-map','city')">{{ store.hasAmapAvailable.value ? '进入真实地图' : '配置高德地图' }}</button>
      </div>
    </div>
  </aside>
</template>
<script setup lang="ts">
import { computed, toRef, watch } from 'vue'
import Glyph from '@/components/Glyph.vue'
import { useTripStore } from '@/core/store'
defineEmits<{ 'enter-real-map': [target: 'city' | 'skip'] }>()
const store = useTripStore(), open = toRef(store.state,'guideOpen')
const step = computed(() => store.state.onboardingStep)
const steps = [
  ['优化路线与打卡','设好起点、终点和时间后，点「优化路线」重新排序。点击地图标记或列表序号打卡。','optimize'],
  ['规划多站行程','在顶部添加城市或省份。点日期旁的加号，为当前站点增加一天。','add-stop'],
  ['添加行程地点','输入地点名后回车快速添加，或点空搜索框旁的加号，设置时间和起终点。','quick-add'],
  ['导入与分享','在「导入 / 导出」上传 Markdown 或复制 RoadBook Skill。点调色盘搭配主题和图标，三款海报均可免费导出。','markdown'],
  ['前往真实城市','洛圣都是离线演示。切换到高德地图后就能检索真实地点，两种模式分别保存行程。','settings']
]
function go(i: number) { store.setOnboardingStep(i) }
watch([open, step, () => store.activeDay.value?.id], ([show, i], _, cleanup) => {
  if (!show) return
  const target = document.querySelector('[data-tour="' + steps[i][2] + '"]')
  target?.classList.add('highlight')
  cleanup(() => target?.classList.remove('highlight'))
}, {flush:'post', immediate:true})
</script>
<style scoped>
.tour{position:absolute;right:22px;top:88px;z-index:21;display:grid;justify-items:end;gap:9px;pointer-events:none}
.tour>*{pointer-events:auto}
.guide{border-radius:22px;padding:10px 15px;font-size:13px;font-weight:550}
.guide small{color:var(--text-secondary)}
.lesson{width:min(325px,94vw);max-height:calc(100dvh - 120px);overflow:auto;border-radius:20px;padding:18px}
.steps{display:flex;align-items:center;gap:6px}
.steps button[aria-pressed]{width:26px;height:26px;border-radius:50%;font-size:12px;background:var(--badge-bg)}
.steps button[aria-pressed=true]{background:var(--gta-gps);color:var(--bg-canvas)}
.skip{font-size:12px;color:var(--text-secondary)}
.steps button:last-child{margin-left:auto}
h3{margin:16px 0 6px;font-size:18px}
p{margin-bottom:18px;line-height:1.65;color:var(--text-secondary);font-size:14px}
:global(.highlight){outline:2px solid var(--gta-gps);outline-offset:3px;border-radius:16px}
@media(max-width:859px),(max-height:540px){.tour{top:64px;right:10px}.guide{padding:7px 10px;font-size:12px}}
</style>
