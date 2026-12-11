<template>
  <div class="mobile-shell">
    <TacticalMapCanvas
      ref="mapRef"
      :waypoints="activeWaypoints"
      :selected-waypoint-id="store.state.selectedWaypointId"
      :theme="store.state.settings.mapTheme"
      :map-mode="store.state.settings.mapMode"
      :amap-key="store.state.settings.amapKey"
      :amap-security-code="store.state.settings.amapSecurityCode"
      :amap-style-id="store.state.settings.amapStyleId"
      :replay-tick="store.state.replayTick"
      :city-name="store.state.trip.city"
      :city-center="store.state.trip.center"
      :safe-insets="mapSafeInsets"
      :picking-label="pickingLabel"
      @select-waypoint="id => (store.state.selectedWaypointId = id)"
      @toggle-checkin="store.toggleCheckIn"
      @open-icon-picker="id => $emit('open-icon-picker', id)"
      @edit-waypoint="id => $emit('open-edit-waypoint', id)"
      @drop-pin="handleDropPin"
      @pick-coord="p => $emit('pick-coord', p)"
      @cancel-pick="$emit('cancel-pick')"
    />

    <header class="mobile-top-island liquid-glass">
      <div class="m-day-scroll">
        <button class="m-day-pill city" @click="$emit('open-city-switch')">📍 {{ store.state.trip.city }}</button>
        <div
          v-for="d in store.state.trip.days"
          :key="d.id"
          class="m-day-pill-wrap"
          :class="{ active: d.id === store.activeDay.value?.id }"
        >
          <button class="m-day-pill" @click="store.setActiveDay(d.id)">
            D{{ d.dayIndex }} · {{ d.date.slice(5) }}
          </button>
          <button
            v-if="store.state.trip.days.length > 1"
            type="button"
            class="m-day-del"
            :title="`删除 Day ${d.dayIndex}`"
            @click.stop="askDeleteDay(d)"
          >×</button>
        </div>
        <button class="m-day-pill" @click="store.addDay()">+</button>
      </div>
      <div class="m-top-actions">
        <button class="icon-circle" title="DeepSeek AI" @click="mobileAiOpen = true">✦</button>
        <button class="icon-circle" title="导出海报" @click="$emit('open-poster')">🖼</button>
        <button class="icon-circle" title="设置" @click="$emit('open-settings')">⚙</button>
      </div>
    </header>

    <section
      class="bottom-sheet liquid-glass-elevated"
      :class="[sheetStage, { dragging: isSheetDragging }]"
      :style="{ height: `${currentSheetHeightPx}px` }"
    >
      <div
        class="sheet-handle-zone"
        @touchstart="onSheetStart"
        @touchmove="onSheetMove"
        @touchend="onSheetEnd"
        @touchcancel="onSheetEnd"
        @click="onSheetClick"
      >
        <div class="sheet-grabber" />
        <div class="sheet-summary">
          <div class="summary-left">
            <div class="m-title">{{ store.activeDay.value?.title }}</div>
            <div class="m-sub mono">
              {{ store.checkedCount.value }}/{{ store.totalCount.value }} 打卡 · {{ store.activeDayDistanceKm.value }} km
              <span v-if="store.state.trip.days.length > 1" class="swipe-hint">· 左右滑切天</span>
            </div>
          </div>
          <div class="sheet-quick-btns" @click.stop @touchstart.stop>
            <button class="liquid-pill primary sm" @click="store.optimizeCurrentDay()">⚡ 排线</button>
            <button class="liquid-pill sm" @click="$emit('open-markdown')">MD</button>
          </div>
        </div>
      </div>

      <div
        v-show="currentSheetHeightPx > 120"
        ref="listScrollRef"
        class="m-list"
        @touchstart="onListStart"
        @touchmove="onListMove"
        @touchend="onListEnd"
        @touchcancel="onListEnd"
      >
        <form class="m-quick-add" @submit.prevent="handleQuickAdd" @touchstart.stop>
          <input v-model="newPlaceName" class="liquid-input" placeholder="输入地点名快加，左滑卡片可编辑…" />
          <button type="submit" class="liquid-btn accent">+</button>
        </form>
        <div v-if="!activeWaypoints.length" class="m-empty">
          <span>当前日程为空，输入地点名或长按地图空白处点亮地点</span>
        </div>
        <div v-else class="gesture-tip">右滑卡片快捷打卡 · 左滑编辑/换标/移除 · 长按地图空白加点</div>

        <TransitionGroup name="wp-move" tag="div" class="m-list-items">
        <div v-for="(wp, idx) in activeWaypoints" :key="wp.id" class="m-swipe-wrap">
          <div class="swipe-bg-left" :class="{ armed: (rowOffsets[wp.id] ?? 0) >= SWIPE_CHECKIN }">
            <span>{{ wp.checkedIn ? '↺ 取消打卡' : '✓ 抵达打卡' }}</span>
          </div>
          <div class="swipe-bg-right">
            <button class="swipe-act focus" @click.stop="editFromRow(wp.id)">编辑</button>
            <button class="swipe-act icon" @click.stop="pickIconFromRow(wp.id)">图标</button>
            <button class="swipe-act del" @click.stop="removeFromRow(wp.id)">移除</button>
          </div>
          <div
            class="m-wp-row"
            :class="{ checked: wp.checkedIn, selected: store.state.selectedWaypointId === wp.id, swiping: activeSwipeRowId === wp.id }"
            :style="{ transform: `translate3d(${rowOffsets[wp.id] ?? 0}px, 0, 0)` }"
            @touchstart="onRowStart($event, wp.id)"
            @touchmove="onRowMove($event, wp.id)"
            @touchend="onRowEnd(wp.id)"
            @touchcancel="onRowEnd(wp.id)"
            @click="onRowTap(wp.id)"
          >
            <button class="m-icon-tap" @click.stop="$emit('open-icon-picker', wp.id)">
              <GtaIcon :icon-key="wp.iconKey" :checked="wp.checkedIn" :size="32" />
            </button>
            <div class="m-wp-info">
              <div class="m-wp-name"><span class="mono idx">{{ idx + 1 }}.</span> {{ wp.name }}</div>
              <div class="m-wp-tags">
                <span v-if="wp.isStart" class="tag start">起</span>
                <span v-if="wp.isEnd" class="tag end">终</span>
                <span v-if="wp.timeConstraint.label" class="tag time">@{{ wp.timeConstraint.label }}</span>
                <span v-if="wp.checkedInAt" class="tag done mono">{{ wp.checkedInAt }}</span>
              </div>
            </div>
            <button class="m-checkin-pill" :class="{ done: wp.checkedIn }" @click.stop="store.toggleCheckIn(wp.id)">
              {{ wp.checkedIn ? '✓ 已打卡' : '打卡' }}
            </button>
          </div>
        </div>
        </TransitionGroup>
      </div>
    </section>

    <div v-if="mobileAiOpen" class="modal-backdrop" @click.self="closeAiModal">
      <div
        class="mobile-ai-sheet liquid-glass-elevated"
        :class="{ dragging: isAiDragging }"
        :style="{ transform: `translate3d(0, ${aiDragY}px, 0)` }"
      >
        <div
          class="ai-drag-bar"
          @touchstart="onAiStart"
          @touchmove="onAiMove"
          @touchend="onAiEnd"
          @touchcancel="onAiEnd"
        >
          <div class="sheet-grabber" />
        </div>
        <div class="ai-body-wrap">
          <AiChatPanel :closable="true" @close="closeAiModal" />
        </div>
      </div>
    </div>

    <ConfirmModal
      v-if="pendingDeleteDay"
      :title="`确认删除 Day ${pendingDeleteDay.dayIndex}？`"
      :message="`删除「Day ${pendingDeleteDay.dayIndex} · ${pendingDeleteDay.title}」将会清空该日程内的所有地点（共 ${pendingDeleteDay.count} 个）和路线规划，且无法恢复。`"
      confirm-text="确认删除日程"
      @confirm="confirmDeleteDay"
      @cancel="pendingDeleteDay = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import TacticalMapCanvas from '@/components/map/TacticalMapCanvas.vue'
