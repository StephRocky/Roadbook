<template>
  <div class="mobile-shell">
    <!-- Full-screen Interactive Map Canvas (Real-time AMap / Tactical Sync + Multi-Touch Gestures) -->
    <TacticalMapCanvas
      ref="mapRef"
      :waypoints="activeWaypoints"
      :selected-waypoint-id="store.state.selectedWaypointId"
      :theme="store.state.settings.mapTheme"
      :map-mode="store.state.settings.mapMode"
      :amap-key="store.state.settings.amapKey"
      :amap-security-code="store.state.settings.amapSecurityCode"
      :replay-tick="store.state.replayTick"
      :safe-insets="mapSafeInsets"
      @select-waypoint="(id) => (store.state.selectedWaypointId = id)"
      @toggle-checkin="store.toggleCheckIn"
      @open-icon-picker="(id) => $emit('open-icon-picker', id)"
      @drop-pin="handleDropPin"
    />

    <!-- Compact Top Liquid Glass Island -->
    <header class="mobile-top-island liquid-glass">
      <div class="m-day-scroll">
        <button
          v-for="d in store.state.trip.days"
          :key="d.id"
          class="m-day-pill"
          :class="{ active: d.id === store.activeDay.value?.id }"
          @click="store.setActiveDay(d.id)"
        >
          D{{ d.dayIndex }} · {{ d.date.slice(5) }}
        </button>
      </div>
      <div class="m-top-actions">
        <button class="icon-circle" title="DeepSeek AI" @click="mobileAiOpen = true">✦</button>
        <button class="icon-circle" title="导出海报" @click="$emit('open-poster')">🖼</button>
        <button class="icon-circle" title="设置" @click="$emit('open-settings')">⚙</button>
      </div>
    </header>

    <!-- Draggable 3-Stage Apple Liquid Glass Bottom Sheet (Velocity Snap + Day Swipe) -->
    <section
      class="bottom-sheet liquid-glass-elevated"
      :class="[sheetStage, { dragging: isSheetDragging }]"
      :style="{ height: `${currentSheetHeightPx}px` }"
    >
      <div
        class="sheet-handle-zone"
        @touchstart="onSheetTouchStart"
        @touchmove="onSheetTouchMove"
        @touchend="onSheetTouchEnd"
        @touchcancel="onSheetTouchEnd"
        @click="onSheetHeaderClick"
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
        @touchstart="onListTouchStart"
        @touchmove="onListTouchMove"
        @touchend="onListTouchEnd"
        @touchcancel="onListTouchEnd"
      >
        <div class="gesture-tip">
          右滑卡片快捷打卡 · 左滑定位/换标/移除 · 长按地图空白加点
        </div>

        <div
          v-for="(wp, idx) in activeWaypoints"
          :key="wp.id"
          class="m-swipe-wrap"
        >
          <!-- Right-Swipe Check-in Backdrop -->
          <div
            class="swipe-bg-left"
            :class="{ armed: getRowOffset(wp.id) >= SWIPE_CHECKIN_THRESHOLD }"
          >
            <span>{{ wp.checkedIn ? '↺ 取消打卡' : '✓ 抵达打卡' }}</span>
          </div>

          <!-- Left-Swipe Quick Action Tray -->
          <div class="swipe-bg-right">
            <button class="swipe-act focus" @click.stop="focusFromRow(wp.id)">定位</button>
            <button class="swipe-act icon" @click.stop="pickIconFromRow(wp.id)">图标</button>
            <button class="swipe-act del" @click.stop="removeFromRow(wp.id)">移除</button>
          </div>

          <!-- Foreground Waypoint Card -->
          <div
            class="m-wp-row"
            :class="{
              checked: wp.checkedIn,
              selected: store.state.selectedWaypointId === wp.id,
              swiping: activeSwipeRowId === wp.id
            }"
            :style="{ transform: `translate3d(${getRowOffset(wp.id)}px, 0, 0)` }"
            @touchstart="onRowTouchStart($event, wp.id)"
            @touchmove="onRowTouchMove($event, wp.id)"
            @touchend="onRowTouchEnd(wp.id)"
            @touchcancel="onRowTouchEnd(wp.id)"
            @click="onRowTap(wp.id)"
          >
            <button class="m-icon-tap" @click.stop="$emit('open-icon-picker', wp.id)">
              <GtaIcon :icon-key="wp.iconKey" :checked="wp.checkedIn" :size="32" />
            </button>
            <div class="m-wp-info">
              <div class="m-wp-name">
                <span class="mono idx">{{ idx + 1 }}.</span> {{ wp.name }}
              </div>
              <div class="m-wp-tags">
                <span v-if="wp.isStart" class="tag start">起</span>
                <span v-if="wp.isEnd" class="tag end">终</span>
                <span v-if="wp.timeConstraint.label" class="tag time">@{{ wp.timeConstraint.label }}</span>
                <span v-if="wp.checkedInAt" class="tag done mono">{{ wp.checkedInAt }}</span>
              </div>
            </div>
            <button
              class="m-checkin-pill"
              :class="{ done: wp.checkedIn }"
              @click.stop="store.toggleCheckIn(wp.id)"
            >
              {{ wp.checkedIn ? '✓ 已打卡' : '打卡' }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Pull-Down-to-Dismiss Mobile DeepSeek AI Modal -->
    <div v-if="mobileAiOpen" class="modal-backdrop" @click.self="closeAiModal">
      <div
        class="mobile-ai-sheet liquid-glass-elevated"
        :class="{ dragging: isAiDragging }"
        :style="{ transform: `translate3d(0, ${aiDragY}px, 0)` }"
      >
        <div
          class="ai-drag-bar"
          @touchstart="onAiTouchStart"
          @touchmove="onAiTouchMove"
          @touchend="onAiTouchEnd"
          @touchcancel="onAiTouchEnd"
        >
          <div class="sheet-grabber" />
        </div>
        <div class="ai-body-wrap">
          <AiChatPanel :closable="true" @close="closeAiModal" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import AiChatPanel from '@/components/glass/AiChatPanel.vue'
import TacticalMapCanvas from '@/components/map/TacticalMapCanvas.vue'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{
  (e: 'open-settings'): void
  (e: 'open-markdown'): void
  (e: 'open-poster'): void
  (e: 'open-icon-picker', waypointId: string): void
}>()

const store = useTripStore()
const mapRef = ref<InstanceType<typeof TacticalMapCanvas> | null>(null)
const listScrollRef = ref<HTMLElement | null>(null)

const activeWaypoints = computed(() => store.activeDay.value?.waypoints || [])

function triggerHaptic(ms = 12) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms)
    } catch {
      // ignore
    }
  }
}

