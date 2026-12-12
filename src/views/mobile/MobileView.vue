<template>
  <div class="mobile-shell">
    <TacticalMapCanvas
      ref="mapRef"
      :waypoints="activeWaypoints"
      :selected-waypoint-id="store.state.selectedWaypointId"
      :theme="store.state.settings.mapTheme"
      :map-mode="store.state.settings.mapMode"
      :amap-key="store.amapAuth.value.key"
      :amap-security-code="store.amapAuth.value.securityCode"
      :amap-service-host="store.amapAuth.value.serviceHost"
      :replay-tick="store.state.replayTick"
      :city-name="store.activeCity.value"
      :map-scope="store.activeScope.value"
      :route-drawn="!!store.activeDay.value?.routeDrawn"
      :city-center="store.activeCenter.value"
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
      <div class="m-day-scroll" @touchstart.stop>
        <div
          v-for="s in store.state.trip.stops"
          :key="s.id"
          class="m-day-pill-wrap"
          :class="{ active: s.id === store.activeStop.value?.id }"
        >
          <button class="m-day-pill" @click="store.setActiveStop(s.id)">
            <span class="m-scope-dot" :class="s.scope">{{ s.scope === 'province' ? '省' : '市' }}</span>
            {{ s.name }}
          </button>
          <button
            v-if="store.state.trip.stops.length > 1"
            type="button"
            class="m-day-del"
            :title="`移除站点 ${s.name}`"
            @click.stop="pendingDeleteStop = { id: s.id, name: s.name, daysCount: s.days.length }"
          >×</button>
        </div>
      </div>
      <div class="m-top-right">
        <button
          v-if="store.state.trip.stops.length < MAX_STOPS"
          type="button"
          class="m-day-pill add-stop"
          title="新增站点"
          @click="$emit('open-city-switch', 'add')"
        >+ 站</button>
        <div class="m-top-actions">
          <button class="icon-circle" title="DeepSeek AI" @click="mobileAiOpen = true">✦</button>
          <button class="icon-circle" title="行程导入/导出" @click="$emit('open-markdown')">📄</button>
          <button class="icon-circle" title="导出海报" @click="$emit('open-poster')">🖼</button>
          <button class="icon-circle" title="设置" @click="$emit('open-settings')">⚙</button>
        </div>
      </div>
    </header>

    <section class="bottom-sheet liquid-glass-elevated" :class="[sheetStage, { dragging: isSheetDragging }]" :style="{ height: `${currentSheetHeightPx}px` }">
      <div class="sheet-handle-zone" @touchstart="onSheetStart" @touchmove="onSheetMove" @touchend="onSheetEnd" @touchcancel="onSheetEnd" @click="onSheetClick">
        <div class="sheet-grabber" />
        <div class="sheet-summary">
          <div class="summary-left">
            <div class="m-title">{{ store.activeTitle.value }}</div>
            <div class="m-sub mono">
              {{ store.checkedCount.value }}/{{ store.totalCount.value }} 打卡 ·
              {{ store.activeDay.value?.routeDrawn ? `${store.activeDayDistanceKm.value} km` : '未绘线' }}
            </div>
          </div>
          <div class="sheet-quick-btns" @click.stop @touchstart.stop>
            <button class="liquid-pill primary sm" @click="store.optimizeCurrentDay()">⚡ 优化路线</button>
            <button class="liquid-pill sm" @click="$emit('open-city-switch', 'edit')">编辑</button>
          </div>
        </div>
      </div>

      <div v-show="currentSheetHeightPx > 120" class="m-subday-row" @touchstart.stop>
        <div class="m-subday-bar">
          <div v-for="d in store.activeStopDays.value" :key="d.id" class="m-day-pill-wrap" :class="{ active: d.id === store.activeDay.value?.id }">
            <button class="m-day-pill" @click="store.setActiveDay(d.id)">D{{ d.dayIndex }} · {{ d.date.slice(5) }}</button>
            <button v-if="store.activeStopDays.value.length > 1" type="button" class="m-day-del" :title="`删除 Day ${d.dayIndex}`" @click.stop="askDeleteDay(d)">×</button>
          </div>
        </div>
        <button v-if="store.activeStopDays.value.length < MAX_DAYS" type="button" class="m-day-pill add-day" title="新增一天" @click="store.addDay()">+</button>
      </div>

      <div v-show="currentSheetHeightPx > 120" ref="listScrollRef" class="m-list" @touchstart="onListStart" @touchmove="onListMove" @touchend="onListEnd" @touchcancel="onListEnd">
        <QuickAddPlace placement="down" placeholder="搜索并添加地点…" @added="id => id && mapRef?.focusWaypoint(id)" />
        <div v-if="!activeWaypoints.length" class="m-empty"><span>暂无地点，搜索或长按地图添加</span></div>

        <TransitionGroup v-else name="wp-move" tag="div" class="m-list-items">
          <div
            v-for="(wp, idx) in activeWaypoints"
            :key="wp.id"
            class="m-wp-row"
            :class="{ checked: wp.checkedIn, selected: store.state.selectedWaypointId === wp.id }"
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
            <button class="m-delete-btn" title="删除地点" @click.stop="pendingDeleteWp = { id: wp.id, name: wp.name }">删除</button>
          </div>
        </TransitionGroup>
      </div>
    </section>

    <div v-if="mobileAiOpen" class="modal-backdrop" @click.self="closeAiModal">
      <div class="mobile-ai-sheet liquid-glass-elevated" :class="{ dragging: isAiDragging }" :style="{ transform: `translate3d(0, ${aiDragY}px, 0)` }">
        <div class="ai-drag-bar" @touchstart="onAiStart" @touchmove="onAiMove" @touchend="onAiEnd" @touchcancel="onAiEnd"><div class="sheet-grabber" /></div>
        <div class="ai-body-wrap"><AiChatPanel :closable="true" @close="closeAiModal" /></div>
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

    <ConfirmModal
      v-if="pendingDeleteStop"
      :title="`确认移除站点「${pendingDeleteStop.name}」？`"
      :message="`移除「${pendingDeleteStop.name}」将会删除该站点下全部 ${pendingDeleteStop.daysCount} 天日程与地点，且无法恢复。`"
      confirm-text="确认移除站点"
      @confirm="confirmDeleteStop"
      @cancel="pendingDeleteStop = null"
    />

    <ConfirmModal
      v-if="pendingDeleteWp"
      title="确认删除地点？"
      :message="`将从当前日程中移除「${pendingDeleteWp.name}」，是否继续？`"
      confirm-text="确认删除"
      @confirm="confirmDeleteWp"
      @cancel="pendingDeleteWp = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import QuickAddPlace from '@/components/glass/QuickAddPlace.vue'
