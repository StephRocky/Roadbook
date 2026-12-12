<template>
  <div class="desktop-shell">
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
      :safe-insets="desktopSafeInsets"
      :picking-label="pickingLabel"
      @select-waypoint="id => (store.state.selectedWaypointId = id)"
      @toggle-checkin="store.toggleCheckIn"
      @open-icon-picker="id => $emit('open-icon-picker', id)"
      @edit-waypoint="id => $emit('open-edit-waypoint', id)"
      @drop-pin="handleDropPin"
      @pick-coord="p => $emit('pick-coord', p)"
      @cancel-pick="$emit('cancel-pick')"
    />

    <header class="top-hud liquid-glass">
      <div class="hud-left">
        <div class="brand-tag">
          <span class="brand-dot" /><span class="brand-name">RoadBook</span>
        </div>
        <div class="stop-tabs-bar">
          <button v-if="canScrollStopsLeft" type="button" class="day-scroll-btn" title="向左滚动站点" @click="scrollStopTabs(-160)">‹</button>
          <div ref="stopTabsRef" class="stop-tabs" @scroll="updateStopTabsScroll" @wheel.prevent="onStopTabsWheel">
            <div
              v-for="s in store.state.trip.stops"
              :key="s.id"
              class="stop-tab-wrap"
              :class="{ active: s.id === store.activeStop.value?.id }"
            >
              <button class="stop-tab" @click="store.setActiveStop(s.id)">
                <span class="scope-badge" :class="s.scope">{{ s.scope === 'province' ? '省' : '市' }}</span>
                <span>{{ s.name }}</span>
              </button>
              <button
                v-if="store.state.trip.stops.length > 1"
                type="button"
                class="tab-del-btn"
                :title="`移除站点 ${s.name}`"
                @click.stop="pendingDeleteStop = { id: s.id, name: s.name, daysCount: s.days.length }"
              >×</button>
            </div>
          </div>
          <button v-if="canScrollStopsRight" type="button" class="day-scroll-btn" title="向右滚动站点" @click="scrollStopTabs(160)">›</button>
          <button
            v-if="store.state.trip.stops.length < MAX_STOPS"
            class="stop-tab add-stop"
            title="新增下一个城市/省级站点"
            @click="$emit('open-city-switch', 'add')"
          >+ 添加站点</button>
        </div>
      </div>

      <div class="hud-right">
        <span class="stat-chip mono">
          {{ store.checkedCount.value }}/{{ store.totalCount.value }} 已打卡 ·
          {{ store.activeDay.value?.routeDrawn ? `${store.activeDayDistanceKm.value} km` : '未绘线' }}
        </span>
        <button class="liquid-pill primary" @click="store.optimizeCurrentDay()">⚡ 优化路线</button>
        <button class="liquid-pill" @click="store.triggerReplay()">▶ 点亮重播</button>
        <button class="liquid-pill" @click="$emit('open-markdown')">📄 行程导入/导出</button>
        <button class="liquid-pill" @click="$emit('open-poster')">🖼 导出海报</button>
        <button class="liquid-pill" @click="aiOpen = !aiOpen">✦ DeepSeek</button>
        <button class="liquid-pill" @click="$emit('open-settings')">⚙ 设置</button>
      </div>
    </header>

    <aside class="left-sidebar liquid-glass">
      <div class="sidebar-head">
        <div class="sidebar-title-wrap">
          <div class="trip-title">{{ store.activeTitle.value }}</div>
          <div class="trip-date mono">{{ store.activeCity.value }} · {{ store.activeDay.value?.date }}</div>
        </div>
        <button class="liquid-btn" @click="$emit('open-city-switch', 'edit')">编辑</button>
      </div>

      <div class="day-tabs-bar">
        <button v-if="canScrollDaysLeft" type="button" class="day-scroll-btn" title="向左滚动日程" @click="scrollDayTabs(-140)">‹</button>
        <div ref="dayTabsRef" class="day-tabs" @scroll="updateDayTabsScroll" @wheel.prevent="onDayTabsWheel">
          <div v-for="d in store.activeStopDays.value" :key="d.id" class="day-tab-wrap" :class="{ active: d.id === store.activeDay.value?.id }">
            <button class="day-tab" @click="store.setActiveDay(d.id)">D{{ d.dayIndex }} · {{ d.date.slice(5) }}</button>
            <button v-if="store.activeStopDays.value.length > 1" type="button" class="tab-del-btn" :title="`删除 Day ${d.dayIndex}`" @click.stop="askDeleteDay(d)">×</button>
          </div>
        </div>
        <button v-if="canScrollDaysRight" type="button" class="day-scroll-btn" title="向右滚动日程" @click="scrollDayTabs(140)">›</button>
        <button v-if="store.activeStopDays.value.length < MAX_DAYS" type="button" class="day-tab add-day" title="为当前站点新增一天" @click="handleAddDay">+</button>
      </div>

      <TransitionGroup name="wp-move" tag="div" class="waypoint-list">
        <div v-if="!activeWaypoints.length" key="empty-day" class="empty-day-box">
          <div class="empty-title">当前日程还是空白</div>
          <div class="empty-sub">在下方输入地点名回车快加，或长按右侧地图任意位置直接点亮坐标</div>
        </div>
        <div v-for="(wp, idx) in activeWaypoints" :key="wp.id" class="wp-card" :class="{ checked: wp.checkedIn, selected: store.state.selectedWaypointId === wp.id }" @click="selectAndFocus(wp.id)">
          <button class="icon-btn" title="点击更换图标" @click.stop="$emit('open-icon-picker', wp.id)">
            <GtaIcon :icon-key="wp.iconKey" :checked="wp.checkedIn" :size="34" :show-badge="true" />
          </button>
          <div class="wp-body">
            <div class="wp-title-row"><span class="wp-index mono">{{ String(idx + 1).padStart(2, '0') }}</span><span class="wp-name">{{ wp.name }}</span></div>
            <div class="wp-meta">
              <span v-if="wp.isStart" class="pill start">起点</span>
              <span v-if="wp.isEnd" class="pill end">终点</span>
              <span v-if="wp.timeConstraint.label" class="pill time">@{{ wp.timeConstraint.label }}</span>
              <span v-if="wp.checkedInAt" class="pill done mono">✓ {{ wp.checkedInAt }}</span>
            </div>
            <div v-if="wp.note" class="wp-note">{{ wp.note }}</div>
          </div>
          <button class="delete-btn" title="删除地点" @click.stop="store.removeWaypoint(wp.id)">删除</button>
        </div>
      </TransitionGroup>

      <QuickAddPlace placement="up" placeholder="输入地点名搜索候选并添加，回车检索…" @added="id => id && mapRef?.focusWaypoint(id)" />
    </aside>

    <transition name="slide-right">
      <aside v-if="aiOpen" class="right-drawer liquid-glass"><AiChatPanel :closable="true" @close="aiOpen = false" /></aside>
    </transition>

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
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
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

