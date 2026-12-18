<template>
  <main :class="{ compact: isMobile }" :style="{ '--panel': panelWidth + 'px', '--right': rightOffset + 'px', '--sheet': sheetHeight + 'px' }">
    <TacticalMapCanvas ref="mapRef" :waypoints="waypoints" :ghost-waypoints="ghostWaypoints" :selected-waypoint-id="state.selectedWaypointId"
      :theme="state.settings.mapTheme" :map-mode="state.settings.mapMode" :amap-key="amapAuth.key"
      :amap-security-code="amapAuth.securityCode" :amap-service-host="amapAuth.serviceHost"
      :replay-tick="state.replayTick" :city-name="stop.name" :map-scope="stop.scope"
      :route-drawn="!!day.routeDrawn" :city-center="stop.center" :safe-insets="insets"
      @select-waypoint="select" @dismiss-ghost="store.hideRouteDiffGhost" @remove-waypoint="wp => askRemove(wp, 'wp')" @toggle-checkin="store.toggleCheckIn" @toggle-theme="store.toggleTheme"
      @open-icon-picker="id => $emit('open-icon-picker', id)" @edit-waypoint="id => $emit('open-edit-waypoint', id)" />

    <header>
      <div class="nav-island left-island liquid-glass">
        <div class="brand"><img src="/favicon.svg" alt="" />RoadBook</div>
        <div class="cities" @keydown.esc="citiesOpen = false">
          <button class="city" data-tour="stop-tabs" :aria-expanded="citiesOpen" @click="citiesOpen = !citiesOpen">
            <Glyph name="pin" /><b>{{ stop.name }}</b><Glyph name="down" :size="14" />
          </button>
          <div v-if="citiesOpen" class="city-menu liquid-glass-elevated">
            <div v-for="s in state.trip.stops" :key="s.id">
              <button :class="{ current: stop.id === s.id }" @click="store.setActiveStop(s.id); citiesOpen = false">
                {{ s.name }} · {{ s.scope === 'province' ? '省级' : '市级' }} · {{ s.days.length }} 天
                <Glyph v-if="stop.id === s.id" name="check" :size="16" />
              </button>
              <button v-if="state.trip.stops.length > 1" :title="'移除站点 ' + s.name" @click="askRemove(s, 'stop')"><Glyph name="trash" /></button>
            </div>
            <button @click="citiesOpen = false; $emit('open-city-switch','edit')"><Glyph name="edit" />编辑当前站点</button>
          </div>
        </div>
        <button v-if="state.trip.stops.length < limits.maxStopsPerTrip" class="new-city" data-tour="add-stop" title="添加站点" @click="$emit('open-city-switch','add')"><Glyph name="plus" /><span>添加站点</span></button>
      </div>
      <nav class="nav-island right-island liquid-glass">
        <button title="行程导入/导出" data-tour="markdown" @click="$emit('open-markdown')"><Glyph name="file" /><span>导入 / 导出</span></button>
        <button title="导出海报" @click="$emit('open-poster')"><Glyph name="poster" /><span>导出海报</span></button>
        <button class="assistant" title="DeepSeek AI 助手" :aria-expanded="aiOpen" @click="aiOpen = !aiOpen"><Glyph name="ai" /><span>AI 助手</span></button>
        <button title="设置" aria-label="设置" data-tour="settings" @click="$emit('open-settings')"><Glyph name="settings" :size="21" /></button>
      </nav>
    </header>

    <transition name="fade-down">
      <div v-if="activeRouteDiff" class="route-diff-banner liquid-glass-elevated" :class="{ 'below-tour': store.showOnboarding.value }" role="status">
        <span class="diff-check"><Glyph name="check" :size="14" /></span>
        <span class="diff-text">
          <strong>已优化顺序</strong>
          <em v-if="activeRouteDiff.savedKm > 0" class="mono">省 {{ activeRouteDiff.savedKm }} km<template v-if="activeRouteDiff.savedPct > 0"> (-{{ activeRouteDiff.savedPct }}%)</template></em>
          <em v-else class="mono">{{ activeRouteDiff.afterKm }} km</em>
          <small v-if="activeRouteDiff.fixedCount > 0">已守住 {{ activeRouteDiff.fixedCount }} 项固定时刻</small>
        </span>
        <span v-if="activeRouteDiff.showGhost" class="diff-legend"><i class="ghost-swatch" />虚线优化前</span>
        <button type="button" class="diff-undo" @click="store.undoLastOptimization()">撤销</button>
        <button type="button" class="diff-close" aria-label="关闭提示" @click="store.clearRouteDiff()">✕</button>
      </div>
    </transition>

    <aside class="planner liquid-glass" :class="{ dragging: dragHeight !== null, collapsed: isMobile && stage === 0, 'rail-compact': railCompact }">
      <div class="cover" @touchstart="startSheet" @touchmove="moveSheet" @touchend="endSheet" @touchcancel="endSheet" @click="cycle">
        <button v-if="isMobile" class="grab" aria-label="切换行程面板高度"><i /></button>
        <button class="edit" title="编辑站点" @click.stop="$emit('open-city-switch', 'edit')"><Glyph name="edit" :size="16" /></button>
        <h1>{{ store.activeTitle.value }}</h1>
        <div><Glyph name="calendar" :size="15" />{{ days[0].date.replace(/-/g, '.') }}<template v-if="days.length > 1"> – {{ days[days.length-1].date.replace(/-/g, '.') }}</template><span>{{ days.length }} 天</span></div>
      </div>
      <div class="days">
        <div ref="tabs" class="tabs" @wheel="scrollDays">
          <div v-for="d in days" :key="d.id" :class="{ active: day.id === d.id }">
            <button :aria-pressed="day.id === d.id" @click="store.setActiveDay(d.id)">Day {{ d.dayIndex }} <small>{{ d.date.slice(5).replace('-', '/') }}</small></button>
            <button v-if="days.length > 1" class="remove-day" :title="'删除 Day ' + d.dayIndex" @click="askRemove(d, 'day')"><Glyph name="cross" :size="14" /></button>
          </div>
        </div>
        <button v-if="days.length < limits.maxDaysPerTrip" class="new-day" title="新增一天" @click="store.addDay()"><Glyph name="plus" /></button>
      </div>
      <div class="itinerary" ref="list" @touchstart="startList" @touchend="endList">
        <div v-if="!waypoints.length" class="empty">这天还没有安排<br>搜索地点，或导入 Markdown 路书</div>
        <div v-if="isMobile && stage >= 1 && nextWaypoint" class="next-focus-card">
          <button type="button" class="next-focus-main" @click="focus(nextWaypoint.id)">
            <span class="next-focus-tag mono">下一站 · {{ String(nextIndex + 1).padStart(2, '0') }}</span>
            <strong class="next-focus-name">{{ nextWaypoint.name }}</strong>
            <small v-if="nextWaypoint.timeConstraint.label || nextWaypoint.note" class="next-focus-sub">
              {{ nextWaypoint.timeConstraint.label ? nextWaypoint.timeConstraint.label + ' · ' : '' }}{{ nextWaypoint.note || nextWaypoint.address || '点击定位到地图' }}
            </small>
          </button>
          <button type="button" class="next-focus-checkin" @click="checkInNext(nextWaypoint.id)">
            <Glyph name="check" :size="14" />打卡
          </button>
        </div>
        <TransitionGroup name="wp-move">
          <div v-for="(wp, index) in waypoints" :key="wp.id" class="row"
            :class="{ checked: wp.checkedIn, selected: state.selectedWaypointId === wp.id, next: index === nextIndex }">
            <button class="index" :title="wp.checkedIn ? '取消打卡' : '抵达打卡'" :aria-pressed="wp.checkedIn" @click="store.toggleCheckIn(wp.id)">
              <Glyph v-if="wp.checkedIn" name="check" :size="15" /><template v-else>{{ index+1 }}</template>
            </button>
            <button class="symbol" title="更换图标" @click="$emit('open-icon-picker',wp.id)">
              <GtaIcon :icon-key="wp.iconKey" :size="32" :checked="true" />
            </button>
            <button class="place" :title="wp.name + ' · ' + (wp.note || wp.address || '')" @click="focus(wp.id)">
              <b>{{ wp.name }}<i v-if="index === nextIndex" class="next-badge">下一站</i></b>
              <small><em v-if="wp.isStart || wp.isEnd">{{ wp.isStart ? '起点' : '终点' }}</em>{{ wp.note || wp.address || '查看地点详情' }}</small>
            </button>
            <time :title="wp.timeConstraint.label">{{ wp.checkedInAt || wp.timeConstraint.label }}</time>
            <div class="tools">
              <button title="编辑地点" @click="$emit('open-edit-waypoint',wp.id)"><Glyph name="edit" :size="16" /></button>
              <button title="删除地点" @click="askRemove(wp,'wp')"><Glyph name="trash" :size="16" /></button>
            </div>
          </div>
        </TransitionGroup>
      </div>
      <QuickAddPlace :key="day.id" data-tour="quick-add" @results="isMobile && (stage = 2)" @added="id => id && focus(id)" @form="$emit('open-add-waypoint')" />
    </aside>

    <transition name="fade-up">
      <div v-if="showFloatingNextHud && nextWaypoint" class="next-hud liquid-glass-elevated" aria-label="下一站快捷打卡">
        <button type="button" class="next-hud-main" @click="focus(nextWaypoint.id)">
          <span class="next-hud-pill mono">NEXT {{ String(nextIndex + 1).padStart(2, '0') }}</span>
          <strong class="next-hud-name">{{ nextWaypoint.name }}</strong>
          <span v-if="nextWaypoint.timeConstraint.label" class="next-hud-time mono">{{ nextWaypoint.timeConstraint.label }}</span>
        </button>
        <button type="button" class="next-hud-btn" @click="checkInNext(nextWaypoint.id)">
          <Glyph name="check" :size="13" /><span>打卡</span>
        </button>
      </div>
    </transition>

    <section class="dock liquid-glass-elevated" aria-label="当日路线">
      <div class="stat">
        <svg width="34" height="34" viewBox="0 0 36 36" fill="none" stroke-width="3">
          <circle cx="18" cy="18" r="15" stroke="var(--divider)" />
          <circle cx="18" cy="18" r="15" stroke="var(--gta-done)" stroke-linecap="round" transform="rotate(-90 18 18)" pathLength="100" :stroke-dasharray="(100 * checkedCount / (waypoints.length || 1)) + ' 100'" />
          <path d="m12 18 4 4 8-8" stroke="var(--gta-done)" stroke-width="2.2" />
        </svg>
        <div><b>{{ checkedCount }} <span>/ {{ waypoints.length }}</span></b><small>已打卡</small></div>
      </div>
      <div class="stat distance"><Glyph name="route" :size="25" /><div><b>{{ day.routeDrawn ? store.activeDayDistanceKm.value : '—' }} <span>km</span></b><small>{{ day.routeDrawn ? '路线里程' : '尚未绘线' }}</small></div></div>
      <button class="replay" title="点亮重播" :disabled="!waypoints.length" @click="replay"><Glyph name="play" :size="16" /><span>重播</span></button>
      <button class="liquid-pill primary" data-tour="optimize" @click="store.optimizeCurrentDay()"><Glyph name="bolt" />优化路线</button>
    </section>

    <transition name="slide">
      <div v-if="aiOpen" class="ai-wrap" @click.self="closeAi">
        <aside class="chat liquid-glass-elevated" :style="{ transform: 'translateY(' + aiOffset + 'px)' }">
          <div v-if="isMobile" class="grab" @touchstart="aiStart = $event.touches[0].clientY" @touchmove.prevent="aiOffset = Math.max(0,$event.touches[0].clientY-aiStart)" @touchend="aiOffset > 88 ? closeAi() : aiOffset = 0"><i /></div>
          <AiChatPanel closable @close="closeAi" />
        </aside>
      </div>
    </transition>
    <ConfirmModal v-if="removal" v-bind="removal" confirm-text="确认删除" @confirm="removal.run(); removal = null" @cancel="removal = null" />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { lazyPanel } from '@/components/glass/lazyPanel'
