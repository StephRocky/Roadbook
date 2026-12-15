<template>
  <div v-if="previewName" class="trial liquid-glass-elevated" role="status">
    <span>预览中 <b>{{ previewName }}</b></span>
    <button @click="exitPreview">退出预览</button>
  </div>
</template>
<script setup lang="ts">
import { previewName, exitPreview } from '@/core/appearance'
</script>
<style scoped>
.trial{font-size:12px;display:flex;align-items:center;gap:10px;padding:2px 4px 2px 13px;border-radius:22px;white-space:nowrap;color:var(--text-secondary)}
button{height:30px;padding-inline:10px;border-radius:20px;background:var(--accent-chip-bg);color:var(--accent-chip-text);font-weight:650}
.map-preview{position:absolute;z-index:25;top:78px;left:62%;transform:translateX(-50%)}
@media(max-width:1199px),(max-height:540px){
  .map-preview{top:62px;left:8px;transform:none}
  .map-preview b{display:none}
}
@media(min-width:700px) and (max-height:540px){.map-preview{left:322px;top:52px}}
@media(min-width:860px) and (max-width:1199px) and (min-height:541px){.map-preview{top:77px;left:405px}}
</style>
