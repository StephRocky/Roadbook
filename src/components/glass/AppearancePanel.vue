<template>
  <DialogSurface v-show="!gallery" class="appearance" inline-preview @dismiss="$emit('close')">
    <section class="panel liquid-glass-elevated">
      <div class="modal-head">
        <h3>外观</h3>
        <button aria-label="关闭外观" autofocus @click="$emit('close')"><Glyph name="cross" /></button>
      </div>
      <PreviewStrip class="panel-preview" />
      <p v-if="unsaved" role="alert">外观未能保存，刷新后将丢失本次选择。</p>
      <div class="scroll">
        <h4>显示模式</h4>
        <div class="modes">
          <button v-for="m in modes" :key="m.id" :aria-pressed="current.mode === m.id" @click="choose({ mode: m.id })">
            <i :class="m.id" />{{ m.name }}
          </button>
        </div>
        <h4 class="themes-title">界面主题 <button @click="choose({ theme: defaults.theme })">重置主题</button></h4>
        <div class="choices theme-options">
          <div v-for="t in themes" :key="t.id">
            <button class="tile" :aria-pressed="current.theme === t.id" @click="choose({ theme: t.id })">
              <ThemeSample :item="t" />
              <strong>{{ t.name }}</strong>
              <small>{{ status(t,current.theme) }}</small>
            </button>
            <button v-if="partner(t)" class="pair" :aria-label="setLabel(t) + t.name + '整套'" @click="chooseSet(t)">{{ setLabel(t) }}整套</button>
          </div>
        </div>
        <h4 class="packs-title">图标包 <button @click="choose({ pack: defaults.pack })">重置图标包</button></h4>
        <div class="choices pack-options">
          <button v-for="p in packs" :key="p.id" class="tile" :aria-pressed="current.pack === p.id" @click="choose({ pack: p.id })">
            <span class="icons" aria-hidden="true">
              <GtaIcon v-for="key in samples" :key="key" :icon-key="key" :pack-id="p.id" checked :size="30" />
            </span>
            <strong>{{ p.name }}</strong>
            <small>{{ status(p,current.pack) }}</small>
          </button>
        </div>
        <button ref="browse" class="browse" @click="gallery = true">浏览全部图标 <span>{{ pack.name }} · 20 枚 <Glyph name="right" :size="14" /></span></button>
        <p v-if="!unlocked">支持者专属 · {{ supportPreview ? '可在设置中自愿支持' : '敬请期待' }}。预览不会保存或用于海报。</p>
        <p v-else>本机已激活荒野公路，离线可用。</p>
        <button class="restore liquid-btn" @click="choose(defaults)">恢复默认搭配</button>
      </div>
    </section>
  </DialogSurface>
  <IconGalleryModal v-if="gallery" @close="closeGallery" />
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import DialogSurface from './DialogSurface.vue'
import PreviewStrip from './PreviewStrip.vue'
import ThemeSample from './ThemeSample.vue'
import Glyph from '@/components/Glyph.vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { lazyPanel } from './lazyPanel'
import { choose, chooseSet, current, pack, unsaved } from '@/core/appearance'
import { defaults, packs, partner, themes, type Pack, type Theme } from '@/core/appearanceCatalog'
import { supportPreview, unlocked } from '@/core/support'

defineEmits<{ close: [] }>()
const modes = [{ id:'light', name:'浅色' }, { id:'dark', name:'深色' }, { id:'system', name:'跟随系统' }] as const
const samples = ['train','nature','cafe'] as const
const IconGalleryModal = lazyPanel(() => import('./IconGalleryModal.vue'), closeGallery)
const gallery = ref(false), browse = ref<HTMLElement>()
function closeGallery() {
  gallery.value = false
  nextTick(() => browse.value?.focus({ preventScroll:true }))
}
function status(resource: Theme | Pack, active: string) {
  const selected = active === resource.id
  if (resource.exclusive && !unlocked.value) return selected ? '专属 · 预览中' : '专属 · 预览'
  if (selected) return resource.exclusive ? '✓ 专属已选' : '✓ 已选'
  return resource.exclusive ? '专属 · 可用' : '免费'
}
function setLabel(item: Theme) {
  return (item.exclusive || partner(item)?.exclusive) && !unlocked.value ? '预览' : '应用'
}
</script>

