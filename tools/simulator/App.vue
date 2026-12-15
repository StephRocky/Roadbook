<template>
  <Console role="sim" title="模拟中心" @loaded="data=$event" v-slot="{run,busy}">
    <div class="row">
      <button class="primary" :disabled="busy" @click="run()">刷新交易与收件箱</button>
      <button @click="run({action:'fault'})">{{ data?.fault?'恢复投递':'模拟邮件故障' }}</button>
      <button v-for="n in [1,11,60*24*31]" :key="n" @click="run({action:'advance',ms:String(n*60000)})">推进 {{ n }} 分钟</button>
    </div>
    <p>时间 {{ new Date(data?.now||Date.now()).toLocaleString() }} · 仅影响本机测试库，不会发信或扣款。请只用测试地址。</p>
    <div class="grid" v-if="data">
      <div>
        <section>
          <h2>模拟收件箱</h2>
          <p v-if="!data.inbox.length">暂无邮件。在支持页发送验证码后点刷新。</p>
          <article v-for="(m,i) in data.inbox" :key="i">
            <strong>{{ m.subject }}　{{ m.to }}</strong>
            <p>{{ m.text }}</p>
            <img v-if="m.attachment" :src="'data:image/svg+xml,'+encodeURIComponent(m.attachment)" alt="随信纪念卡">
          </article>
        </section>
      </div>
      <div>
        <section>
          <h2>平台交易</h2>
          <p v-if="!data.transactions.length">支持页创建订单后可在此模拟支付。</p>
          <article v-for="t in data.transactions" :key="t.id" :class="{selected:t.id===current}">
            <strong>{{ t.channel }}　{{ yuan(t.amount) }}　{{ t.status }} · 已退 {{ yuan(t.refund) }}</strong>
            <p>订单 {{ t.id }}<br>流水 {{ t.ref }}</p>
            <div class="row">
              <button v-for="(label,action) in actions" :key="action" :disabled="busy" @click="run({action,key:t.id})">{{ label }}</button>
            </div>
          </article>
        </section>
        <section>
          <h2>测试资格与重置</h2>
          <form class="row" @submit.prevent="run({action:'seed',email})"><input v-model="email" type="email" placeholder="测试邮箱" required><button>生成待领资格</button></form>
          <p>重置将删除全部本机模拟订单、邮箱和审计。已签发的离线授权需在对应浏览器退出。</p>
          <button class="danger" @click="reset(run)">重置本地测试库</button>
        </section>
      </div>
    </div>
  </Console>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import Console from '../../packages/gifts/Console.vue'
import { yuan } from '../../packages/gifts/contract'
import type { Sandbox } from './provider'
const data=ref<Awaited<ReturnType<Sandbox['snapshot']>>>()
const email=ref(''),current=location.hash.slice(1)
const actions={paid:'支付成功',failed:'失败',cancelled:'取消',delayed:'延迟 15 秒',repeat:'重复通知',partial:'退一半',full:'全额退款',manual:'已付待人工匹配',conflict:'金额冲突'}
function reset(run:(body:Record<string,string>)=>void){
  if(prompt('输入 RESET LOCAL 确认清空本机测试库')==='RESET LOCAL')run({action:'reset',confirm:'RESET LOCAL'})
}
</script>
<style scoped>
article{padding:16px 0;border-top:1px solid #e1e8e6}
img{max-width:280px;width:100%}
.selected{border-left:4px solid #167162;padding-left:12px}
</style>
