<template>
  <main :class="{dark}">
    <header><a class="brand" href="/">←　RoadBook</a></header>
    <div class="layout">
      <aside>
        <div class="kicker">ROADBOOK　/　旅行纪念系列　 01</div>
        <h1>荒野公路</h1>
        <CardPrint :card="{number:'RB-0000000000000000',date:day(Date.now()),gift:false}"/>
      </aside>
      <section>
        <h2>支持者专属 · 敬请期待</h2>
        <p>目前仅开放预览，尚未开放收款。规划、打卡、三款海报和原有免费外观不受影响。</p>
        <div class="icons"><svg v-for="icon in GTA_ICON_LIST" :key="icon.key" viewBox="0 0 44 44" :aria-label="icon.name" role="img" v-html="badgeBody(icon.key)"/></div>
        <p>从路书的「外观」可在行程上试用荒野公路与 20 枚荒野徽章。</p>
      </section>
    </div>
  </main>
</template>
<script setup lang="ts">
import CardPrint from '../packages/gifts/CardPrint.vue'
import { day } from '../packages/gifts/contract'
import { badgeBody } from '../packages/gifts/badges'
import { GTA_ICON_LIST } from '@/assets/gta-icons/icons'
import './style.css'
const dark=matchMedia('(prefers-color-scheme:dark)').matches
</script>