import Glyph from '@/components/Glyph.vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import QuickAddPlace from '@/components/glass/QuickAddPlace.vue'
import TacticalMapCanvas from '@/components/map/TacticalMapCanvas.vue'
import { useTripStore } from '@/core/store'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import { useViewport } from '@/core/useViewport'
import type { DayPlan, RegionStop, Waypoint } from '@/core/types'

const AiChatPanel = lazyPanel(() => import('@/components/glass/AiChatPanel.vue'), closeAi)
defineEmits<{
  'open-settings': []; 'open-markdown': []; 'open-poster': []; 'open-icon-picker': [id: string]
  'open-add-waypoint': []; 'open-edit-waypoint': [id: string]; 'open-city-switch': [mode: 'add'|'edit']
}>()
const store = useTripStore()
const { state, activeDay: day, activeStop: stop, activeStopDays: days, amapAuth, checkedCount } = store
const limits = SECURITY_CONFIG.limits
const mapRef = ref<InstanceType<typeof TacticalMapCanvas>>(), tabs = ref<HTMLElement>(), list = ref<HTMLElement>()
const waypoints = computed(() => day.value.waypoints)
const nextIndex = computed(() => waypoints.value.findIndex(w => !w.checkedIn))
const nextWaypoint = computed(() => (nextIndex.value >= 0 ? waypoints.value[nextIndex.value] : null))
const activeRouteDiff = computed(() => (state.routeDiff && state.routeDiff.dayId === day.value.id ? state.routeDiff : null))
const ghostWaypoints = computed(() => (activeRouteDiff.value?.showGhost ? activeRouteDiff.value.beforeWaypoints : []))
const citiesOpen = ref(false), aiOpen = ref(false), aiOffset = ref(0)
let aiStart = 0
function closeAi() { aiOpen.value = false; aiOffset.value = 0 }
function checkInNext(id: string) {
  store.toggleCheckIn(id)
  state.selectedWaypointId = null
}
const removal = ref<{title: string; message: string; run: () => void} | null>(null)
function askRemove(item: Waypoint | DayPlan | RegionStop, kind: 'day' | 'wp' | 'stop') {
  citiesOpen.value = false
  const label = { day: '日程', wp: '地点', stop: '站点' }[kind]
  const description = 'days' in item ? item.name + ' · ' + item.days.length + ' 天' :
    'waypoints' in item ? 'Day ' + item.dayIndex + ' · ' + item.waypoints.length + ' 个地点' : item.name
  const remove = { day: store.removeDay, stop: store.removeStop, wp: store.removeWaypoint }[kind]
  removal.value = { title: '确认删除' + label + '？', message: '将移除「' + description + '」及其全部内容，此操作无法恢复。', run: () => remove(item.id) }
}

