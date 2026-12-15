<template>
  <DialogSurface @dismiss="$emit('close')">
    <div class="modal-card liquid-glass-elevated icon-gallery-modal">
      <div class="modal-head">
        <div>
          <h3>{{ pack.name }}（{{ GTA_ICON_LIST.length }} 枚）</h3>
          <p class="sub">{{ canExportPack ? '选择图标可复制 SVG' : '专属图标仅供预览，解锁后可复制 SVG 和导出 JSON' }}</p>
        </div>
        <div class="seg-group" role="group" aria-label="图标预览状态">
          <button type="button" class="seg-btn" :aria-pressed="previewChecked" :class="{ active: previewChecked }" @click="previewChecked = true">已打卡</button>
          <button type="button" class="seg-btn" :aria-pressed="!previewChecked" :class="{ active: !previewChecked }" @click="previewChecked = false">未打卡</button>
        </div>
      </div>

      <div class="search-row">
        <div class="search-box">
          <span class="search-ic">🔍</span>
          <input
            v-model="query" aria-label="搜索图标"
            :maxlength="QUERY_MAX"
            class="liquid-input search-input"
            placeholder="模糊搜索图标名、分类或关键词（如 火锅、拍照、酒店、cafe）…"
            autocomplete="off"
          />
          <button v-if="query" type="button" class="clear-btn" title="清空搜索" @click="query = ''">✕</button>
        </div>
      </div>

      <div class="cat-bar">
        <button
          v-for="cat in ICON_CATEGORIES"
          :key="cat.key"
          type="button"
          class="cat-chip"
          :aria-pressed="activeCat === cat.key"
          :class="{ active: activeCat === cat.key }"
          @click="activeCat = cat.key"
        >
          {{ cat.label }}
        </button>
      </div>

      <div class="gallery-scroll" role="group" aria-label="图标列表" :tabindex="canExportPack ? undefined : 0">
        <div v-if="filteredIcons.length" class="cards-grid">
          <button v-for="spec in filteredIcons" :key="spec.key" class="icon-card" :disabled="!canExportPack"
            :aria-label="spec.name + (canExportPack ? '，复制 SVG' : '，仅供预览')" @click="copySvg(spec.key)">
            <div class="card-top">
              <span class="cat-badge">{{ spec.categoryLabel }}</span>
              <span class="mono key-tag">#{{ spec.key }}</span>
            </div>
            <div class="dual-stage">
              <GtaIcon :icon-key="spec.key" :checked="previewChecked" :size="52" :show-badge="previewChecked" />
            </div>
            <div class="card-name">{{ spec.name }}</div>
            <div class="card-en mono">{{ spec.enName }}</div>
            <div class="kw-list">{{ spec.keywords.slice(0, 4).join(' · ') }}</div>
          </button>
        </div>
        <div v-else class="empty-state">
          <div>没有找到匹配「{{ query.trim() }}」的图标</div>
          <button v-if="activeCat !== 'all'" type="button" class="liquid-btn" @click="activeCat = 'all'">在全部图标中查找</button>
        </div>
      </div>

      <div class="footer-row">
        <button type="button" class="liquid-btn" @click="$emit('close')">关闭</button>
        <button type="button" class="liquid-pill primary" :disabled="!canExportPack" @click="exportJson">⬇ 导出图标包 JSON</button>
      </div>
    </div>
  </DialogSurface>