import { useTripStore } from '@/core/store'
import type { DayPlan } from '@/core/types'

const AiChatPanel = defineAsyncComponent(() => import('@/components/glass/AiChatPanel.vue'))

defineProps<{ pickingLabel?: string | null }>()

const emit = defineEmits<{
  (e: 'open-settings'): void
  (e: 'open-markdown'): void
  (e: 'open-poster'): void
  (e: 'open-icon-picker', waypointId: string): void
  (e: 'open-add-waypoint'): void
  (e: 'open-edit-waypoint', waypointId: string): void
  (e: 'open-city-switch'): void
  (e: 'pick-coord', payload: { lng: number; lat: number; address?: string }): void
  (e: 'cancel-pick'): void
}>()

type Stage = 'collapsed' | 'half' | 'expanded'
const STAGES: Stage[] = ['collapsed', 'half', 'expanded']
const SWIPE_CHECKIN = 66
const SWIPE_OPEN_X = -144

const store = useTripStore()
const mapRef = ref<InstanceType<typeof TacticalMapCanvas> | null>(null)
const listScrollRef = ref<HTMLElement | null>(null)
const newPlaceName = ref('')
const pendingDeleteDay = ref<{ id: string; dayIndex: number; title: string; count: number } | null>(null)
const activeWaypoints = computed(() => store.activeDay.value?.waypoints || [])