const { isMobile, width, height } = useViewport()
const railCompact = computed(() => !isMobile.value && aiOpen.value && width.value < 1560 && height.value > 540)
const panelWidth = computed(() => height.value <= 540 ? 302 : railCompact.value ? 272 : Math.min(408, Math.max(350, width.value * .295)))
const rightOffset = computed(() => !isMobile.value && aiOpen.value && width.value > 1150 ? 380 : 0)
const showFloatingNextHud = computed(() =>
  Boolean(nextWaypoint.value)
  && !state.selectedWaypointId
  && !activeRouteDiff.value
  && height.value > 560
  && (!isMobile.value || stage.value === 0)
)
const stage = ref(height.value <= 630 ? 0 : 1), dragHeight = ref<number | null>(null)
const snaps = computed(() => {
  const expanded = Math.min(height.value - 116, Math.round(height.value * .8))
  const half = Math.round(height.value * (height.value < 730 ? .4 : .44))
  return [Math.min(92, height.value * .22), Math.min(expanded, Math.max(230, half)), expanded]
})
const sheetHeight = computed(() => dragHeight.value ?? snaps.value[stage.value])
// Keep map geometry stable while the tray follows a finger.
const insets = computed(() => isMobile.value
  ? { left: 12, top: 98, right: 12, bottom: snaps.value[Math.min(1, stage.value)] + (stage.value === 0 && showFloatingNextHud.value ? 116 : 64) }
  : height.value <= 540
    ? {left:322, top:54, right:60, bottom:70}
    : { left: panelWidth.value + 44, top: width.value < 1250 || height.value > 910 ? 116 : 92, right: aiOpen.value && width.value > 1150 ? 434 : 56, bottom: showFloatingNextHud.value ? 156 : 112 })