import TacticalMapCanvas from '@/components/map/TacticalMapCanvas.vue'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import { useTripViewActions } from '@/core/useTripViewActions'

const MAX_DAYS = SECURITY_CONFIG.limits.maxDaysPerTrip
const MAX_STOPS = SECURITY_CONFIG.limits.maxStopsPerTrip

const AiChatPanel = defineAsyncComponent(() => import('@/components/glass/AiChatPanel.vue'))
defineProps<{ pickingLabel?: string | null }>()
defineEmits<{
  (e: 'open-settings'): void; (e: 'open-markdown'): void; (e: 'open-poster'): void
  (e: 'open-icon-picker', waypointId: string): void; (e: 'open-add-waypoint'): void; (e: 'open-edit-waypoint', waypointId: string): void
  (e: 'open-city-switch', mode?: 'add' | 'edit'): void
  (e: 'pick-coord', payload: { lng: number; lat: number; address?: string }): void; (e: 'cancel-pick'): void
}>()

type Stage = 'collapsed' | 'half' | 'expanded'
const STAGES: Stage[] = ['collapsed', 'half', 'expanded']
const { store, pendingDeleteDay, activeWaypoints, askDeleteDay, confirmDeleteDay, handleDropPin } = useTripViewActions()
const mapRef = ref<InstanceType<typeof TacticalMapCanvas> | null>(null), listScrollRef = ref<HTMLElement | null>(null)
const pendingDeleteWp = ref<{ id: string; name: string } | null>(null)
const pendingDeleteStop = ref<{ id: string; name: string; daysCount: number } | null>(null)
const haptic = (ms = 12) => { try { navigator?.vibrate?.(ms) } catch {} }

