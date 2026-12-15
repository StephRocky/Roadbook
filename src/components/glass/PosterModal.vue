<template>
  <DialogSurface @dismiss="$emit('close')">
    <section class="poster-modal liquid-glass-elevated">
      <div ref="preview" class="preview" :class="{ zoomed }">
        <p v-if="error" role="alert">{{ error }}</p>
        <button v-else-if="image" class="paper" :title="zoomed ? '查看全图' : '放大预览'" @click="toggleZoom">
          <img class="poster-img" :src="image.url" :alt="stop.name + '的路线海报'" />
        </button>
        <p v-else role="status">正在绘制海报…</p>
      </div>
      <div class="options">
        <div class="modal-head">
          <h3>路线海报</h3>
          <button class="close" title="关闭" aria-label="关闭" @click="$emit('close')"><Glyph name="cross" /></button>
        </div>
        <div class="range">
          <h4>行程范围</h4>
          <div class="mode-bar">
            <button :aria-pressed="!all" @click="all = false">当天 · Day {{ day.dayIndex }}</button>
            <button :aria-pressed="all" @click="all = true">本站 · {{ stop.days.length }} 天</button>
          </div>
        </div>
        <div>
          <h4>海报样式</h4>
          <div class="mode-bar">
            <button :aria-pressed="style === 'dawn'" @click="style = 'dawn'"><i class="dawn" />晴昼</button>
            <button :aria-pressed="style === 'moon'" @click="style = 'moon'"><i class="moon" />月夜</button>
            <button :aria-pressed="style === 'coast'" @click="style = 'coast'">海岸邮笺</button>
          </div>
        </div>
        <div class="details">
          <label>显示打卡记录<input type="checkbox" v-model="checkins" /></label>
          <label class="notes">显示地点备注<input type="checkbox" v-model="notes" /></label>
        </div>
        <div class="export">
          <p v-if="previewName || unsaved" class="sub">海报使用已保存的{{ packs.find(p => p.id === posterPack)?.name }}图标</p>
          <button class="spec" :disabled="!image" @click="toggleZoom">
            <Glyph name="search" :size="15" />{{ zoomed ? '查看全图' : '放大预览' }}
            <span v-if="image">{{ image.width }} × {{ image.height }} px</span>
          </button>
          <button class="liquid-pill primary" :disabled="!image" @click="downloadPng">
            <Glyph name="download" />下载 PNG
          </button>
        </div>
      </div>
    </section>
  </DialogSurface>
</template>

<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Glyph from '@/components/Glyph.vue'
import { posterPack, previewName, unsaved } from '@/core/appearance'
import { packs } from '@/core/appearanceCatalog'
import { renderPoster } from '@/components/map/posterExporter'
import { sanitizeFilename } from '@/core/inputGuard'
import { useTripStore } from '@/core/store'

defineEmits<{ close: [] }>()
const { activeStop: stop, activeDay: day } = useTripStore()
const style = ref<'dawn'|'moon'|'coast'>('dawn')
const all = ref(false), notes = ref(false)
const checkins = ref(true)
const zoomed = ref(false), preview = ref<HTMLElement>()
const days = computed(() => all.value ? stop.value.days : [day.value])
const image = ref<{url:string; width:number; height:number}>()
const error = ref('')

function toggleZoom() {
  zoomed.value = !zoomed.value
  nextTick(() => preview.value?.scrollTo(0,0))
}

// Serialize renders so rapid option changes cannot download stale artwork or pile up canvases.
let generation = 0, running = false
function clearImage() {
  if (image.value) URL.revokeObjectURL(image.value.url)
  image.value = undefined
}
async function refresh() {
  generation++
  clearImage()
  error.value = ''
  if (running) return
  running = true
  while (generation > 0) {
    const current = generation
    try {
      const result = await renderPoster({
        stop:stop.value, days:days.value, night:style.value === 'moon', postcard:style.value === 'coast',
        pack:posterPack.value, notes:notes.value, checkins:checkins.value
      })
      if (current !== generation) continue
      image.value = {url: URL.createObjectURL(result.data),width:result.width,height:result.height}
    } catch {
      if (current !== generation) continue
      error.value = '海报生成失败，请缩小行程范围或重试。'
    }
    break
  }
  running = false
}
watch([days,style,posterPack,notes,checkins], refresh, {immediate:true,deep:true})
onBeforeUnmount(() => { generation = 0; clearImage() })