// ==================== 1. DRAGGABLE 3-STAGE BOTTOM SHEET + DAY SWIPE ====================

const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 800)
const sheetStage = ref<'collapsed' | 'half' | 'expanded'>('half')
const isSheetDragging = ref(false)
const dragHeightPx = ref<number | null>(null)

const snapHeights = computed(() => ({
  collapsed: 94,
  half: Math.round(viewportH.value * 0.42),
  expanded: Math.round(viewportH.value * 0.78)
}))

const currentSheetHeightPx = computed(() => {
  if (dragHeightPx.value !== null) return dragHeightPx.value
  return snapHeights.value[sheetStage.value]
})

const mapSafeInsets = computed(() => ({
  top: 72,
  right: 16,
  bottom: Math.min(currentSheetHeightPx.value + 16, Math.round(viewportH.value * 0.56)),
  left: 16
}))

let sheetTouchStart = { x: 0, y: 0, time: 0, baseH: 0 }
let sheetAxis: 'none' | 'x' | 'y' = 'none'
let sheetLastY = 0
let sheetLastTime = 0
let sheetVelocityY = 0
let sheetDidMove = false

function clampSheetRubber(rawH: number): number {
  const minH = snapHeights.value.collapsed
  const maxH = snapHeights.value.expanded
  if (rawH < minH) return minH - (minH - rawH) * 0.25
  if (rawH > maxH) return maxH + (rawH - maxH) * 0.22
  return rawH
}

function onSheetTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) return
  const t = e.touches[0]
  const now = performance.now()
  sheetTouchStart = {
    x: t.clientX,
    y: t.clientY,
    time: now,
    baseH: currentSheetHeightPx.value
  }
  sheetLastY = t.clientY
  sheetLastTime = now
  sheetVelocityY = 0
  sheetAxis = 'none'
  sheetDidMove = false
}

function onSheetTouchMove(e: TouchEvent) {
  if (e.touches.length !== 1) return
  const t = e.touches[0]
  const dx = t.clientX - sheetTouchStart.x
  const dy = t.clientY - sheetTouchStart.y

  if (sheetAxis === 'none') {
    if (Math.hypot(dx, dy) < 7) return
    sheetAxis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'
  }

  if (sheetAxis === 'y') {
    e.preventDefault()
    sheetDidMove = true
    isSheetDragging.value = true
    const now = performance.now()
    const dt = Math.max(1, now - sheetLastTime)
    sheetVelocityY = (t.clientY - sheetLastY) / dt // positive = dragging down
    sheetLastY = t.clientY
    sheetLastTime = now
    dragHeightPx.value = clampSheetRubber(sheetTouchStart.baseH - dy)
  }
}

function onSheetTouchEnd(e: TouchEvent) {
  const changed = e.changedTouches[0]
  if (sheetAxis === 'x' && changed) {
    const dx = changed.clientX - sheetTouchStart.x
    if (Math.abs(dx) > 48) {
      switchDayByOffset(dx < 0 ? 1 : -1)
    }
    sheetAxis = 'none'
    return
  }

  if (sheetAxis === 'y' && dragHeightPx.value !== null) {
    const h = dragHeightPx.value
    const snaps = snapHeights.value
    const order: ('collapsed' | 'half' | 'expanded')[] = ['collapsed', 'half', 'expanded']
    const curIdx = order.indexOf(sheetStage.value)

    if (sheetVelocityY < -0.45 && curIdx < 2) {
      // Fast flick UP
      sheetStage.value = order[curIdx + 1]
    } else if (sheetVelocityY > 0.45 && curIdx > 0) {
      // Fast flick DOWN
      sheetStage.value = order[curIdx - 1]
    } else {
      // Snap to nearest stage
      const candidates: { stage: 'collapsed' | 'half' | 'expanded'; dist: number }[] = [
        { stage: 'collapsed', dist: Math.abs(h - snaps.collapsed) },
        { stage: 'half', dist: Math.abs(h - snaps.half) },
        { stage: 'expanded', dist: Math.abs(h - snaps.expanded) }
      ]
      candidates.sort((a, b) => a.dist - b.dist)
      sheetStage.value = candidates[0].stage
    }
    triggerHaptic(8)
  }

  isSheetDragging.value = false
  dragHeightPx.value = null
  sheetAxis = 'none'
}

function onSheetHeaderClick() {
  if (sheetDidMove) {
    sheetDidMove = false
    return
  }
  if (sheetStage.value === 'collapsed') sheetStage.value = 'half'
  else if (sheetStage.value === 'half') sheetStage.value = 'expanded'
  else sheetStage.value = 'collapsed'
}

// Pull down from top of scroll list to collapse sheet seamlessly
let listPullActive = false
let listPullStartY = 0
let listPullBaseH = 0

function onListTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) return
  if ((listScrollRef.value?.scrollTop ?? 0) <= 0) {
    listPullStartY = e.touches[0].clientY
    listPullBaseH = currentSheetHeightPx.value
    listPullActive = false
  }
}