</template>
<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
import { computed, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { pack, canExportPack } from '@/core/appearance'
import { buildStandaloneSvgString, GTA_ICON_LIST, ICON_CATEGORIES } from '@/assets/gta-icons/icons'
import { sanitizeField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import { useTripStore } from '@/core/store'
import type { GtaIconKey, IconCategory } from '@/core/types'

defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
const QUERY_MAX = SECURITY_CONFIG.fields.iconSearchQuery.maxLength
const activeCat = ref<IconCategory | 'all'>('all')
const previewChecked = ref(true)
const query = ref('')

function fuzzyScore(text: string, q: string): number {
  const hay = text.toLowerCase().replace(/\s+/g, '')
  if (!hay) return 0
  if (hay.includes(q)) return hay.startsWith(q) ? 100 : 80
  let qi = 0, streak = 0, bestStreak = 0
  for (let i = 0; i < hay.length && qi < q.length; i++) {
    if (hay[i] === q[qi]) {
      qi++; streak++
      if (streak > bestStreak) bestStreak = streak
    } else {
      streak = 0
    }
  }
  return qi === q.length ? 30 + bestStreak * 10 : 0
}

const filteredIcons = computed(() => {
  const base = activeCat.value === 'all' ? GTA_ICON_LIST : GTA_ICON_LIST.filter(i => i.category === activeCat.value)
  const q = sanitizeField(query.value, 'iconSearchQuery').toLowerCase().replace(/\s+/g, '')
  if (!q) return base
  return base
    .map(spec => {
      const fields = [spec.name, spec.enName, spec.key, spec.categoryLabel, ...spec.keywords]
      const score = Math.max(...fields.map(f => fuzzyScore(f, q)), fuzzyScore(fields.join(''), q))
      return { spec, score }
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(item => item.spec)
})

async function copySvg(key: GtaIconKey) {
  if (!canExportPack.value) return
  try {
    await navigator.clipboard.writeText(buildStandaloneSvgString(key, previewChecked.value, 44, pack.value.id))
    store.showToast(`已复制 #${key} 图标 SVG`)
  } catch { store.showToast('未能复制，请检查剪贴板权限') }
}

function exportJson() {
  if (!canExportPack.value) return
  const data = GTA_ICON_LIST.map(({ key, name, category, accentColor, keywords }) => ({
    key, name, category, accentColor, keywords,
    svgChecked: buildStandaloneSvgString(key, true, 44, pack.value.id),
    svgUnchecked: buildStandaloneSvgString(key, false, 44, pack.value.id)
  }))
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = `roadbook-${pack.value.id}-20.json`; a.click(); URL.revokeObjectURL(url)
  store.showToast('已导出 20 枚图标包 JSON')
}
</script>
<style scoped>
.modal-head{flex-wrap:wrap}
.icon-gallery-modal{max-width:860px;max-height:86vh;gap:12px}
.seg-group{display:inline-flex;align-items:center;padding:3px;border-radius:999px;background:var(--input-bg);border:1px solid var(--divider);gap:2px;flex-shrink:0}
.seg-btn{padding:5px 12px;border-radius:999px;border:none;background:transparent;color:var(--text-secondary);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .18s ease}
.seg-btn:hover{color:var(--text-primary)}
.seg-btn.active{background:var(--accent-chip-bg);color:var(--accent-text)}
.search-row{display:flex;align-items:center}
.search-box{position:relative;flex:1;display:flex;align-items:center}
.search-ic{position:absolute;left:12px;font-size:13px;pointer-events:none;opacity:.75}
.search-input{padding-left:34px;padding-right:34px}
.clear-btn{position:absolute;right:8px;width:24px;height:24px;border-radius:999px;border:none;background:var(--badge-bg);color:var(--text-secondary);font-size:11px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.clear-btn:hover{color:var(--text-primary);background:var(--glass-bg-hover)}
.cat-bar{display:flex;flex-wrap:wrap;gap:6px}
.cat-chip{padding:5px 11px;border-radius:999px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:12px;font-weight:600;cursor:pointer;transition:all .16s ease}
.cat-chip:hover{color:var(--text-primary);border-color:var(--glass-border)}
.cat-chip.active{background:var(--accent-chip-bg);border-color:var(--gta-gps);color:var(--accent-text)}
.gallery-scroll{flex:1;min-height:240px;overflow-y:auto;padding:2px 4px 4px 0}
.cards-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.icon-card{gap:0;border-radius:18px;padding:12px;background:var(--badge-bg);border:1px solid var(--divider);display:flex;flex-direction:column;align-items:center;cursor:pointer;transition:transform .18s ease,border-color .18s ease,background .18s ease}
.icon-card:disabled{opacity:1;cursor:default}
.icon-card:enabled:hover{transform:translateY(-2px);border-color:var(--gta-gps);background:var(--accent-chip-bg)}
.card-top{width:100%;display:flex;justify-content:space-between;align-items:center;font-size:10.5px}
.cat-badge{padding:2px 7px;border-radius:999px;background:var(--input-bg);color:var(--text-secondary)}
.key-tag{color:var(--text-muted)}
.dual-stage{margin:14px 0 10px}
.card-name{font-size:13.5px;font-weight:700;text-align:center}
.card-en{font-size:10px;color:var(--gta-gps);margin-top:2px}
.kw-list{margin-top:6px;font-size:10.5px;color:var(--text-muted);text-align:center;line-height:1.4}
.empty-state{min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:var(--text-secondary);font-size:13px}
@media(max-width:520px){
  .cards-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
  .icon-card{padding:9px 3px}.card-top{justify-content:center}.key-tag{display:none}
  .gallery-scroll{min-height:144px}.cat-chip{padding:5px 7px}
}
</style>
