<template>
  <main :class="[skin,{dark}]">
    <header>
      <a class="brand" :href="home">←　RoadBook</a>
      <nav v-if="local">
        <button :aria-pressed="!mine" @click="navigate(false)">{{ account?.grant?'再次支持':'自愿支持' }}</button>
        <button :aria-pressed="mine" @click="navigate(true)">我的支持</button>
      </nav>
    </header>
    <div class="layout">
      <aside>
        <div class="kicker">ROADBOOK　/　旅行纪念系列　 01</div>
        <h1>{{ mine?'我的支持':'一起走得更远' }}</h1>
        <p v-if="!mine">支持用于维护路书和开发新功能。无论是否支持，你都能免费规划、打卡、制作三款海报，检索额度也一样。</p>
        <p v-else>同一个邮箱，带回每一张纪念卡。首次领取和换设备需要联网，激活后可一直离线使用。</p>
        <div class="sample"><CardPrint :card="sample"/><span>样张</span></div>
        <details>
          <summary>荒野公路主题与 20 枚荒野徽章 · 完整预览</summary>
          <div class="map-preview">
            <b>第 1 天</b><span>荒野公路</span>
            <svg viewBox="0 0 240 68" aria-label="金色路线与橄榄绿打卡预览">
              <path d="M0 54 64 28 110 32 204 6 240 29M40 0 74 68M130 0 150 68M185 0 215 68" fill="none" stroke="#9a977348" stroke-width="5"/>
              <path d="M25 44 64 28 110 32 201 7" fill="none" stroke="#ffc456" stroke-width="4"/>
              <circle cx="25" cy="44" r="11" fill="#c3df86"/><path d="m19 44 4 4 8-9" fill="none" stroke="#253322" stroke-width="3"/>
              <circle cx="201" cy="8" r="7" fill="#ffc456" stroke="#191c15" stroke-width="3"/>
            </svg>
          </div>
          <div class="icons">
            <svg v-for="icon in GTA_ICON_LIST" :key="icon.key" viewBox="0 0 44 44" :aria-label="icon.name" role="img" v-html="badgeBody(icon.key)"/>
          </div>
          <p>金色路线、橄榄绿打卡标记。可回到路书，从「外观」在自己的行程上试用整套。</p>
        </details>
        <p class="fine" v-if="local">本机演练 · 不会扣款或投递真实邮件。仅使用测试邮箱。<a :href="sim" target="_blank" rel="noreferrer">打开模拟中心 ↗</a></p>
      </aside>
      <section aria-live="polite">
        <template v-if="!local"><h2>支持者专属 · 敬请期待</h2><p>目前仅开放预览，尚未开放收款。</p></template>
        <template v-else>
          <p class="notice" v-if="paused">暂停新支持，已有订单和恢复不受影响。</p>
          <div v-if="error" role="alert">{{ error }} <button @click="sync()">重新查询</button></div>
          <p class="notice" v-if="note">{{ note }}</p>
          <template v-if="unknown&&account">
            <h2>正在核实上笔订单</h2>
            <p>结果未知，请勿重复支付。可重新查单或稍后从「我的支持」查看。</p>
            <div class="buttons"><button @click="sync()">重新查单</button><a :href="home">继续规划</a></div>
          </template>
          <template v-else-if="thanks">
            <h2>谢谢你，旅途愉快！</h2>
            <p>荒野公路已激活。立即使用会保留本机明暗，也可以稍后从外观里选择。</p>
            <CardPrint :card="thanks" save/>
            <div class="buttons"><button @click="finish(false)">稍后再说</button><button class="primary" @click="finish(true)">立即使用</button></div>
          </template>
          <template v-else-if="!mine&&open">
            <h2>{{ states[open.state] }} · {{ yuan(open.amount) }}</h2>
            <p>{{ open.channel }}　{{ open.id }}</p>
            <template v-if="open.state==='pending'&&!error">
              <img class="qr" v-if="qr" :src="qr" alt="本机模拟支付二维码">
              <p>本机模拟扫码或跳转，仅在模拟中心操作。请回到这个页面领取，扫码设备不会获得授权。</p>
              <a class="primary" :href="checkout" rel="noreferrer" target="_blank">前往模拟支付 ↗</a>
            </template>
            <p>结果未确认前请勿重复支付。可以继续规划，稍后从「我的支持」查看。</p>
            <div class="buttons"><button @click="sync(open.id)">重新查询</button><a :href="home">继续规划</a></div>
          </template>
          <template v-else>
            <template v-if="!mine">
              <h2>选一份心意</h2>
              <p>三档回礼相同。永久解锁本期荒野公路系列，每笔支持各有一张纪念卡。重复支持只增加收藏。</p>
              <div class="tiers">
                <button v-for="t in tiers" :key="t.amount" :aria-pressed="amount===t.amount" @click="amount=t.amount">
                  <strong>{{ yuan(t.amount) }}</strong>{{ t.title }}<span>{{ amount===t.amount?'✓':'○' }}</span>
                </button>
              </div>
              <p class="fine">一次性自愿支持，无续费。交付后原则上不接受无理由退款，以适用法律和平台规则为准。重复扣款、未交付等请联系作者核实，优先补发，退款由支付平台处理。</p>
            </template>
            <form v-if="!account&&(mine||amount)" @submit.prevent="verify">
              <h2>{{ mine?'恢复、领取与查单':'验证备份邮箱' }}</h2>
              <p>邮箱加密保存，仅用于核实身份、恢复和必要通知。验证会话最长 30 天，不上传行程、地点或密钥。</p>
              <label>备份邮箱<input v-model.trim="email" required type="email" autocomplete="email" placeholder="traveler@example.test"></label>
              <VerifyCode v-model="code" purpose="login" :email="email" label="邮箱验证码"/>
              <div class="buttons">
                <button class="primary" :disabled="busy||code.length!==6">验证邮箱</button>
                <button type="button" v-if="mine" @click="logout">退出当前设备</button>
              </div>
            </form>
            <template v-else-if="account">
              <p>已验证 · {{ account.address }}</p>
              <template v-if="!mine">
                <div class="buttons">
                  <button v-for="c in ['微信','支付宝']" :key="c" :aria-pressed="channel===c" @click="channel=c">{{ c }}</button>
                </div>
                <label class="consent"><input v-model="accepted" type="checkbox">我已了解回礼、重复支持和退款说明</label>
                <button class="primary" :disabled="!accepted||!amount||busy||paused" @click="create">确认支持 {{ amount?yuan(amount):'' }}</button>
              </template>
              <template v-else>
                <h2>我的收藏 · {{ cards.length }}</h2>
                <div class="buttons">
                  <button class="primary" @click="recover">恢复到本机</button>
                  <button @click="navigate(false)">再次支持</button>
                </div>
                <p v-if="!account.orders.length">暂时没有关联记录。请核对支持时使用的邮箱。</p>
                <article class="record" v-for="o in account.orders" :key="o.id">
                  <b>{{ states[o.state] }}　{{ o.channel==='gift'?(o.claimed?'已领取':'待领取'):yuan(o.amount) }}</b>
                  <p v-if="o.refund">已退 {{ yuan(o.refund) }} · {{ o.amount===o.refund?'此笔不再用于恢复':'仍可恢复' }}</p>
                  <p class="fine">{{ day(o.created) }} · {{ o.id }}</p>
                  <button v-if="o.state==='gift'&&!o.claimed" @click="claim(o.id)">领取赠送</button>
                  <CardPrint v-else-if="o.card" :card="o.card" save/>
                  <button v-if="['review','pending'].includes(o.state)" @click="sync(o.id)">重新查询</button>
                  <button v-if="o.state==='pending'" @click="showPayment(o.id)">查看支付进度</button>
                </article>
                <h2>备份邮箱管理</h2>
                <div class="buttons">
                  <button @click="manage('change')">更换邮箱</button>
                  <button @click="logout">退出当前设备</button>
                  <button @click="manage('delete')">注销</button>
                </div>
                <p class="fine">退出将清除本机身份与专属授权，保留免费偏好、明暗、行程和密钥。</p>
                <form v-if="mode" :key="mode" @submit.prevent="sensitive">
                  <p>{{ mode==='change'?'新旧邮箱均须验证。合并两边全部订单，旧邮箱将失去恢复资格。':'注销将删除邮箱、收藏和权益关联，无法再恢复。需留存的交易将独立保存。' }}</p>
                  <VerifyCode :purpose="mode==='change'?'old':'delete'" v-model="code" label="当前邮箱验证码"/>
                  <template v-if="mode==='change'">
                    <label>新邮箱<input type="email" v-model.trim="email" required></label>
                    <VerifyCode purpose="new" :email="email" v-model="next" label="新邮箱验证码"/>
                  </template>
                  <button class="primary" :disabled="busy">{{ mode==='change'?'确认更换并合并':'确认永久注销' }}</button>
                  <button type="button" @click="manage('')">取消</button>
                </form>
              </template>
            </template>
            <p class="fine" v-if="mine">无法访问旧邮箱、未收到回礼或交易异常？请保留订单号和平台支付证据。联系入口在路书「设置 → 反馈与联系」。本机演练请勿发送真实邮件。</p>
          </template>
        </template>
      </section>
    </div>
  </main>