function onListTouchMove(e: TouchEvent) {
  if (e.touches.length !== 1 || activeSwipeRowId.value) return
  if ((listScrollRef.value?.scrollTop ?? 0) > 0) return
  const dy = e.touches[0].clientY - listPullStartY
  if (dy > 14) {
    listPullActive = true
    isSheetDragging.value = true
    e.preventDefault()
    dragHeightPx.value = clampSheetRubber(listPullBaseH - dy)
  }
}

function onListTouchEnd() {
  if (!listPullActive || dragHeightPx.value === null) return
  const h = dragHeightPx.value
  const snaps = snapHeights.value
  if (h < (snaps.collapsed + snaps.half) / 2) sheetStage.value = 'collapsed'
  else if (h < (snaps.half + snaps.expanded) / 2) sheetStage.value = 'half'
  else sheetStage.value = 'expanded'

  listPullActive = false
  isSheetDragging.value = false
  dragHeightPx.value = null
}

function switchDayByOffset(delta: number) {
  const days = store.state.trip.days
  if (days.length <= 1) return
  const curIdx = days.findIndex((d) => d.id === store.activeDay.value?.id)
  if (curIdx < 0) return
  const nextIdx = curIdx + delta
  if (nextIdx < 0 || nextIdx >= days.length) return
  triggerHaptic(14)
  store.setActiveDay(days[nextIdx].id)
  store.showToast(`已切换至 Day ${days[nextIdx].dayIndex} · ${days[nextIdx].title}`)
}

// ==================== 2. SWIPEABLE WAYPOINT ROWS (CHECK-IN & ACTIONS) ====================

const SWIPE_CHECKIN_THRESHOLD = 66
const SWIPE_ACTIONS_OPEN_X = -144

const rowOffsets = reactive<Record<string, number>>({})
const activeSwipeRowId = ref<string | null>(null)
const openActionRowId = ref<string | null>(null)

let rowStart = { x: 0, y: 0, baseX: 0 }
let rowAxis: 'none' | 'x' | 'y' = 'none'
let rowDidSwipe = false

function getRowOffset(id: string): number {
  return rowOffsets[id] ?? 0
}

function closeOpenActionRow(exceptId?: string) {
  if (openActionRowId.value && openActionRowId.value !== exceptId) {
    rowOffsets[openActionRowId.value] = 0
    openActionRowId.value = null
  }
}

function onRowTouchStart(e: TouchEvent, wpId: string) {
  if (e.touches.length !== 1) return
  closeOpenActionRow(wpId)
  const t = e.touches[0]
  rowStart = {
    x: t.clientX,
    y: t.clientY,
    baseX: rowOffsets[wpId] ?? 0
  }
  rowAxis = 'none'
  rowDidSwipe = false
}

function onRowTouchMove(e: TouchEvent, wpId: string) {
  if (e.touches.length !== 1) return
  const t = e.touches[0]
  const dx = t.clientX - rowStart.x
  const dy = t.clientY - rowStart.y

  if (rowAxis === 'none') {
    if (Math.hypot(dx, dy) < 8) return
    rowAxis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y'
  }

  if (rowAxis === 'x') {
    e.preventDefault()
    e.stopPropagation()
    rowDidSwipe = true
    activeSwipeRowId.value = wpId
    const nextX = rowStart.baseX + dx
    // Clamp between -168 (left actions) and +104 (right check-in)
    rowOffsets[wpId] = Math.max(-168, Math.min(104, nextX))
  }
}

function onRowTouchEnd(wpId: string) {
  if (rowAxis !== 'x') {
    activeSwipeRowId.value = null
    rowAxis = 'none'
    return
  }

  const x = rowOffsets[wpId] ?? 0
  if (x >= SWIPE_CHECKIN_THRESHOLD) {
    triggerHaptic(18)
    store.toggleCheckIn(wpId)
    rowOffsets[wpId] = 0
    openActionRowId.value = null
  } else if (x <= -56) {
    rowOffsets[wpId] = SWIPE_ACTIONS_OPEN_X
    openActionRowId.value = wpId
    triggerHaptic(10)
  } else {
    rowOffsets[wpId] = 0
    if (openActionRowId.value === wpId) openActionRowId.value = null
  }

  activeSwipeRowId.value = null
  rowAxis = 'none'
}

