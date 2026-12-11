<template>
  <div class="desktop-shell">
    <!-- Full-bleed Interactive Map Canvas -->
    <TacticalMapCanvas
      ref="mapRef"
      :waypoints="activeWaypoints"
      :selected-waypoint-id="store.state.selectedWaypointId"
      :theme="store.state.settings.mapTheme"
      :map-mode="store.state.settings.mapMode"
      :amap-key="store.state.settings.amapKey"
      :amap-security-code="store.state.settings.amapSecurityCode"
      :replay-tick="store.state.replayTick"
      :safe-insets="desktopSafeInsets"
      @select-waypoint="(id) => (store.state.selectedWaypointId = id)"
      @toggle-checkin="store.toggleCheckIn"
      @open-icon-picker="(id) => $emit('open-icon-picker', id)"
      @drop-pin="handleDropPin"
    />

    <!-- Top Floating Apple Liquid Glass HUD Bar -->
    <header class="top-hud liquid-glass">
      <div class="hud-left">
        <div class="brand-tag">
          <span class="brand-dot" />
          <span class="brand-name">WAYPOINT</span>
          <span class="brand-city mono">{{ store.state.trip.city }}</span>
        </div>

        <div class="day-tabs">
          <button
            v-for="d in store.state.trip.days"
            :key="d.id"
            class="day-tab"
            :class="{ active: d.id === store.activeDay.value?.id }"
            @click="store.setActiveDay(d.id)"
          >
            Day {{ d.dayIndex }} · {{ d.date.slice(5) }}
          </button>
        </div>
      </div>

      <div class="hud-right">
        <span class="stat-chip mono">
          {{ store.checkedCount.value }}/{{ store.totalCount.value }} 已打卡 · {{ store.activeDayDistanceKm.value }} km
        </span>
        <button class="liquid-pill primary" @click="store.optimizeCurrentDay()">
          ⚡ 最优排线
        </button>
        <button class="liquid-pill" @click="store.triggerReplay()">
          ▶ 点亮重播
        </button>
        <button class="liquid-pill" @click="$emit('open-poster')">
          🖼 导出海报
        </button>
        <button class="liquid-pill" @click="aiOpen = !aiOpen">
          ✦ DeepSeek
        </button>
        <button class="liquid-pill" @click="$emit('open-settings')">
          ⚙ 设置
        </button>
      </div>
    </header>

    <!-- Left Floating Liquid Glass Itinerary Sidebar -->
    <aside class="left-sidebar liquid-glass">
      <div class="sidebar-head">
        <div>
          <div class="trip-title">{{ store.activeDay.value?.title }}</div>
          <div class="trip-date mono">{{ store.activeDay.value?.date }}</div>
        </div>
        <button class="liquid-btn" @click="$emit('open-markdown')">
          MD 导入/导出
        </button>
      </div>

      <div class="waypoint-list">
        <div
          v-for="(wp, idx) in activeWaypoints"
          :key="wp.id"
          class="wp-card"
          :class="{
            checked: wp.checkedIn,
            selected: store.state.selectedWaypointId === wp.id
          }"
          @click="selectAndFocus(wp.id)"
        >
          <button
            class="icon-btn"
            title="点击更换 GTA 图标"
            @click.stop="$emit('open-icon-picker', wp.id)"
          >
            <GtaIcon :icon-key="wp.iconKey" :checked="wp.checkedIn" :size="34" :show-badge="true" />
          </button>

          <div class="wp-body">
            <div class="wp-title-row">
              <span class="wp-index mono">0{{ idx + 1 }}</span>
              <span class="wp-name">{{ wp.name }}</span>
            </div>
            <div class="wp-meta">
              <span v-if="wp.isStart" class="pill start">起点</span>
              <span v-if="wp.isEnd" class="pill end">终点</span>
              <span v-if="wp.timeConstraint.label" class="pill time">
                @{{ wp.timeConstraint.label }}
              </span>
              <span v-if="wp.checkedInAt" class="pill done mono">
                ✓ {{ wp.checkedInAt }}
              </span>
            </div>
            <div v-if="wp.note" class="wp-note">{{ wp.note }}</div>
            <div class="wp-ops">
              <button class="mini-op" @click.stop="store.setStartWaypoint(wp.id)">
                {{ wp.isStart ? '取消起点' : '设为起点' }}
              </button>
              <button class="mini-op" @click.stop="store.setEndWaypoint(wp.id)">
                {{ wp.isEnd ? '取消终点' : '设为终点' }}
              </button>
              <button class="mini-op danger" @click.stop="store.removeWaypoint(wp.id)">
                移除
              </button>
            </div>
          </div>

          <button
            class="checkin-btn"
            :class="{ done: wp.checkedIn }"
            :title="wp.checkedIn ? '取消打卡' : '点击打卡'"
            @click.stop="store.toggleCheckIn(wp.id)"
          >
            {{ wp.checkedIn ? '✓' : '打卡' }}
          </button>
        </div>
      </div>

      <!-- Quick Add Waypoint Form -->
      <form class="quick-add" @submit.prevent="handleQuickAdd">
        <input
          v-model="newPlaceName"
          class="liquid-input"
          placeholder="快速输入地点名（回车点亮）"
        />
        <button type="submit" class="liquid-btn accent">+</button>
      </form>
    </aside>

    <!-- Right Collapsible DeepSeek Copilot Drawer -->
    <transition name="slide-right">
      <aside v-if="aiOpen" class="right-drawer liquid-glass">
        <AiChatPanel :closable="true" @close="aiOpen = false" />
      </aside>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import AiChatPanel from '@/components/glass/AiChatPanel.vue'