function askDeleteDay(d: DayPlan) {
  pendingDeleteDay.value = { id: d.id, dayIndex: d.dayIndex, title: d.title, count: d.waypoints.length }
}

function confirmDeleteDay() {
  if (!pendingDeleteDay.value) return
  store.removeDay(pendingDeleteDay.value.id)
  pendingDeleteDay.value = null
}
const haptic = (ms = 12) => { try { navigator?.vibrate?.(ms) } catch {} }

const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const sheetStage = ref<Stage>('half')
const isSheetDragging = ref(false)
const dragHeightPx = ref<number | null>(null)
const snapH = computed(() => ({ collapsed: 94, half: Math.round(viewportH.value * 0.42), expanded: Math.round(viewportH.value * 0.78) }))
const currentSheetHeightPx = computed(() => dragHeightPx.value ?? snapH.value[sheetStage.value])
const mapSafeInsets = computed(() => ({ top: 72, right: 16, bottom: Math.min(currentSheetHeightPx.value + 16, Math.round(viewportH.value * 0.56)), left: 16 }))

let sStart = { x: 0, y: 0, baseH: 0 }, sAxis: '' | 'x' | 'y' = '', sLastY = 0, sLastT = 0, sVelY = 0, sMoved = false
const clampSheet = (h: number) => {
  const { collapsed: minH, expanded: maxH } = snapH.value
  return h < minH ? minH - (minH - h) * 0.25 : h > maxH ? maxH + (h - maxH) * 0.22 : h
}

function onSheetStart(e: TouchEvent) {
  if (e.touches.length !== 1) return
  const t = e.touches[0]
  sStart = { x: t.clientX, y: t.clientY, baseH: currentSheetHeightPx.value }
  sLastY = t.clientY; sLastT = performance.now(); sVelY = 0; sAxis = ''; sMoved = false
}