function onRowTap(wpId: string) {
  if (rowDidSwipe) {
    rowDidSwipe = false
    return
  }
  if (openActionRowId.value === wpId) {
    rowOffsets[wpId] = 0
    openActionRowId.value = null
    return
  }
  closeOpenActionRow()
  store.state.selectedWaypointId = wpId
  mapRef.value?.focusWaypoint(wpId)
}

function focusFromRow(wpId: string) {
  closeOpenActionRow()
  rowOffsets[wpId] = 0
  store.state.selectedWaypointId = wpId
  if (sheetStage.value === 'expanded') sheetStage.value = 'half'
  mapRef.value?.focusWaypoint(wpId)
}

function pickIconFromRow(wpId: string) {
  closeOpenActionRow()
  rowOffsets[wpId] = 0
  emit('open-icon-picker', wpId)
}

function removeFromRow(wpId: string) {
  closeOpenActionRow()
  delete rowOffsets[wpId]
  triggerHaptic(16)
  store.removeWaypoint(wpId)
}

// ==================== 3. LONG-PRESS MAP DROP PIN ====================

async function handleDropPin(payload: { lng: number; lat: number; name?: string; address?: string }) {
  const name = payload.name || `地图标点 ${activeWaypoints.value.length + 1}`
  await store.addWaypoint(
    {
      name,
      iconKey: inferGtaIcon(name),
      lng: payload.lng,
      lat: payload.lat,
      address: payload.address || `${payload.lng.toFixed(4)}, ${payload.lat.toFixed(4)}`,
      note: '长按地图添加的坐标点',
      timeConstraint: { type: 'none' },
      checkedIn: false
    },
    false
  )
}

// ==================== 4. PULL-DOWN TO DISMISS AI MODAL ====================

const mobileAiOpen = ref(false)
const isAiDragging = ref(false)
const aiDragY = ref(0)
let aiTouchStartY = 0

function closeAiModal() {
  mobileAiOpen.value = false
  aiDragY.value = 0
  isAiDragging.value = false
}

function onAiTouchStart(e: TouchEvent) {
  if (e.touches.length !== 1) return
  aiTouchStartY = e.touches[0].clientY
  isAiDragging.value = true
}

function onAiTouchMove(e: TouchEvent) {
  if (e.touches.length !== 1 || !isAiDragging.value) return
  const dy = e.touches[0].clientY - aiTouchStartY
  if (dy > 0) {
    e.preventDefault()
    aiDragY.value = dy
  }
}

function onAiTouchEnd() {
  if (!isAiDragging.value) return
  if (aiDragY.value > 88) {
    triggerHaptic(10)
    closeAiModal()
  } else {
    aiDragY.value = 0
    isAiDragging.value = false
  }
}

// ==================== LIFECYCLE ====================

function handleResize() {
  viewportH.value = window.innerHeight
}

