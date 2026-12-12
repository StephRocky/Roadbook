<template>
  <div ref="rootRef" class="qa-wrap" :class="`place-${placement}`" @keydown.esc="panelOpen = false">
    <form class="qa-form" @submit.prevent="handleSearch" @touchstart.stop>
      <input v-model="keyword" :maxlength="QUERY_MAX" :disabled="isDayFull" class="liquid-input qa-input" :placeholder="isDayFull ? `今日已达上限（最多 ${MAX_WP} 个地点）` : (placeholder || (canSearchPoi ? '输入地点名搜索候选并添加…' : '输入地点名回车快加…'))" @input="onInput" />
      <button type="submit" class="liquid-btn accent qa-btn" :disabled="isDayFull || loading || !keyword.trim()" :title="isDayFull ? `每天最多添加 ${MAX_WP} 个地点` : (canSearchPoi ? '搜索候选地点' : '快速添加')">
        <span v-if="loading" class="qa-spin" aria-hidden="true" />
        <span v-else>{{ canSearchPoi ? '🔍' : '+' }}</span>
      </button>
    </form>

    <transition :name="placement === 'up' ? 'qa-pop-up' : 'qa-pop-down'">
      <div v-if="panelOpen" class="qa-panel" :class="{ 'liquid-glass-elevated': placement === 'up' }" @touchstart.stop>
        <div class="qa-head">
          <span>{{ candidates.length ? `在「${regionScopeLabel}」匹配到 ${candidates.length} 个候选地点（点击添加）` : `在「${regionScopeLabel}」未检索到「${searchedKeyword}」` }}</span>
          <button type="button" class="qa-close" title="关闭" @click="panelOpen = false">×</button>
        </div>
        <div v-if="candidates.length" class="qa-list">
          <button v-for="(c, idx) in candidates" :key="`${c.name}_${c.lng}_${c.lat}_${idx}`" type="button" class="qa-item" :disabled="adding" @click="addPlace(c.name, c.lng, c.lat, c.address, '高德检索添加', false)">
            <div class="qa-item-top">
              <span class="mono qa-idx">{{ idx + 1 }}.</span>
              <strong class="qa-name">{{ c.name }}</strong>
              <span class="mono qa-coord">{{ c.lng.toFixed(4) }}, {{ c.lat.toFixed(4) }}</span>
            </div>
            <div class="qa-addr">{{ c.address || '暂无详细地址' }}</div>
          </button>
        </div>
        <button type="button" class="qa-direct-btn" :disabled="adding || !searchedKeyword" @click="addPlace(searchedKeyword, Number.NaN, Number.NaN, undefined, '手动添加坐标点', true)">
          + 直接按「{{ searchedKeyword }}」添加
        </button>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { isLosSantosCity } from '@/core/amapGuard'
