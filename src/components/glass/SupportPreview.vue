<template>
  <section class="support">
    <h4>自愿支持 RoadBook</h4>
    <div class="postcard">
      <ThemeSample :item="gift" />
      <div>
        <b>{{ gift.name }}</b>
        <div class="souvenirs">
          <GtaIcon v-for="key in samples" :key="key" :pack-id="badges.id" :icon-key="key" checked :size="36" />
        </div>
        <span>{{ gift.name }}主题与 20 枚{{ badges.name }}</span>
      </div>
    </div>
    <p>支持用于维护路书和开发新功能。规划、打卡和三款海报都免费，支持不改变检索额度。</p>
    <p v-if="supportPreview">仅本地演练，未发生付款。{{ unlocked ? '荒野公路已激活 · 离线可用' : '验证邮箱即可领取或恢复回礼。' }}</p>
    <p v-else>支持者专属 · 敬请期待</p>
    <p v-if="authorizationError" role="alert">{{ authorizationError }}</p>
    <p v-if="unsaved" role="alert">外观未能保存，刷新后可能丢失本次选择。</p>
    <div class="actions">
      <button class="liquid-btn" @click="$emit('open-appearance')">前往外观</button>
      <template v-if="supportPreview">
        <a class="liquid-btn" :href="link('mine')" target="_blank" rel="noopener noreferrer">我的支持与恢复</a>
        <a class="liquid-pill primary" :href="link('give')" target="_blank" rel="noopener noreferrer">{{ unlocked?'再次支持':'自愿支持' }}</a>
      </template>
    </div>
  </section>
</template>
<script setup lang="ts">
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { brightness, theme, unsaved } from '@/core/appearance'
import { gift, partner } from '@/core/appearanceCatalog'
import { authorizationError, supportPreview, supportUrl, unlocked } from '@/core/support'

defineEmits<{ 'open-appearance': [] }>()
const badges = partner(gift)!
const samples = ['hotel','nature','photo'] as const
const link=(view:string)=>supportUrl+'/#'+[view,brightness.value,theme.value.id].join('/')
</script>
<style scoped>
.support{flex:none;padding-top:16px;border-top:1px solid var(--divider);font-size:13px}
.postcard{margin:10px 0;padding:12px;display:flex;gap:16px;align-items:center;border-radius:16px;background:#303526;color:#ffdfaa}
.postcard .sample{width:45%;flex:none}
b{font-size:16px}
.souvenirs,.actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.souvenirs{margin:5px 0}
.postcard span{font-size:12px}
p{font-size:12px;line-height:1.6;color:var(--text-secondary);margin:5px 0}
p[role=alert]{color:var(--warn-text)}
.actions a{text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
@media(max-width:420px){.postcard{gap:9px}.postcard .sample{width:40%}.souvenirs{gap:0}}
</style>