const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const sheetStage = ref<Stage>('half'), isSheetDragging = ref(false), dragHeightPx = ref<number | null>(null)
const snapH = computed(() => ({ collapsed: 94, half: Math.round(viewportH.value * 0.42), expanded: Math.round(viewportH.value * 0.78) }))
const currentSheetHeightPx = computed(() => dragHeightPx.value ?? snapH.value[sheetStage.value])
const mapSafeInsets = computed(() => ({ top: 72, right: 16, bottom: Math.min(currentSheetHeightPx.value + 16, Math.round(viewportH.value * 0.56)), left: 16 }))

let sStart = { x: 0, y: 0, baseH: 0 }, sDraggingY = false, sLastY = 0, sLastT = 0, sVelY = 0, sMoved = false
const clampSheet = (h: number) => { const { collapsed: minH, expanded: maxH } = snapH.value; return h < minH ? minH - (minH - h) * 0.25 : h > maxH ? maxH + (h - maxH) * 0.22 : h }
function onSheetStart(e: TouchEvent) { if (e.touches.length !== 1) return; const t = e.touches[0]; sStart = { x: t.clientX, y: t.clientY, baseH: currentSheetHeightPx.value }; sLastY = t.clientY; sLastT = performance.now(); sVelY = 0; sDraggingY = false; sMoved = false }
function onSheetMove(e: TouchEvent) {
  if (e.touches.length !== 1) return
  const t = e.touches[0], dx = t.clientX - sStart.x, dy = t.clientY - sStart.y
  if (!sDraggingY) {
    if (Math.hypot(dx, dy) < 7) return
    if (Math.abs(dy) < Math.abs(dx)) return
    sDraggingY = true
  }
  e.preventDefault(); sMoved = true; isSheetDragging.value = true
  const now = performance.now()
  sVelY = (t.clientY - sLastY) / Math.max(1, now - sLastT)
  sLastY = t.clientY; sLastT = now
  dragHeightPx.value = clampSheet(sStart.baseH - dy)
}
function onSheetEnd() {
  if (sDraggingY && dragHeightPx.value !== null) {
    const h = dragHeightPx.value, s = snapH.value, idx = STAGES.indexOf(sheetStage.value)
    sheetStage.value = sVelY < -0.45 && idx < 2 ? STAGES[idx + 1] : sVelY > 0.45 && idx > 0 ? STAGES[idx - 1] : STAGES.reduce((a, b) => (Math.abs(h - s[b]) < Math.abs(h - s[a]) ? b : a))
    haptic(8)
  }
  isSheetDragging.value = false; dragHeightPx.value = null; sDraggingY = false
}
const onSheetClick = () => { if (sMoved) { sMoved = false; return } sheetStage.value = STAGES[(STAGES.indexOf(sheetStage.value) + 1) % 3] }