function downloadPng() {
  if (!image.value) return
  const base = stop.value.name + '-' + (all.value ? 'full-trip' : 'day'+day.value.dayIndex)
  const a = document.createElement('a')
  a.href = image.value.url
  a.download = sanitizeFilename(base,'roadbook-poster')+'.png'
  a.click()
}
</script>

<style scoped>
.poster-modal{display:grid;grid-template-columns:minmax(0,1fr) 312px;width:min(932px,100%);height:min(820px,92dvh);border-radius:24px;overflow:hidden;}
.preview{overflow:auto;display:flex;background:#0a0c11a3;padding:24px;overscroll-behavior:contain}
.preview p{margin:auto;color:white;font-size:14px}
.paper{display:block;margin:auto;max-width:100%;height:100%;cursor:zoom-in;flex:none}
.paper:active:not(:disabled){transform:none}
.poster-img{display:block;margin:auto;height:100%;width:auto;max-width:100%;object-fit:contain;filter:drop-shadow(0 6px 18px #0004)}
.zoomed .paper{max-width:none;width:max(100%,620px);height:auto;cursor:zoom-out}
.zoomed img{height:auto;width:100%}
.options{display:flex;flex-direction:column;gap:28px;padding:26px 22px 24px;min-height:0;overflow:auto}
.modal-head,.details label,.spec{display:flex;align-items:center;justify-content:space-between}
.close{background:var(--badge-bg);border-radius:50%;width:34px;height:34px}
h4,.details label{font-size:14px;font-weight:550}
h4{margin:0 0 10px}
.mode-bar{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--badge-bg)}
.mode-bar button{flex:1;height:38px;white-space:nowrap;font-size:13px;font-weight:550;color:var(--text-secondary);border-radius:11px}
.mode-bar [aria-pressed=true]{color:var(--text-primary);background:var(--card-bg);box-shadow:0 1px 6px #0002}
.mode-bar button:last-child:nth-child(3){flex:1.3}
i{width:18px;height:18px;border-radius:50%;border:1px solid #ffffff40}
.dawn{background:linear-gradient(145deg,#f6efe3 32%,#c44426 33% 58%,#77bab0 59%)}
.moon{background:linear-gradient(145deg,#ffae73 32%,#226471 33% 63%,#111f30 64%)}
.details{display:grid;gap:12px}
.details label,.details input{cursor:pointer}
.details input{appearance:none;border-radius:99px;height:24px;width:42px;background:var(--glass-bg-hover);border:1px solid var(--glass-border);padding:2px}
.details input:checked{background:var(--gta-gps)}
.details input::before{content:"";display:block;width:18px;height:18px;border-radius:50%;background:white;box-shadow:0 1px 3px #0003;transition:transform .16s}
.details input:checked::before{transform:translateX(18px)}
.export{margin-top:auto}
.spec{width:100%;font-size:12px;color:var(--text-secondary);padding:12px 0}
.spec span{margin-left:auto;font-variant-numeric:tabular-nums}
.primary{width:100%;height:44px;font-size:15px}
@media(max-width:735px) and (orientation:portrait){
  .poster-modal{grid-template-columns:100%;grid-template-rows:minmax(0,1fr) auto;height:94dvh;position:relative}
  .options{gap:12px;padding:16px;max-height:48dvh}
  .preview{padding:48px 14px 14px}
  .details{grid-template-columns:1fr 1fr;gap:16px}
  .details label{font-size:12px;gap:4px}
  .modal-head{position:absolute;top:7px;right:12px;left:16px;color:white}
  .modal-head h3{font-size:15px}
  .close{background:#16171de8;color:white}
  h4{display:none}
  .spec{padding:0 0 10px}
  .mode-bar button{height:33px}
}
@media(max-height:560px) and (orientation:landscape){.options{gap:12px;padding:14px}.preview{padding:10px}}
</style>