<style scoped>
.appearance{align-items:flex-start;justify-content:flex-end;padding:74px 20px 12px;background:#0a0c131f;backdrop-filter:none;-webkit-backdrop-filter:none}
.panel{width:min(446px,100%);max-height:100%;border-radius:23px;display:flex;flex-direction:column;padding:16px 0 0;box-shadow:0 10px 60px #0004;font-size:13px}
.modal-head{align-items:center;padding:0 20px 8px}
.modal-head button{width:32px;height:32px;border-radius:50%;background:var(--badge-bg)}
.panel-preview{margin:0 16px 6px;justify-content:space-between;box-shadow:none;background:var(--badge-bg)}
.scroll{overflow:auto;overscroll-behavior:contain;padding:0 20px 18px}
h4,.browse,.browse span{display:flex;justify-content:space-between;align-items:center}
h4{margin:10px 0 7px;font-size:14px}
h4:first-child{margin-top:2px}
h4 button,.pair{font-size:12px;font-weight:550;min-height:32px;color:var(--accent-text)}
.modes,.choices{display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr))}
.modes{padding:4px;border-radius:14px;background:var(--badge-bg);gap:2px}
.modes button{border-radius:11px;color:var(--text-secondary);height:36px;gap:5px}
.modes [aria-pressed=true]{background:var(--card-bg);color:var(--text-primary);font-weight:650;box-shadow:0 1px 5px #0002}
i{width:14px;height:14px;border-radius:100%;border:1px solid #92979e}
.light{background:#fff}.dark{background:#202029}.system{background:linear-gradient(90deg,#fff 50%,#202029 50%)}
.tile{flex-direction:column;width:100%;padding:5px 5px 9px;gap:4px;border:2px solid transparent;border-radius:15px;background:var(--badge-bg)}
.tile:hover,.pair:hover,.browse:hover{background:var(--glass-bg-hover)}
.tile[aria-pressed=true]{border-color:var(--gta-gps);background:var(--accent-chip-bg)}
.tile[aria-pressed=true] small{color:var(--accent-text);font-weight:600}
.tile:focus-visible{outline:2px dashed var(--text-primary);outline-offset:-5px}
strong{font-weight:620;margin-top:3px}
small,p,.browse span{font-size:12px;color:var(--text-secondary)}
.pair{margin-top:3px;width:100%;border-radius:9px}
.icons{display:flex;justify-content:center;align-items:center;gap:3px;width:100%;height:44px}
.icons :deep(svg){filter:none!important}
.browse{margin:12px 0;border-block:1px solid var(--divider);width:100%;min-height:44px;font-weight:600}
.browse span{font-weight:400;gap:4px}
p{line-height:1.6;text-align:center}
p[role=alert]{color:var(--warn-text)}
.restore{margin-top:12px;width:100%;height:38px}
@media(max-width:859px),(max-height:540px){
  .appearance{padding:0;align-items:flex-end;justify-content:center;background:#0809114d}
  .panel{max-height:94dvh;width:min(100%,560px);border-radius:24px 24px 0 0;padding-top:12px}
  .scroll{padding:0 14px max(14px,env(safe-area-inset-bottom))}
}
@media(max-width:380px){
  .scroll{padding-inline:10px}.choices{gap:5px}.icons{gap:0}.icons :deep(.gta-blip-wrap){zoom:.86}
  .modes button{font-size:12px}small{font-size:11px}
}
@media(max-height:540px){.panel{max-height:98dvh}.sample{max-height:60px}}
@media(min-width:640px) and (max-height:540px){
  .panel{width:min(100%,856px);padding-top:7px}
  .modal-head{padding-bottom:3px}
  .scroll{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:18px;align-items:start}
  h4:first-child{position:absolute;clip-path:inset(50%)}
  .modes{grid-column:1/-1}.modes button{height:30px}
  h4{margin:2px 0}.packs-title{grid-area:2/2}.pack-options{grid-area:3/2;align-self:start}
  .choices{gap:4px}
  .tile{padding:4px;gap:1px}
  .icons{height:clamp(40px,6vw,60px);gap:0}
  .icons :deep(.gta-blip-wrap){zoom:.9}
  .pair{margin:0}
  .browse{grid-area:3/2;align-self:end;min-height:32px;margin:0}
  .restore{margin-top:3px}
  .scroll p{align-self:center;text-align:left}
}
</style>