const { store, pendingDeleteDay, activeWaypoints, askDeleteDay, confirmDeleteDay, handleDropPin } = useTripViewActions()
const mapRef = ref<InstanceType<typeof TacticalMapCanvas> | null>(null), aiOpen = ref(false)
const dayTabsRef = ref<HTMLElement | null>(null)
const stopTabsRef = ref<HTMLElement | null>(null)
const canScrollDaysLeft = ref(false), canScrollDaysRight = ref(false)
const canScrollStopsLeft = ref(false), canScrollStopsRight = ref(false)
const pendingDeleteStop = ref<{ id: string; name: string; daysCount: number } | null>(null)
const desktopSafeInsets = computed(() => ({ top: 84, right: aiOpen.value ? 392 : 28, bottom: 24, left: 380 }))
const selectAndFocus = (id: string) => { store.state.selectedWaypointId = id; mapRef.value?.focusWaypoint(id) }

function updateDayTabsScroll() {
  const el = dayTabsRef.value
  if (!el) { canScrollDaysLeft.value = false; canScrollDaysRight.value = false; return }
  canScrollDaysLeft.value = el.scrollLeft > 2
  canScrollDaysRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
}
function scrollDayTabs(delta: number) {
  dayTabsRef.value?.scrollBy({ left: delta, behavior: 'smooth' })
}
function onDayTabsWheel(e: WheelEvent) {
  const el = dayTabsRef.value
  if (!el) return
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  if (delta !== 0) { el.scrollLeft += delta; updateDayTabsScroll() }
}
function updateStopTabsScroll() {
  const el = stopTabsRef.value
  if (!el) { canScrollStopsLeft.value = false; canScrollStopsRight.value = false; return }
  canScrollStopsLeft.value = el.scrollLeft > 2
  canScrollStopsRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
}
function scrollStopTabs(delta: number) {
  stopTabsRef.value?.scrollBy({ left: delta, behavior: 'smooth' })
}
function onStopTabsWheel(e: WheelEvent) {
  const el = stopTabsRef.value
  if (!el) return
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  if (delta !== 0) { el.scrollLeft += delta; updateStopTabsScroll() }
}
function handleAddDay() {
  store.addDay()
  nextTick(() => {
    const el = dayTabsRef.value
    if (el) el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
    updateDayTabsScroll()
  })
}
watch(() => [store.activeStop.value?.id, store.activeStopDays.value.length], () => nextTick(updateDayTabsScroll))
watch(() => store.state.trip.stops.map(s => `${s.id}:${s.name}`).join('|'), () => nextTick(updateStopTabsScroll))
onMounted(() => nextTick(() => { updateDayTabsScroll(); updateStopTabsScroll() }))

