<template>
  <div class="verify">
    <label>{{ label }}<input v-model.trim="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 位数字" /></label>
    <button type="button" :disabled="!!left||sending" @click="send">{{ left ? left+' 秒后重发' : sent?'重新发送':'发送验证码' }}</button>
  </div>
  <label v-if="challenge">人机验证 · {{ challenge }}<input v-model="answer" inputmode="numeric" placeholder="计算结果，再点发送"></label>
  <p role="status" v-if="tip">{{ tip }}</p>
</template>
<script setup lang="ts">
import { onUnmounted,ref } from 'vue'
import { api } from '../packages/gifts/client'
import { token } from './account'
const props=defineProps<{purpose:string;email?:string;label:string}>()
const code=defineModel<string>()
const left=ref(0),sending=ref(false),sent=ref(false),tip=ref(''),challenge=ref(''),answer=ref('')
let timer:number
onUnmounted(()=>clearInterval(timer))
async function send(){
  sending.value=true
  try{
    const result=await api<{challenge?:string}>('/send',{purpose:props.purpose,email:props.email||'',answer:answer.value},token())
    challenge.value=result.challenge||''
    if(challenge.value){tip.value='请完成人机验证';return}
    code.value=''
    sent.value=true
    tip.value='已发送至模拟收件箱 · 10 分钟内有效'
    const until=Date.now()+60000
    left.value=60
    timer=window.setInterval(()=>{left.value=Math.max(0,Math.ceil((until-Date.now())/1000));if(!left.value)clearInterval(timer)},1000)
  }catch(e){tip.value=(e as Error).message}
  finally{sending.value=false}
}
</script>
