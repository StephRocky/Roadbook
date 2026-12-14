<template>
  <details class="support">
    <summary ref="summary">自愿支持 RoadBook <span>仅本地演示</span></summary>
    <div class="content">
      <p>如果这份路书帮到了你，欢迎支持地图检索和网站运行。无论是否支持，规划、打卡和基础海报都能照常使用，检索额度也一样。</p>
      <div class="card">
        <div>
          <b>海岸来信</b>
          <div class="samples" aria-hidden="true">
            <svg v-for="key in samples" :key="key" viewBox="0 0 44 44" v-html="stampBody(key)" />
          </div>
        </div>
        <svg viewBox="0 0 106 76" width="106" aria-hidden="true">
          <rect x="3" y="3" width="100" height="70" rx="3" fill="#ffe8c2" stroke="#fff8e6" stroke-width="6" stroke-dasharray="5 2"/>
          <circle cx="63" cy="33" r="21" fill="#ed774d"/>
          <path d="M6 44L31 24 66 50 100 34V70H6Z" fill="#326468"/>
          <path d="M6 56Q30 44 58 54T100 48V70H6Z" fill="#153f46"/>
          <path d="M23 57h27m-9 6h35" stroke="#ffc28a" stroke-width="2"/>
        </svg>
      </div>
      <template v-if="!hasGifts">
        <p>回礼包含落日海岸主题、20 枚沿途印章和海岸邮笺模板。此处不收款，也不会记录支付信息。</p>
        <button type="button" class="liquid-pill primary" @click="save(true,true)">模拟支持，体验回礼</button>
      </template>
      <template v-else>
        <p role="status">已开启本地体验，未发生付款。外观调整立即生效，保存在本浏览器。</p>
        <button type="button" role="switch" :aria-checked="coast" @click="save(!coast, stamps)">落日海岸主题 <span>{{ coast ? '已开启' : '已关闭' }}</span></button>
        <button type="button" role="switch" :aria-checked="stamps" @click="save(coast, !stamps)">沿途印章图标包 <span>{{ stamps ? '已开启' : '已关闭' }}</span></button>
        <p>在「导出海报」中选择「海岸邮笺」，可预览并下载 PNG。</p>
        <button type="button" class="liquid-btn" @click="reset">结束体验，恢复默认外观</button>
      </template>
      <p v-if="unsaved" role="alert">浏览器无法保存本次调整，刷新后可能恢复原状态。</p>
    </div>
  </details>
</template>
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { coast, stamps, hasGifts, setDemoGifts } from '@/core/support'
import { stampBody } from '@/assets/gta-icons/stamps'
const samples = ['nature','cafe','photo'] as const
const summary = ref<HTMLElement>()
const unsaved = ref(false)
function save(coast:boolean, stamps:boolean) {
  const first = !hasGifts.value
  unsaved.value = !setDemoGifts({coast, stamps})
  if (first) nextTick(() => summary.value?.focus())
}
function reset() {
  unsaved.value = !setDemoGifts(null)
  summary.value?.focus()
}
</script>
<style scoped>
.support{border-block:1px solid var(--divider);font-size:13px;flex:none}
summary{padding:13px 2px;font-weight:650;cursor:pointer}
summary:focus-visible{outline:2px solid var(--gta-gps);outline-offset:-2px}
summary span{float:right;color:var(--accent-text);font-size:12px}
.content{display:grid;gap:12px;padding:0 2px 14px}
p{color:var(--text-secondary);line-height:1.65}
.card{display:flex;align-items:center;justify-content:space-between;padding:16px;border-radius:14px;background:linear-gradient(125deg,#103d48,#26585b);color:#ffe2bc}
.card b{font:600 21px 'Songti SC',serif;letter-spacing:.1em}
.samples{display:flex;gap:5px;margin-top:8px}
.samples svg{width:30px}
button{min-height:42px}
button[role=switch]{justify-content:space-between;border-bottom:1px solid var(--divider)}
[aria-checked=true] span{color:var(--accent-text)}
</style>
