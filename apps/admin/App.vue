<template>
  <Console role="admin" title="作者工作台" @loaded="data=$event" v-slot="{run,busy}">
    <template v-if="data">
      <div class="row">
        <b>{{ data.paused?'已暂停新支持':'接受新支持' }}</b>
        <button @click="ask(data.paused?'恢复':'暂停')">{{ data.paused?'恢复':'暂停' }}新支持</button>
        <button class="primary" @click="ask('赠送')">赠送回礼</button>
        <button @click="csv">导出 CSV</button>
      </div>
      <p>本机模拟 · 按北京时间与交付日统计净额，到账以平台结算为准。赠送单独统计。</p>
      <div class="grid">
        <section v-for="t in data.totals" :key="t.label">
          <h2>{{ t.label }} · {{ t.count }} 笔有效</h2>
          <strong>{{ yuan(t.amount) }}</strong>　已退 {{ yuan(t.refunds) }}
          <p>6 元 / 18 元 / 30 元　{{ t.tiers.join(' / ') }} 笔</p>
        </section>
      </div>
      <section>
        <h2>异常汇总 · {{ data.alerts.length }}</h2>
        <div class="row" v-for="a in data.alerts" :key="a.target+a.kind">
          <b class="danger">{{ a.kind }} × {{ a.count }}</b> {{ time(a.at) }}　{{ a.target }}
          <button @click="ask('处理异常',a.target,a.kind)">记录处理</button>
        </div>
        <p v-if="!data.alerts.length">暂无待处理异常</p>
      </section>
      <section>
        <h2>支持记录 · 已交付 {{ data.delivered }} 笔 · 赠送 {{ data.gifts }} 笔</h2>
        <form class="row" @submit.prevent="run(undefined,query)">
          <input v-model.trim="query" placeholder="订单号、纪念编号、平台流水或完整邮箱" type="search">
          <button class="primary">查询</button><button type="button" @click="query='';run()">全部 / 刷新</button>
        </form>
        <p>查到 {{ data.rows.length }} 条 · 邮箱默认脱敏</p>
        <div class="scroller">
          <table><thead><tr><th>订单 / 平台流水</th><th>纪念编号 / 邮箱</th><th>渠道与状态</th><th>金额 / 退款</th><th>处理</th></tr></thead>
          <tbody><tr v-for="o in data.rows" :key="o.id">
            <td>{{ o.id }}<br>{{ o.ref||time(o.created) }}</td>
            <td>{{ o.card||'—' }}<br>{{ o.address }}</td>
            <td>{{ o.channel==='gift'?(o.claimed?'赠送已领':'赠送待领'):o.channel }} · {{ states[o.state] }}<br>{{ o.note }}</td>
            <td>{{ yuan(o.amount) }} / {{ yuan(o.refund) }}</td>
            <td><div class="row">
              <button v-if="o.channel!=='gift'" @click="ask('重查',o.id)">重查</button>
              <button v-if="!o.ref&&o.channel!=='gift'" @click="ask('人工确认',o.id)">人工确认</button>
              <button v-if="['paid','gift'].includes(o.state)" @click="ask('补交付',o.id)">补交付</button>
              <button @click="ask('投诉',o.id)">投诉</button>
            </div></td>
          </tr></tbody></table>
        </div>
      </section>
      <section>
        <h2>业务邮件 · 已发送 {{ data.jobs.filter(j=>j.sent).length }} / {{ data.jobs.length }}</h2>
        <div class="scroller"><table><thead><tr><th>通知</th><th>关联订单</th><th>发送状态</th><th>操作</th></tr></thead>
          <tbody><tr v-for="j in data.jobs" :key="j.id">
            <td>{{ j.kind }}</td><td>{{ j.target||'邮箱业务' }}</td>
            <td>{{ j.sent?time(j.sent):j.due?'待重试':'重试耗尽' }} · {{ j.attempts }} 次</td>
            <td><button @click="ask('重发邮件',j.id)">重发邮件</button></td>
          </tr></tbody>
        </table></div>
      </section>
      <section>
        <h2>操作审计</h2>
        <div class="scroller"><table><thead><tr><th>时间</th><th>操作</th><th>对象</th><th>原因 / 备注</th><th>结果</th></tr></thead>
          <tbody><tr v-for="(a,i) in data.audit" :key="i"><td>{{ time(a.at) }}</td><td>{{ a.action }}</td><td>{{ a.target }}</td><td>{{ a.reason }}</td><td>{{ a.result }}</td></tr></tbody>
        </table></div>
      </section>
      <dialog ref="dialog">
        <form @submit.prevent="submit(run)">
          <h2>确认{{ action }}</h2><p>{{ key }} {{ kind }}</p>
          <label v-if="action==='赠送'">收件邮箱<input type="email" required v-model.trim="email"></label>
          <label v-if="action==='人工确认'">平台已付流水（会重新核实）<input required v-model.trim="proof"></label>
          <label>原因或赠送备注（勿填个人信息）<input v-model.trim="reason" required maxlength="160"></label>
          <div class="row"><button type="button" @click="dialog?.close()">取消</button><button class="primary" :disabled="busy">确认{{ action }}</button></div>
        </form>
      </dialog>
    </template>
  </Console>
</template>
<script setup lang="ts">
import { ref } from 'vue'
import Console from '../../packages/gifts/Console.vue'
import { states,yuan } from '../../packages/gifts/contract'
import { download } from '../../packages/gifts/client'
import type { dashboard } from '../../workers/support-api/operator'
const data=ref<Awaited<ReturnType<typeof dashboard>>>()
const query=ref(''),action=ref(''),key=ref(''),kind=ref(''),email=ref(''),proof=ref(''),reason=ref('')
const dialog=ref<HTMLDialogElement>()
const time=(ms:number)=>new Date(ms).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})
function ask(name:string,id='',type=''){
  action.value=name;key.value=id;kind.value=type
  reason.value=email.value=proof.value=''
  dialog.value?.showModal()
}
function submit(run:(body:Record<string,string>,query:string)=>void){
  dialog.value?.close()
  run({action:action.value,confirm:action.value,key:key.value,kind:kind.value,email:email.value,proof:proof.value,reason:reason.value},query.value)
}
function csv(){
  if(!data.value)return
  const lines=[['创建时间','订单','流水','纪念编号','渠道','状态','金额（分）','退款（分）'],
    ...data.value.rows.map(o=>[time(o.created),o.id,o.ref,o.card,o.channel,states[o.state],o.amount,o.refund])]
  const quote=(v:unknown)=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
  download(new Blob(['\ufeff'+lines.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv'}),'RoadBook-local.csv')
}
</script>
<style scoped>
strong{font-size:30px}
</style>