</template>
<script setup lang="ts">
import { computed,ref,onMounted,onUnmounted,watch } from 'vue'
import QRCode from 'qrcode'
import { badgeBody } from '../packages/gifts/badges'
import { GTA_ICON_LIST } from '@/assets/gta-icons/icons'
import CardPrint from '../packages/gifts/CardPrint.vue'
import VerifyCode from './VerifyCode.vue'
import { api,ApiError } from '../packages/gifts/client'
import { localOrigin,tiers,day,states,yuan,type Card,type Portfolio } from '../packages/gifts/contract'
import { intentKey,pending,session,token,publish,refresh,signOut } from './account'
import './style.css'

const local=__RB__
const home=local?localOrigin(local.main):'/'
const sim=local?localOrigin(local.simulator):''
const [view,brightness,style]=location.hash.slice(1).split('/')
const mine=ref(view==='mine'),skin=['coast','road'].includes(style)?style:'city'
const dark=brightness?brightness==='dark':matchMedia('(prefers-color-scheme:dark)').matches
const sample={date:day(Date.now()),number:'RB-0000000000000000',gift:false}
const account=ref<Portfolio>(), thanks=ref<Card>(),paused=ref(false),accepted=ref(false),busy=ref(false)
const amount=ref(0),channel=ref('微信'),mode=ref(''),email=ref(''),code=ref(''),next=ref('')
const note=ref(''),error=ref(''),qr=ref('')
const selected=ref(''),unknown=ref(false)
const open=computed(()=>{
  const list=account.value?.orders.filter(o=>['pending','review'].includes(o.state))||[]
  return list.find(o=>o.id===selected.value)||list[0]
})
function showPayment(key:string){selected.value=key;navigate(false)}
const cards=computed(()=>account.value?.orders.filter(o=>o.card&&(o.state!=='gift'||o.claimed))||[])
const checkout=computed(()=>sim+'/#'+open.value?.id)
watch(checkout,async value=>{
  qr.value=''
  if(open.value){
    const image=await QRCode.toDataURL(value,{width:224})
    if(checkout.value===value)qr.value=image
  }
})
function manage(v:string){mode.value=v;email.value=code.value=next.value=''}
function navigate(value:boolean){
  mine.value=value;manage('');thanks.value=undefined;note.value=error.value=''
  history.replaceState(null,'','#'+[value?'mine':'give',dark?'dark':'light',skin].join('/'))
  amount.value=0;accepted.value=false
  window.scrollTo(0,0)
}
async function run(job:()=>Promise<void>){
  if(busy.value)return
  busy.value=true;error.value=note.value=''
  let started=''
  try{started=token();await job()}
  catch(e){
    error.value=(e as Error).message
    try{
      if(e instanceof ApiError&&e.status===401&&started===token())localStorage.removeItem(session)
      if(!token()){
        account.value=undefined
        thanks.value=undefined
        unknown.value=false
        accepted.value=false
        manage('')
        if(e instanceof ApiError&&e.status===401)mine.value=true
      }
    }catch{error.value='请允许本站使用浏览器存储。原有路书可继续使用。'}
  }
  finally{busy.value=false}
}
async function load(key='',force=false,claim=false){
  const intent=localStorage.getItem(intentKey)
  if(intent){
    unknown.value=true
    const result=await api<{key:string|null}>('/lookup',{intent},token())
    if(result.key)localStorage.setItem(pending,result.key)
    else note.value='没有查到上次请求对应的订单。'
  }
  const last=localStorage.getItem(pending)
  let data:Portfolio
  try{data=await refresh(claim?'/claim':key?'/query':'/me',key,force)}
  catch(e){
    if(e instanceof ApiError&&e.status===409){
      data=await refresh()
      error.value=e.message
    }else throw e
  }
  if(intent&&intent===localStorage.getItem(intentKey))localStorage.removeItem(intentKey)
  unknown.value=false
  account.value=data
  paused.value=data.paused
  const o=data.orders.find(o=>o.id===(claim?key:last))
  if(o?.card&&data.grant&&(o.state==='paid'||claim)){thanks.value=o.card;amount.value=0;accepted.value=false}
  if(o&&['failed','cancelled','expired'].includes(o.state)){
    note.value=states[o.state]+'，可重新选择支持。';accepted.value=false
  }
}
function sync(key=''){return run(async()=>{
  if(token())await load(key)
  else paused.value=(await api<{paused:boolean}>('/status')).paused
})}
function verify(){return run(async()=>{
  const result=await api<{token:string}>('/verify',{email:email.value,code:code.value})
  localStorage.setItem(session,result.token)
  manage('')
  await load('',true)
  if(account.value?.grant)note.value='已恢复有效资格，保留本机外观。'
})}
function create(){return run(async()=>{
  if(localStorage.getItem(intentKey))return load()
  const intent=crypto.randomUUID().replaceAll('-','')
  localStorage.setItem(intentKey,intent)
  unknown.value=true
  const current=token()
  const result=await api<{key:string}>('/create',{intent,amount:String(amount.value),channel:channel.value,accept:accepted.value?'yes':'no'},current)
  if(token()!==current)return
  localStorage.removeItem(intentKey)
  localStorage.setItem(pending,result.key)
  await load()
})}
function finish(apply:boolean){
  if(account.value?.grant)publish(account.value.grant,apply)
  navigate(true)
  note.value=apply?'回到路书即可使用整套。':'已保留本机外观。'
}
function recover(){return run(async()=>{
  await load('',true)
  note.value=account.value?.grant?'已恢复有效资格，保留本机外观。':'暂无可恢复资格，请先核对赠送与订单。'
})}
function claim(key:string){return run(()=>load(key,true,true))}
function clear(){
  signOut();unknown.value=false;account.value=undefined;manage('');thanks.value=undefined
}
function logout(){return run(async()=>{
  try{if(token())await api('/logout',{},token())}finally{clear();note.value='已退出本机。'}
})}
function sensitive(){return run(async()=>{
  if(mode.value==='change'){
    const result=await api<{token:string}>('/change',{email:email.value,code:code.value,next:next.value,confirm:'MERGE'},token())
    localStorage.setItem(session,result.token);manage('')
    await load('',true);note.value='已更换邮箱并合并记录。'
  }else if(confirm('永久删除邮箱关联与云端资格？此操作无法撤销。')){
    await api('/erase',{code:code.value,confirm:'DELETE'},token());clear();note.value='已注销。'
  }
})}
let timer:number
function changed(e:StorageEvent){if(e.key===session||!e.key)location.reload()}
onMounted(()=>{
  if(!local)return
  void sync()
  addEventListener('storage',changed)
  timer=window.setInterval(()=>{if(open.value?.state==='pending'&&!busy.value&&!error.value)void sync(open.value.id)},3000)
})
onUnmounted(()=>{clearInterval(timer);removeEventListener('storage',changed)})
</script>
