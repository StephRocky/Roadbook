<template>
  <main>
    <header>
      <h1>RoadBook <small>/ {{ title }}</small></h1>
      <div class="row">仅本机 · 测试环境 <button v-if="token" @click="lock">锁定</button></div>
    </header>
    <form v-if="!token" @submit.prevent="unlock" class="gate">
      <h2>{{ title }}访问验证</h2>
      <p>在项目终端运行以下命令，粘贴当前服务的临时凭据。</p>
      <code>npm run local:access -- {{ role }}</code>
      <input type="password" v-model.trim="password" autocomplete="off" aria-label="本次访问凭据" placeholder="本次访问凭据" required>
      <button class="primary">进入{{ title }}</button>
    </form>
    <p role="alert" v-if="error">{{ error }}</p>
    <slot v-if="token" :run="run" :busy="busy"/>
  </main>
</template>
<script setup lang="ts">
import { ref,onMounted } from 'vue'
import { api,ApiError } from './client'
const props=defineProps<{title:string;role:'sim'|'admin'}>()
const emit=defineEmits(['loaded'])
const password=ref(''),token=ref(''),error=ref(''),busy=ref(false)
function lock(){token.value='';sessionStorage.removeItem('access');location.reload()}
function unlock(){token.value=password.value;password.value='';void run()}
async function run(action?:Record<string,string>,query=''){
  if(busy.value)return
  busy.value=true;error.value=''
  const root='/'+props.role+'/'
  try{
    if(action)await api(root+(props.role==='admin'?'act':'run'),action,token.value)
    const data=await api(root+'list',{query},token.value)
    sessionStorage.setItem('access',token.value)
    emit('loaded',data)
  }catch(e){
    if(e instanceof ApiError&&e.status===403){sessionStorage.removeItem('access');token.value=''}
    error.value=(e as Error).message
  }finally{busy.value=false}
}
onMounted(()=>{token.value=sessionStorage.getItem('access')||'';if(token.value)void run()})
</script>
<style>
*{box-sizing:border-box}
body{font:14px/1.55 -apple-system,BlinkMacSystemFont,sans-serif;color:#182e32;background:#f3f6f5;font-variant-numeric:tabular-nums}
main{max-width:1360px;margin:auto;padding:0 4vw 60px}
header,.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
header{justify-content:space-between;border-bottom:1px solid #d4dfdc;margin-bottom:22px;padding:16px 0}
h1{font-size:23px;margin:0}h2{font-size:17px;margin:4px 0 14px}small{font-size:14px;font-weight:500;color:#476562}
section,.gate,dialog{background:white;padding:18px;border:1px solid #dde5e1;border-radius:14px;margin:16px 0;overflow-wrap:anywhere}
.gate,dialog{width:min(96%,440px);margin:auto;padding:26px;box-shadow:0 16px 40px #19263312}
.gate{margin-top:12vh}dialog::backdrop{background:#1b262977}
input,button,select{font:inherit;color:inherit;border-radius:8px;border:1px solid #c9d6d4;min-height:38px;padding:7px 12px;background:#fff;max-width:100%}
input{min-width:0;flex:1}
.gate input,dialog input{margin:12px 0;width:100%}
button{cursor:pointer;font-weight:500}
button:hover{background:#edf6f4}
button:disabled{opacity:.45}
.primary{background:#166557;color:white;border-color:#166557}
.primary:hover{background:#124c43}
.danger,[role=alert]{color:#ae3a22}
[role=alert]{background:#ffeade;padding:12px;border-radius:10px}
code{font:13px/1.6 monospace;overflow-wrap:anywhere}
.scroller{overflow:auto}
table{width:100%;text-align:left;border-collapse:collapse;white-space:nowrap}
td,th{padding:10px 12px;border-bottom:1px solid #e1e8e6}
th{font-weight:500;background:#f4f7f6;color:#445957}
p{margin:10px 0;color:#4c6462}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(285px,100%),1fr));gap:14px}
.grid section{margin:0}
</style>