let lPull = false, lStartY = 0, lBaseH = 0
const onListStart = (e: TouchEvent) => { if (e.touches.length === 1 && (listScrollRef.value?.scrollTop ?? 0) <= 0) { lStartY = e.touches[0].clientY; lBaseH = currentSheetHeightPx.value; lPull = false } }
function onListMove(e: TouchEvent) { if (e.touches.length !== 1 || (listScrollRef.value?.scrollTop ?? 0) > 0) return; const dy = e.touches[0].clientY - lStartY; if (dy > 14) { lPull = true; isSheetDragging.value = true; e.preventDefault(); dragHeightPx.value = clampSheet(lBaseH - dy) } }
function onListEnd() { if (!lPull || dragHeightPx.value === null) return; const h = dragHeightPx.value, s = snapH.value; sheetStage.value = h < (s.collapsed + s.half) / 2 ? 'collapsed' : h < (s.half + s.expanded) / 2 ? 'half' : 'expanded'; lPull = false; isSheetDragging.value = false; dragHeightPx.value = null }

function onRowTap(id: string) {
  store.state.selectedWaypointId = id
  mapRef.value?.focusWaypoint(id)
}
function confirmDeleteWp() {
  if (!pendingDeleteWp.value) return
  haptic(16)
  store.removeWaypoint(pendingDeleteWp.value.id)
  pendingDeleteWp.value = null
}
function confirmDeleteStop() {
  if (!pendingDeleteStop.value) return
  haptic(16)
  store.removeStop(pendingDeleteStop.value.id)
  pendingDeleteStop.value = null
}

const mobileAiOpen = ref(false), isAiDragging = ref(false), aiDragY = ref(0)
let aiStartY = 0
const closeAiModal = () => { mobileAiOpen.value = false; aiDragY.value = 0; isAiDragging.value = false }
const onAiStart = (e: TouchEvent) => { if (e.touches.length === 1) { aiStartY = e.touches[0].clientY; isAiDragging.value = true } }
const onAiMove = (e: TouchEvent) => { if (e.touches.length === 1 && isAiDragging.value) { const dy = e.touches[0].clientY - aiStartY; if (dy > 0) { e.preventDefault(); aiDragY.value = dy } } }
const onAiEnd = () => { if (!isAiDragging.value) return; if (aiDragY.value > 88) { haptic(10); closeAiModal() } else { aiDragY.value = 0; isAiDragging.value = false } }

const onResize = () => { viewportH.value = window.innerHeight }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
</script>