let startY = 0, startHeight = 0, moved = false
function startSheet(e: TouchEvent) {
  startY = e.touches[0].clientY
  startHeight = sheetHeight.value
  moved = false
}
function moveSheet(e: TouchEvent) {
  if (!isMobile.value || e.touches.length !== 1) return
  const delta = startY - e.touches[0].clientY
  if (!moved && Math.abs(delta) < 6) return
  moved = true
  e.preventDefault()
  dragHeight.value = Math.min(snaps.value[2], Math.max(snaps.value[0], startHeight + delta))
}
function endSheet() {
  if (dragHeight.value === null) return
  const delta = dragHeight.value - startHeight
  if (Math.abs(delta) > 35) stage.value = Math.min(2, Math.max(0, stage.value + Math.sign(delta)))
  dragHeight.value = null
}
function cycle() { if (isMobile.value && !moved) stage.value = (stage.value + 1) % 3; moved = false }
let listX = 0, listY = 0
let atListTop = false
function startList(e: TouchEvent) { atListTop = !list.value?.scrollTop; listX = e.touches[0].clientX; listY = e.touches[0].clientY }
function endList(e: TouchEvent) {
  const dx = e.changedTouches[0].clientX - listX, dy = e.changedTouches[0].clientY - listY
  if (!isMobile.value) return
  if (Math.abs(dx) > Math.max(60, Math.abs(dy) * 2)) {
    const target = days.value[days.value.indexOf(day.value) - Math.sign(dx)]
    if (target) store.setActiveDay(target.id)
  } else if (dy > 72 && atListTop) stage.value = Math.max(0, stage.value - 1)
}
function select(id: string | null) {
  if (id && isMobile.value) stage.value = 0
  state.selectedWaypointId = id
}
async function focus(id: string) {
  select(id)
  await nextTick()
  mapRef.value?.focusWaypoint(id)
}
async function replay() {
  select(null)
  if (isMobile.value && stage.value === 2) stage.value = 0
  await nextTick()
  mapRef.value?.fitRouteBounds()
  store.triggerReplay()
}
function scrollDays(e: WheelEvent) { if (tabs.value && Math.abs(e.deltaY) > Math.abs(e.deltaX)) tabs.value.scrollLeft += e.deltaY }
watch(() => state.selectedWaypointId, id => {
  if (id && isMobile.value) stage.value = 0
})
watch(day, () => {
  list.value?.scrollTo(0,0)
  tabs.value?.querySelector('.active')?.scrollIntoView({ block:'nearest', inline:'nearest' })
}, {flush:'post'})
watch([() => state.onboardingStep, () => state.guideOpen], ([step, open]) => {
  if (open) stage.value = step === 2 ? 1 : 0
})
function outside(e: PointerEvent) {
  if (citiesOpen.value && !(e.target as Element).closest('.cities')) citiesOpen.value = false
}
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<style scoped src="./trip.css"></style>