onMounted(() => {
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<style scoped>
.mobile-shell {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.mobile-top-island {
  position: absolute;
  top: max(12px, env(safe-area-inset-top));
  left: 12px;
  right: 12px;
  z-index: 20;
  border-radius: 999px;
  padding: 6px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.m-day-scroll {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}

.m-day-scroll::-webkit-scrollbar {
  display: none;
}

.m-day-pill {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.m-day-pill.active {
  background: rgba(168, 85, 247, 0.24);
  border-color: rgba(192, 132, 252, 0.45);
  color: var(--text-primary);
}

.m-top-actions {
  display: flex;
  gap: 6px;
}

.icon-circle {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 1px solid var(--divider);
  background: var(--badge-bg);
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
}

.bottom-sheet {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: max(10px, env(safe-area-inset-bottom));
  z-index: 22;
  border-radius: 28px;
  padding: 10px 14px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: height 0.32s cubic-bezier(0.22, 1, 0.36, 1);
  overflow: hidden;
}

.bottom-sheet.dragging {
  transition: none !important;
}

.sheet-handle-zone {
  cursor: grab;
  touch-action: none;
  flex-shrink: 0;
}

.sheet-grabber {
  width: 40px;
  height: 4px;
  border-radius: 999px;
  background: var(--text-muted);
  margin: 0 auto 10px;
}

.sheet-summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.summary-left {
  min-width: 0;
  flex: 1;
}

.m-title {
  font-size: 15px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.m-sub {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 2px;
}

.swipe-hint {
  color: var(--text-muted);
}

.sheet-quick-btns {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.liquid-pill.sm {
  padding: 6px 11px;
  font-size: 12px;
}

.gesture-tip {
  font-size: 10.5px;
  color: var(--text-muted);
  text-align: center;
  padding: 2px 0 4px;
}

.m-list {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overscroll-behavior: contain;
}

/* Swipeable Waypoint Row */
.m-swipe-wrap {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  flex-shrink: 0;
}

.swipe-bg-left {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(16, 185, 129, 0.28), rgba(16, 185, 129, 0.08));
  display: flex;
  align-items: center;
  padding-left: 16px;
  font-size: 12.5px;
  font-weight: 800;
  color: #6EE7B7;
  transition: background 0.16s ease;
}

.swipe-bg-left.armed {
  background: linear-gradient(90deg, rgba(16, 185, 129, 0.78), rgba(5, 150, 105, 0.48));
  color: #FFFFFF;
}

.swipe-bg-right {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: stretch;
}

.swipe-act {
  width: 48px;
  border: none;
  font-size: 11.5px;
  font-weight: 700;
  color: #fff;
  cursor: pointer;
}

.swipe-act.focus {
  background: rgba(56, 189, 248, 0.85);
}

.swipe-act.icon {
  background: rgba(168, 85, 247, 0.88);
}

.swipe-act.del {
  background: rgba(244, 63, 94, 0.88);
}

.m-wp-row {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 16px;
  background: var(--glass-bg-elevated);
  border: 1px solid var(--divider);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease;
  will-change: transform;
}

.m-wp-row.swiping {
  transition: none !important;
}

.m-wp-row.selected {
  border-color: var(--gta-gps);
}

.m-wp-row.checked {
  border-color: rgba(52, 211, 153, 0.45);
}

.m-icon-tap {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}

.m-wp-info {
  flex: 1;
  min-width: 0;
}

.m-wp-name {
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.idx {
  color: var(--text-muted);
  margin-right: 3px;
}

.m-wp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 3px;
}

.tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 6px;
  font-weight: 700;
}

.tag.start { background: rgba(16,185,129,0.2); color: #6EE7B7; }
.tag.end { background: rgba(244,63,94,0.2); color: #FDA4AF; }
.tag.time { background: rgba(168,85,247,0.22); color: #E9D5FF; }
.tag.done { background: rgba(52,211,153,0.18); color: #34D399; }

.m-checkin-pill {
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  flex-shrink: 0;
}

.m-checkin-pill.done {
  background: #10B981;
  color: #052E16;
  border-color: #34D399;
}

/* Pull-Down AI Sheet */
.mobile-ai-sheet {
  width: 100%;
  max-width: 520px;
  height: 78vh;
  border-radius: 26px;
  padding: 10px 16px 16px;
  display: flex;
  flex-direction: column;
  transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.mobile-ai-sheet.dragging {
  transition: none !important;
}

.ai-drag-bar {
  padding: 4px 0 8px;
  cursor: grab;
  touch-action: none;
  flex-shrink: 0;
}

.ai-body-wrap {
  flex: 1;
  min-height: 0;
}
</style>