function onSheetMove(e: TouchEvent) {
  if (e.touches.length !== 1) return
  const t = e.touches[0], dx = t.clientX - sStart.x, dy = t.clientY - sStart.y
  if (!sAxis) { if (Math.hypot(dx, dy) < 7) return; sAxis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x' }
  if (sAxis === 'y') {
    e.preventDefault(); sMoved = true; isSheetDragging.value = true
    const now = performance.now()
    sVelY = (t.clientY - sLastY) / Math.max(1, now - sLastT)
    sLastY = t.clientY; sLastT = now
    dragHeightPx.value = clampSheet(sStart.baseH - dy)
  }
}

function onSheetEnd(e: TouchEvent) {
  const c = e.changedTouches[0]
  if (sAxis === 'x' && c) {
    const dx = c.clientX - sStart.x
    if (Math.abs(dx) > 48) switchDayByOffset(dx < 0 ? 1 : -1)
    sAxis = ''; return
  }
  if (sAxis === 'y' && dragHeightPx.value !== null) {
    const h = dragHeightPx.value, s = snapH.value, idx = STAGES.indexOf(sheetStage.value)
    if (sVelY < -0.45 && idx < 2) sheetStage.value = STAGES[idx + 1]
    else if (sVelY > 0.45 && idx > 0) sheetStage.value = STAGES[idx - 1]
    else sheetStage.value = STAGES.reduce((a, b) => Math.abs(h - s[b]) < Math.abs(h - s[a]) ? b : a)
    haptic(8)
  }
  isSheetDragging.value = false; dragHeightPx.value = null; sAxis = ''
}

function onSheetClick() {
  if (sMoved) { sMoved = false; return }
  sheetStage.value = STAGES[(STAGES.indexOf(sheetStage.value) + 1) % 3]
}

let lPull = false, lStartY = 0, lBaseH = 0
function onListStart(e: TouchEvent) {
  if (e.touches.length === 1 && (listScrollRef.value?.scrollTop ?? 0) <= 0) {
    lStartY = e.touches[0].clientY; lBaseH = currentSheetHeightPx.value; lPull = false
  }
}
function onListMove(e: TouchEvent) {
  if (e.touches.length !== 1 || activeSwipeRowId.value || (listScrollRef.value?.scrollTop ?? 0) > 0) return
  const dy = e.touches[0].clientY - lStartY
  if (dy > 14) { lPull = true; isSheetDragging.value = true; e.preventDefault(); dragHeightPx.value = clampSheet(lBaseH - dy) }
}
function onListEnd() {
  if (!lPull || dragHeightPx.value === null) return
  const h = dragHeightPx.value, s = snapH.value
  sheetStage.value = h < (s.collapsed + s.half) / 2 ? 'collapsed' : h < (s.half + s.expanded) / 2 ? 'half' : 'expanded'
  lPull = false; isSheetDragging.value = false; dragHeightPx.value = null
}

function switchDayByOffset(delta: number) {
  const days = store.state.trip.days
  const next = days[days.findIndex(d => d.id === store.activeDay.value?.id) + delta]
  if (!next) return
  haptic(14); store.setActiveDay(next.id)
  store.showToast(`已切换至 Day ${next.dayIndex} · ${next.title}`)
}

const rowOffsets = reactive<Record<string, number>>({})
const activeSwipeRowId = ref<string | null>(null)
const openActionRowId = ref<string | null>(null)
let rStart = { x: 0, y: 0, baseX: 0 }, rAxis: '' | 'x' | 'y' = '', rSwiped = false

function closeOpenRow(except?: string) {
  if (openActionRowId.value && openActionRowId.value !== except) {
    rowOffsets[openActionRowId.value] = 0; openActionRowId.value = null
  }
}
function onRowStart(e: TouchEvent, id: string) {
  if (e.touches.length !== 1) return
  closeOpenRow(id)
  const t = e.touches[0]
  rStart = { x: t.clientX, y: t.clientY, baseX: rowOffsets[id] ?? 0 }; rAxis = ''; rSwiped = false
}
function onRowMove(e: TouchEvent, id: string) {
  if (e.touches.length !== 1) return
  const t = e.touches[0], dx = t.clientX - rStart.x, dy = t.clientY - rStart.y
  if (!rAxis) { if (Math.hypot(dx, dy) < 8) return; rAxis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y' }
  if (rAxis === 'x') {
    e.preventDefault(); e.stopPropagation(); rSwiped = true; activeSwipeRowId.value = id
    rowOffsets[id] = Math.max(-168, Math.min(104, rStart.baseX + dx))
  }
}
function onRowEnd(id: string) {
  if (rAxis === 'x') {
    const x = rowOffsets[id] ?? 0
    if (x >= SWIPE_CHECKIN) { haptic(18); store.toggleCheckIn(id); rowOffsets[id] = 0; openActionRowId.value = null }
    else if (x <= -56) { rowOffsets[id] = SWIPE_OPEN_X; openActionRowId.value = id; haptic(10) }
    else { rowOffsets[id] = 0; if (openActionRowId.value === id) openActionRowId.value = null }
  }
  activeSwipeRowId.value = null; rAxis = ''
}
function onRowTap(id: string) {
  if (rSwiped) { rSwiped = false; return }
  if (openActionRowId.value === id) { rowOffsets[id] = 0; openActionRowId.value = null; return }
  closeOpenRow(); store.state.selectedWaypointId = id; mapRef.value?.focusWaypoint(id)
}
function editFromRow(id: string) { closeOpenRow(); rowOffsets[id] = 0; emit('open-edit-waypoint', id) }
function pickIconFromRow(id: string) { closeOpenRow(); rowOffsets[id] = 0; emit('open-icon-picker', id) }
function removeFromRow(id: string) { closeOpenRow(); delete rowOffsets[id]; haptic(16); store.removeWaypoint(id) }

async function handleDropPin(p: { lng: number; lat: number; name?: string; address?: string }) {
  const name = p.name || `地图标点 ${activeWaypoints.value.length + 1}`
  await store.addWaypoint({
    name, iconKey: inferGtaIcon(name), lng: p.lng, lat: p.lat,
    address: p.address || `${p.lng.toFixed(4)}, ${p.lat.toFixed(4)}`,
    note: '长按地图添加的坐标点', timeConstraint: { type: 'none' }, checkedIn: false
  }, false)
}

async function handleQuickAdd() {
  const name = newPlaceName.value.trim()
  if (!name) return
  const ok = await store.addWaypoint({
    name, iconKey: inferGtaIcon(name), lng: Number.NaN, lat: Number.NaN,
    note: '手动添加坐标点', timeConstraint: { type: 'none' }, checkedIn: false
  }, true)
  if (ok) newPlaceName.value = ''
}

const mobileAiOpen = ref(false), isAiDragging = ref(false), aiDragY = ref(0)
let aiStartY = 0
const closeAiModal = () => { mobileAiOpen.value = false; aiDragY.value = 0; isAiDragging.value = false }
const onAiStart = (e: TouchEvent) => { if (e.touches.length === 1) { aiStartY = e.touches[0].clientY; isAiDragging.value = true } }
const onAiMove = (e: TouchEvent) => {
  if (e.touches.length !== 1 || !isAiDragging.value) return
  const dy = e.touches[0].clientY - aiStartY
  if (dy > 0) { e.preventDefault(); aiDragY.value = dy }
}
const onAiEnd = () => {
  if (!isAiDragging.value) return
  if (aiDragY.value > 88) { haptic(10); closeAiModal() } else { aiDragY.value = 0; isAiDragging.value = false }
}

const onResize = () => { viewportH.value = window.innerHeight }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
</script>

<style scoped>
.mobile-shell{position:relative;width:100%;height:100%;overflow:hidden}
.mobile-top-island{position:absolute;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;z-index:20;border-radius:999px;padding:6px 8px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.m-day-scroll{display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none}
.m-day-scroll::-webkit-scrollbar{display:none}
.m-day-pill-wrap{display:inline-flex;align-items:center;border-radius:999px;border:1px solid transparent;flex-shrink:0}
.m-day-pill-wrap.active{background:rgba(168,85,247,.24);border-color:rgba(192,132,252,.45)}
.m-day-pill-wrap.active .m-day-pill{color:var(--text-primary)}
.m-day-pill{padding:6px 10px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--text-secondary);font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer}
.m-day-pill.city{background:var(--badge-bg);border-color:var(--divider);color:var(--text-primary)}
.m-day-del{width:18px;height:18px;margin-right:4px;border-radius:999px;border:none;background:transparent;color:var(--text-muted);font-size:13px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.m-day-del:hover{background:rgba(244,63,94,.24);color:#FDA4AF}
.m-empty{padding:18px 12px;border-radius:16px;border:1px dashed var(--glass-border);background:var(--badge-bg);display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12px;color:var(--text-secondary);text-align:center}
.m-top-actions{display:flex;gap:6px}
.icon-circle{width:32px;height:32px;border-radius:999px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:14px;cursor:pointer}
.bottom-sheet{position:absolute;left:10px;right:10px;bottom:max(10px,env(safe-area-inset-bottom));z-index:22;border-radius:28px;padding:10px 14px 14px;display:flex;flex-direction:column;gap:10px;transition:height .32s cubic-bezier(.22,1,.36,1);overflow:hidden}
.bottom-sheet.dragging,.m-wp-row.swiping,.mobile-ai-sheet.dragging{transition:none!important}
.sheet-handle-zone{cursor:grab;touch-action:none;flex-shrink:0}
.sheet-grabber{width:40px;height:4px;border-radius:999px;background:var(--text-muted);margin:0 auto 10px}
.sheet-summary{display:flex;justify-content:space-between;align-items:center;gap:8px}
.summary-left,.m-wp-info{min-width:0;flex:1}
.m-title{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-sub{font-size:11px;color:var(--text-secondary);margin-top:2px}
.swipe-hint{color:var(--text-muted)}
.sheet-quick-btns{display:flex;gap:6px;flex-shrink:0}
.liquid-pill.sm{padding:6px 11px;font-size:12px}
.gesture-tip{font-size:10.5px;color:var(--text-muted);text-align:center;padding:2px 0 4px}
.m-list{flex:1;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
.m-quick-add{display:flex;gap:6px;flex-shrink:0}
.m-list-items{display:flex;flex-direction:column;gap:8px}
.wp-move-move{transition:transform .38s cubic-bezier(.22,1,.36,1)}
.m-swipe-wrap{position:relative;border-radius:16px;overflow:hidden;flex-shrink:0}
.swipe-bg-left{position:absolute;inset:0;background:linear-gradient(90deg,rgba(16,185,129,.28),rgba(16,185,129,.08));display:flex;align-items:center;padding-left:16px;font-size:12.5px;font-weight:800;color:#6EE7B7;transition:background .16s ease}
.swipe-bg-left.armed{background:linear-gradient(90deg,rgba(16,185,129,.78),rgba(5,150,105,.48));color:#fff}
.swipe-bg-right{position:absolute;top:0;right:0;bottom:0;display:flex;align-items:stretch}
.swipe-act{width:48px;border:none;font-size:11.5px;font-weight:700;color:#fff;cursor:pointer}
.swipe-act.focus{background:rgba(56,189,248,.85)}
.swipe-act.icon{background:rgba(168,85,247,.88)}
.swipe-act.del{background:rgba(244,63,94,.88)}
.m-wp-row{position:relative;z-index:2;display:flex;align-items:center;gap:10px;padding:10px;border-radius:16px;background:var(--glass-bg-elevated);border:1px solid var(--divider);transition:transform .24s cubic-bezier(.22,1,.36,1),border-color .16s ease;will-change:transform}
.m-wp-row.selected{border-color:var(--gta-gps)}
.m-wp-row.checked{border-color:rgba(52,211,153,.45)}
.m-icon-tap{background:transparent;border:none;padding:0;cursor:pointer}
.m-wp-name{font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idx{color:var(--text-muted);margin-right:3px}
.m-wp-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.tag{font-size:10px;padding:1px 6px;border-radius:6px;font-weight:700}
.tag.start{background:rgba(16,185,129,.2);color:#6EE7B7}
.tag.end{background:rgba(244,63,94,.2);color:#FDA4AF}
.tag.time{background:rgba(168,85,247,.22);color:#E9D5FF}
.tag.done{background:rgba(52,211,153,.18);color:#34D399}
.m-checkin-pill{padding:7px 12px;border-radius:999px;border:1px solid var(--glass-border);background:var(--glass-bg);color:var(--text-primary);font-size:12px;font-weight:700;cursor:pointer;flex-shrink:0}
.m-checkin-pill.done{background:#10B981;color:#052E16;border-color:#34D399}
.mobile-ai-sheet{width:100%;max-width:520px;height:78vh;border-radius:26px;padding:10px 16px 16px;display:flex;flex-direction:column;transition:transform .26s cubic-bezier(.22,1,.36,1)}
.ai-drag-bar{padding:4px 0 8px;cursor:grab;touch-action:none;flex-shrink:0}
.ai-body-wrap{flex:1;min-height:0}
</style>