import { sanitizeField, validateField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import type { PoiResult } from '@/core/services/amap'
import { useTripStore } from '@/core/store'

withDefaults(defineProps<{ placement?: 'up' | 'down'; placeholder?: string }>(), { placement: 'up' })
const emit = defineEmits<{ (e: 'added', waypointId?: string): void }>()

const store = useTripStore()
const QUERY_MAX = SECURITY_CONFIG.fields.placeSearchQuery.maxLength
const MAX_WP = SECURITY_CONFIG.limits.maxWaypointsPerDay
const isDayFull = computed(() => store.totalCount.value >= MAX_WP)
const rootRef = ref<HTMLElement | null>(null)
const keyword = ref(''), searchedKeyword = ref(''), candidates = ref<PoiResult[]>([])
const panelOpen = ref(false), loading = ref(false), adding = ref(false)

const canSearchPoi = computed(() => store.hasAmapAvailable.value && !isLosSantosCity(store.activeCity.value, store.activeDay.value?.waypoints || []))
const regionScopeLabel = computed(() => `${store.activeCity.value} · ${store.activeScope.value === 'province' ? '省级大区' : '地级市'}`)
const onInput = () => { if (!keyword.value.trim()) { candidates.value = []; panelOpen.value = false } }

async function handleSearch() {
  if (loading.value || adding.value) return
  if (isDayFull.value) { store.showToast(`每天最多添加 ${MAX_WP} 个行程地点`); return }
  const check = validateField(keyword.value, 'placeSearchQuery', { required: true })
  if (!check.ok) { store.showToast(check.error); return }
  const q = check.value
  if (!canSearchPoi.value) return addPlace(q, Number.NaN, Number.NaN, undefined, '手动添加坐标点', true)
  loading.value = true; searchedKeyword.value = q
  try {
    const auth = store.amapAuth.value
    const { searchAmapPoiCandidates } = await import('@/core/services/amap')
    candidates.value = await searchAmapPoiCandidates(q, store.activeCity.value, auth.key, auth.securityCode, SECURITY_CONFIG.limits.maxPoiCandidates, store.activeScope.value, auth.serviceHost)
    panelOpen.value = true
  } catch (err: any) {
    store.showToast(err?.message || '高德地点检索失败'); candidates.value = []; panelOpen.value = true
  } finally { loading.value = false }
}

async function addPlace(name: string, lng: number, lat: number, address: string | undefined, note: string, autoGeocode: boolean) {
  const cleanName = sanitizeField(name, 'waypointName')
  const cleanAddr = address ? sanitizeField(address, 'waypointAddress') : undefined
  if (!cleanName || adding.value) return
  adding.value = true
  try {
    const ok = await store.addWaypoint({ name: cleanName, iconKey: inferGtaIcon(cleanName), lng, lat, address: cleanAddr, note, timeConstraint: { type: 'none' }, checkedIn: false }, autoGeocode)
    if (ok) { keyword.value = ''; candidates.value = []; panelOpen.value = false; emit('added', store.state.selectedWaypointId || undefined) }
  } finally { adding.value = false }
}

const onDocPointerDown = (e: PointerEvent) => { if (panelOpen.value && rootRef.value && !rootRef.value.contains(e.target as Node)) panelOpen.value = false }
onMounted(() => document.addEventListener('pointerdown', onDocPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointerDown))
</script>

<style scoped>
.qa-wrap{position:relative;flex-shrink:0}
.qa-form{display:flex;gap:8px;align-items:center}
.qa-input{flex:1;min-width:0}
.qa-btn{min-width:40px;height:38px;padding:0 12px;font-size:14px}
.qa-btn:disabled{opacity:.55;cursor:not-allowed}
.qa-spin{width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;animation:qa-rot .7s linear infinite}
@keyframes qa-rot{to{transform:rotate(360deg)}}
.qa-panel{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:16px;border:1px solid var(--glass-border);background:var(--glass-bg-elevated)}
.place-up .qa-panel{position:absolute;left:0;right:0;bottom:calc(100% + 10px);z-index:40;box-shadow:0 16px 40px rgba(0,0,0,.45),inset 0 1px 0 var(--glass-specular)}
.place-down .qa-panel{margin-top:8px;background:var(--badge-bg)}
.qa-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--text-secondary);padding:0 2px}
.qa-close{width:20px;height:20px;border-radius:999px;border:none;background:transparent;color:var(--text-muted);font-size:15px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.qa-close:hover{background:var(--badge-bg);color:var(--text-primary)}
.qa-list{display:flex;flex-direction:column;gap:5px;max-height:236px;overflow-y:auto;padding-right:2px}
.qa-item{display:flex;flex-direction:column;gap:2px;text-align:left;padding:7px 9px;border-radius:11px;border:1px solid var(--divider);background:rgba(15,23,42,.38);color:var(--text-primary);cursor:pointer;transition:border-color .15s,background .15s}
.qa-item:hover{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.qa-item:disabled{opacity:.6;cursor:wait}
.qa-item-top{display:flex;align-items:center;gap:6px;font-size:12px;min-width:0}
.qa-idx{color:#C084FC;font-weight:700;flex-shrink:0}
.qa-name{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:700}
.qa-coord{font-size:10px;color:var(--text-muted);flex-shrink:0}
.qa-addr{font-size:11px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qa-direct-btn{padding:6px 10px;border-radius:10px;border:1px dashed var(--glass-border);background:transparent;color:var(--text-secondary);font-size:11.5px;font-weight:600;cursor:pointer;text-align:center;transition:all .15s}
.qa-direct-btn:hover{border-color:var(--gta-gps);color:var(--text-primary);background:rgba(168,85,247,.12)}
.qa-pop-up-enter-active,.qa-pop-up-leave-active,.qa-pop-down-enter-active,.qa-pop-down-leave-active{transition:opacity .18s,transform .18s cubic-bezier(.22,1,.36,1)}
.qa-pop-up-enter-from,.qa-pop-up-leave-to{opacity:0;transform:translateY(8px)}
.qa-pop-down-enter-from,.qa-pop-down-leave-to{opacity:0;transform:translateY(-6px)}
:global([data-theme="light"]) .qa-item{background:rgba(255,255,255,.72)}
:global([data-theme="light"]) .qa-item:hover{background:rgba(168,85,247,.14)}
:global([data-theme="light"]) .place-up .qa-panel{box-shadow:0 14px 36px rgba(15,23,42,.16),inset 0 1px 0 rgba(255,255,255,.92)}
</style>
