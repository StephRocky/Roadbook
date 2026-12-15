<template>
  <article class="print">
    <img :src="src" :alt="'荒野公路 · '+card.date+' · '+card.number+' · 谢谢你，愿每一段旅途都有风景。'">
    <button v-if="save" @click="png">下载纪念卡 PNG</button>
  </article>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import type { Card } from './contract'
import { postcard } from './postcard'
import { download } from './client'
const props=defineProps<{card:Card;save?:boolean}>()
const src=computed(()=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(postcard(props.card)))
async function png(){
  const image=new Image()
  image.src=src.value
  await image.decode()
  const canvas=document.createElement('canvas')
  canvas.width=1200
  canvas.height=760
  canvas.getContext('2d')!.drawImage(image,0,0)
  canvas.toBlob(blob=>{if(blob)download(blob,props.card.number+'.png')},'image/png')
}
</script>
<style scoped>
.print{margin:0;min-width:0}
img{display:block;width:100%;border-radius:6px;box-shadow:0 8px 22px #16100a1f}
button{margin-top:12px}
</style>