function confirmDeleteStop() {
  if (!pendingDeleteStop.value) return
  store.removeStop(pendingDeleteStop.value.id)
  pendingDeleteStop.value = null
}
</script>

<style scoped>
.desktop-shell{position:relative;width:100%;height:100%;overflow:hidden}
.top-hud{position:absolute;top:16px;left:16px;right:16px;z-index:20;border-radius:22px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;overflow:hidden}
.hud-left{flex:1;min-width:0;display:flex;align-items:center;gap:8px;flex-wrap:nowrap}
.hud-right{display:flex;align-items:center;gap:8px;flex-shrink:0;flex-wrap:nowrap;padding-left:10px;border-left:1px solid var(--divider)}
.brand-tag{display:inline-flex;align-items:center;gap:7px;padding-right:10px;border-right:1px solid var(--divider);flex-shrink:0}
.brand-dot{width:10px;height:10px;border-radius:50%;background:var(--gta-gps);box-shadow:0 0 10px var(--gta-gps)}
.brand-name{font-weight:800;letter-spacing:.9px;font-size:14px}
.stop-tabs-bar{flex:1;min-width:0;display:flex;align-items:center;gap:5px}
.stop-tabs{flex:1;min-width:0;display:flex;align-items:center;gap:5px;overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none}
.stop-tabs::-webkit-scrollbar{display:none}
.stop-tab-wrap{display:inline-flex;align-items:center;border-radius:999px;border:1px solid var(--divider);background:var(--badge-bg);flex-shrink:0;transition:all .16s}
.stop-tab-wrap.active{background:rgba(168,85,247,.22);border-color:rgba(192,132,252,.55)}
.stop-tab-wrap.active .stop-tab{color:var(--text-primary)}
.stop-tab{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--text-secondary);font-size:12.5px;font-weight:700;white-space:nowrap;cursor:pointer;flex-shrink:0;transition:all .16s}
.stop-tab.add-stop{border:1px dashed rgba(192,132,252,.55);color:#D8B4FE;background:rgba(168,85,247,.1);flex-shrink:0}
.stop-tab.add-stop:hover{background:rgba(168,85,247,.22);color:var(--text-primary)}
.stop-tab.new-trip-btn{border:1px solid var(--divider);background:var(--badge-bg);font-size:11.5px;color:var(--text-secondary)}
.stop-tab.new-trip-btn:hover{border-color:var(--glass-border);color:var(--text-primary)}
.scope-badge{font-size:10px;font-weight:800;padding:1px 5px;border-radius:5px;background:rgba(56,189,248,.2);color:#7DD3FC}
.scope-badge.province{background:rgba(251,191,36,.22);color:#FDE68A}
:global([data-theme="light"]) .scope-badge{color:#0369A1}
:global([data-theme="light"]) .scope-badge.province{color:#B45309}
:global([data-theme="light"]) .stop-tab.add-stop{color:#7C3AED}
.day-tabs-bar{display:flex;align-items:center;gap:5px;flex-shrink:0}
.day-tabs{flex:1;min-width:0;display:flex;align-items:center;gap:5px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none}
.day-tabs::-webkit-scrollbar{display:none}
.day-scroll-btn{width:24px;height:26px;border-radius:999px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:15px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;transition:all .15s}
.day-scroll-btn:hover{border-color:var(--gta-gps);color:var(--text-primary);background:rgba(168,85,247,.18)}
.day-tab-wrap{display:inline-flex;align-items:center;border-radius:999px;border:1px solid transparent;background:var(--badge-bg);flex-shrink:0;transition:all .16s}
.day-tab-wrap.active{background:rgba(168,85,247,.22);border-color:rgba(192,132,252,.5)}
.day-tab-wrap.active .day-tab{color:var(--text-primary)}
.day-tab{padding:5px 10px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--text-secondary);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .16s}
.tab-del-btn{width:18px;height:18px;margin-right:4px;border-radius:999px;border:none;background:transparent;color:var(--text-muted);font-size:13px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.tab-del-btn:hover{background:rgba(244,63,94,.24);color:#FDA4AF}
.day-tab.add-day{padding:5px 10px;border:1px dashed var(--divider);background:var(--badge-bg);flex-shrink:0}
.day-tab.add-day:hover{border-color:var(--gta-gps);color:var(--text-primary);background:rgba(168,85,247,.16)}
.empty-day-box{padding:24px 14px;border-radius:18px;border:1px dashed var(--glass-border);background:var(--badge-bg);display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px}
.empty-title{font-size:14px;font-weight:700}
.empty-sub{font-size:11.5px;color:var(--text-secondary);line-height:1.5}
.stat-chip{font-size:11.5px;color:var(--text-secondary);padding:5px 10px;border-radius:999px;background:var(--badge-bg)}
.left-sidebar{position:absolute;top:84px;left:16px;bottom:18px;width:348px;z-index:15;border-radius:26px;padding:16px;display:flex;flex-direction:column;gap:10px}
.sidebar-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.trip-title{font-size:16px;font-weight:700}
.trip-date{font-size:11.5px;color:var(--text-muted);margin-top:2px}
.waypoint-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:9px;padding-right:4px}
.wp-card{display:flex;align-items:center;gap:10px;padding:11px;border-radius:18px;background:var(--badge-bg);border:1px solid var(--divider);cursor:pointer;transition:all .18s}
.wp-card:hover{border-color:var(--glass-border)}
.wp-card.selected{border-color:var(--gta-gps);background:rgba(168,85,247,.14)}
.wp-card.checked{border-color:rgba(52,211,153,.42)}
.icon-btn{background:transparent;border:none;padding:0;cursor:pointer}
.wp-body{flex:1;min-width:0}
.wp-title-row{display:flex;align-items:center;gap:6px}
.wp-index{font-size:10.5px;color:var(--text-muted)}
.wp-name{font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wp-meta{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
.pill{font-size:10.5px;padding:1px 6px;border-radius:6px;font-weight:700}
.pill.start{background:rgba(16,185,129,.2);color:#6EE7B7}
.pill.end{background:rgba(244,63,94,.2);color:#FDA4AF}
.pill.time{background:rgba(168,85,247,.22);color:#E9D5FF}
.pill.done{background:rgba(52,211,153,.18);color:#34D399}
.wp-note{margin-top:4px;font-size:11.5px;color:var(--text-secondary);line-height:1.4}
.delete-btn{padding:6px 11px;border-radius:999px;font-size:11.5px;font-weight:700;border:1px solid rgba(251,113,133,.5);background:rgba(244,63,94,.2);color:#FDA4AF;cursor:pointer;flex-shrink:0;transition:all .16s}
.delete-btn:hover{background:#F43F5E;border-color:#FB7185;color:#fff}
:global([data-theme="light"]) .delete-btn{background:rgba(244,63,94,.12);border-color:rgba(225,29,72,.38);color:#E11D48}
:global([data-theme="light"]) .delete-btn:hover{background:#E11D48;border-color:#E11D48;color:#fff}
.right-drawer{position:absolute;top:84px;right:16px;bottom:54px;width:360px;z-index:16;border-radius:26px;padding:16px}
.slide-right-enter-active,.slide-right-leave-active{transition:all .26s cubic-bezier(.22,1,.36,1)}
.slide-right-enter-from,.slide-right-leave-to{opacity:0;transform:translateX(28px)}
</style>