<style scoped>
.mobile-shell{position:relative;width:100%;height:100%;overflow:hidden}
.mobile-top-island{position:absolute;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;z-index:20;border-radius:999px;padding:6px 8px;display:flex;align-items:center;justify-content:space-between;gap:6px;overflow:hidden}
.m-day-scroll{flex:1;min-width:0;display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;touch-action:pan-x}
.m-subday-row{display:flex;align-items:center;gap:6px;flex-shrink:0}
.m-subday-bar{flex:1;min-width:0;display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;touch-action:pan-x}
.m-day-scroll::-webkit-scrollbar,.m-subday-bar::-webkit-scrollbar{display:none}
.m-top-right{display:flex;align-items:center;gap:6px;flex-shrink:0;padding-left:6px;border-left:1px solid var(--divider)}
.m-day-pill-wrap{display:inline-flex;align-items:center;border-radius:999px;border:1px solid transparent;flex-shrink:0}
.m-day-pill-wrap.active{background:rgba(168,85,247,.24);border-color:rgba(192,132,252,.45)}
.m-day-pill-wrap.active .m-day-pill{color:var(--text-primary)}
.m-day-pill{display:inline-flex;align-items:center;gap:4px;padding:6px 10px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--text-secondary);font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer;flex-shrink:0}
.m-day-pill.city{background:var(--badge-bg);border-color:var(--divider);color:var(--text-primary)}
.m-day-pill.add-stop{padding:5px 9px;border:1px dashed rgba(192,132,252,.5);color:#D8B4FE;background:rgba(168,85,247,.1)}
.m-day-pill.add-day{padding:5px 10px;border:1px dashed var(--divider);background:var(--badge-bg)}
.m-scope-dot{font-size:9.5px;font-weight:800;padding:1px 4px;border-radius:4px;background:rgba(56,189,248,.22);color:#7DD3FC}
.m-scope-dot.province{background:rgba(251,191,36,.22);color:#FDE68A}
.m-day-del{width:18px;height:18px;margin-right:4px;border-radius:999px;border:none;background:transparent;color:var(--text-muted);font-size:13px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.m-day-del:hover{background:rgba(244,63,94,.24);color:#FDA4AF}
.m-empty{padding:18px 12px;border-radius:16px;border:1px dashed var(--glass-border);background:var(--badge-bg);display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12px;color:var(--text-secondary);text-align:center}
.m-top-actions{display:flex;gap:5px;flex-shrink:0}
.icon-circle{width:32px;height:32px;border-radius:999px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:14px;cursor:pointer}
.bottom-sheet{position:absolute;left:10px;right:10px;bottom:max(10px,env(safe-area-inset-bottom));z-index:22;border-radius:28px;padding:10px 14px 14px;display:flex;flex-direction:column;gap:8px;transition:height .32s cubic-bezier(.22,1,.36,1);overflow:hidden}
.bottom-sheet.dragging,.mobile-ai-sheet.dragging{transition:none!important}
.sheet-handle-zone{cursor:grab;touch-action:none;flex-shrink:0}
.sheet-grabber{width:40px;height:4px;border-radius:999px;background:var(--text-muted);margin:0 auto 10px}
.sheet-summary{display:flex;justify-content:space-between;align-items:center;gap:8px}
.summary-left,.m-wp-info{min-width:0;flex:1}
.m-title{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-sub{font-size:11px;color:var(--text-secondary);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sheet-quick-btns{display:flex;gap:6px;flex-shrink:0}
.liquid-pill.sm{padding:6px 11px;font-size:12px}
.m-list{flex:1;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
.m-list-items{display:flex;flex-direction:column;gap:8px}
.m-wp-row{display:flex;align-items:center;gap:10px;padding:10px;border-radius:16px;background:#181F2C;border:1px solid var(--divider);cursor:pointer;transition:border-color .16s,background .16s}
:global([data-theme="light"]) .m-wp-row{background:#F5F8FC}
.m-wp-row.selected{border-color:var(--gta-gps);background:rgba(168,85,247,.14)}
.m-wp-row.checked{border-color:rgba(52,211,153,.45)}
.m-icon-tap{background:transparent;border:none;padding:0;cursor:pointer;flex-shrink:0}
.m-wp-name{font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.idx{color:var(--text-muted);margin-right:3px}
.m-wp-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.tag{font-size:10px;padding:1px 6px;border-radius:6px;font-weight:700}
.tag.start{background:rgba(16,185,129,.2);color:#6EE7B7}
.tag.end{background:rgba(244,63,94,.2);color:#FDA4AF}
.tag.time{background:rgba(168,85,247,.22);color:#E9D5FF}
.tag.done{background:rgba(52,211,153,.18);color:#34D399}
.m-delete-btn{padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;border:1px solid rgba(251,113,133,.5);background:rgba(244,63,94,.2);color:#FDA4AF;cursor:pointer;flex-shrink:0;transition:all .16s}
.m-delete-btn:active{background:#F43F5E;border-color:#FB7185;color:#fff}
:global([data-theme="light"]) .m-delete-btn{background:rgba(244,63,94,.12);border-color:rgba(225,29,72,.38);color:#E11D48}
:global([data-theme="light"]) .m-delete-btn:active{background:#E11D48;border-color:#E11D48;color:#fff}
.mobile-ai-sheet{width:100%;max-width:520px;height:78vh;border-radius:26px;padding:10px 16px 16px;display:flex;flex-direction:column;transition:transform .26s cubic-bezier(.22,1,.36,1)}
.ai-drag-bar{padding:4px 0 8px;cursor:grab;touch-action:none;flex-shrink:0}
.ai-body-wrap{flex:1;min-height:0}
</style>