import TacticalMapCanvas from '@/components/map/TacticalMapCanvas.vue'
import { useTripStore } from '@/core/store'

defineEmits<{
  (e: 'open-settings'): void
  (e: 'open-markdown'): void
  (e: 'open-poster'): void
  (e: 'open-icon-picker', waypointId: string): void
}>()

const store = useTripStore()
const mapRef = ref<InstanceType<typeof TacticalMapCanvas> | null>(null)
const aiOpen = ref(false)
const newPlaceName = ref('')

const activeWaypoints = computed(() => store.activeDay.value?.waypoints || [])

const desktopSafeInsets = computed(() => ({
  top: 84,
  right: aiOpen.value ? 392 : 28,
  bottom: 24,
  left: 380
}))

function selectAndFocus(wpId: string) {
  store.state.selectedWaypointId = wpId
  mapRef.value?.focusWaypoint(wpId)
}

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

async function handleQuickAdd() {
  const name = newPlaceName.value.trim()
  if (!name) return
  newPlaceName.value = ''
  const refWp = activeWaypoints.value[activeWaypoints.value.length - 1] || { lng: 104.07, lat: 30.65 }
  await store.addWaypoint(
    {
      name,
      iconKey: inferGtaIcon(name),
      lng: Number((refWp.lng + (Math.random() - 0.5) * 0.035).toFixed(4)),
      lat: Number((refWp.lat + (Math.random() - 0.5) * 0.025).toFixed(4)),
      note: '手动添加坐标点',
      timeConstraint: { type: 'none' },
      checkedIn: false
    },
    true
  )
}
</script>

<style scoped>
.desktop-shell {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.top-hud {
  position: absolute;
  top: 16px;
  left: 16px;
  right: 16px;
  z-index: 20;
  border-radius: 22px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.hud-left,
.hud-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.brand-tag {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding-right: 10px;
  border-right: 1px solid var(--divider);
}

.brand-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--gta-gps);
  box-shadow: 0 0 10px var(--gta-gps);
}

.brand-name {
  font-weight: 800;
  letter-spacing: 0.9px;
  font-size: 14px;
}

.brand-city {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--badge-bg);
  color: var(--text-secondary);
}

.day-tabs {
  display: flex;
  gap: 4px;
}

.day-tab {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;
}

.day-tab.active {
  background: var(--badge-bg);
  border-color: var(--glass-border);
  color: var(--text-primary);
}

.stat-chip {
  font-size: 11.5px;
  color: var(--text-secondary);
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--badge-bg);
}

.left-sidebar {
  position: absolute;
  top: 84px;
  left: 16px;
  bottom: 18px;
  width: 348px;
  z-index: 15;
  border-radius: 26px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sidebar-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.trip-title {
  font-size: 16px;
  font-weight: 700;
}

.trip-date {
  font-size: 11.5px;
  color: var(--text-muted);
  margin-top: 2px;
}

.waypoint-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding-right: 4px;
}

.wp-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px;
  border-radius: 18px;
  background: var(--badge-bg);
  border: 1px solid var(--divider);
  cursor: pointer;
  transition: all 0.18s ease;
}

.wp-card:hover {
  border-color: var(--glass-border);
}

.wp-card.selected {
  border-color: var(--gta-gps);
  background: rgba(168, 85, 247, 0.14);
}

.wp-card.checked {
  border-color: rgba(52, 211, 153, 0.42);
}

.icon-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}

.wp-body {
  flex: 1;
  min-width: 0;
}

.wp-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.wp-index {
  font-size: 10.5px;
  color: var(--text-muted);
}

.wp-name {
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wp-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 5px;
}

.pill {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 6px;
  font-weight: 700;
}

.pill.start {
  background: rgba(16, 185, 129, 0.2);
  color: #6EE7B7;
}
.pill.end {
  background: rgba(244, 63, 94, 0.2);
  color: #FDA4AF;
}
.pill.time {
  background: rgba(168, 85, 247, 0.22);
  color: #E9D5FF;
}
.pill.done {
  background: rgba(52, 211, 153, 0.18);
  color: #34D399;
}

.wp-note {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.wp-ops {
  margin-top: 7px;
  display: flex;
  gap: 8px;
}

.mini-op {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 11px;
  color: var(--text-muted);
  cursor: pointer;
}

.mini-op:hover {
  color: var(--text-primary);
}

.mini-op.danger:hover {
  color: #FB7185;
}

.checkin-btn {
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
  color: var(--text-primary);
  cursor: pointer;
  flex-shrink: 0;
}

.checkin-btn.done {
  background: #10B981;
  border-color: #34D399;
  color: #052E16;
}

.quick-add {
  display: flex;
  gap: 8px;
}

.right-drawer {
  position: absolute;
  top: 84px;
  right: 16px;
  bottom: 54px;
  width: 360px;
  z-index: 16;
  border-radius: 26px;
  padding: 16px;
}

.slide-right-enter-active,
.slide-right-leave-active {
  transition: all 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}
.slide-right-enter-from,
.slide-right-leave-to {
  opacity: 0;
  transform: translateX(28px);
}
</style>
