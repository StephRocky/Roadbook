<template>
  <div class="desktop-shell">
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
          <span class="brand-dot" />
          <span class="brand-name">WAYPOINT</span>
          <button class="brand-city mono" title="切换城市 / 新建空白地图" @click="$emit('open-city-switch')">📍 {{ store.state.trip.city }} ▾</button>
        </div>
        <div class="day-tabs">
          <div
            v-for="d in store.state.trip.days"
            :key="d.id"
            class="day-tab-wrap"
            :class="{ active: d.id === store.activeDay.value?.id }"
          >
            <button class="day-tab" @click="store.setActiveDay(d.id)">
              Day {{ d.dayIndex }} · {{ d.date.slice(5) }}
            </button>
            <button
              v-if="store.state.trip.days.length > 1"
              type="button"
              class="day-del-btn"
              :title="`删除 Day ${d.dayIndex}`"
              @click.stop="askDeleteDay(d)"
            >×</button>
          </div>
          <button class="day-tab add-day" title="新增一天日程" @click="store.addDay()">+</button>
        </div>
      </div>

      <div class="hud-right">
        <span class="stat-chip mono">{{ store.checkedCount.value }}/{{ store.totalCount.value }} 已打卡 · {{ store.activeDayDistanceKm.value }} km</span>
        <button class="liquid-pill primary" @click="store.optimizeCurrentDay()">⚡ 最优排线</button>
        <button class="liquid-pill" @click="store.triggerReplay()">▶ 点亮重播</button>
        <button class="liquid-pill" @click="$emit('open-poster')">🖼 导出海报</button>
        <button class="liquid-pill" @click="aiOpen = !aiOpen">✦ DeepSeek</button>
        <button class="liquid-pill" @click="$emit('open-settings')">⚙ 设置</button>
      </div>
    </header>

    <aside class="left-sidebar liquid-glass">
      <div class="sidebar-head">
        <div>
          <div class="trip-title">{{ store.activeDay.value?.title }}</div>
          <div class="trip-date mono">{{ store.activeDay.value?.date }}</div>
        </div>
        <button class="liquid-btn" @click="$emit('open-markdown')">MD 导入/导出</button>
      </div>

      <TransitionGroup name="wp-move" tag="div" class="waypoint-list">
        <div v-if="!activeWaypoints.length" key="empty-day" class="empty-day-box">
          <div class="empty-title">当前日程还是空白</div>
          <div class="empty-sub">在下方输入地点名回车快加，或长按右侧地图任意位置直接点亮坐标</div>
        </div>
        <div
          v-for="(wp, idx) in activeWaypoints"
          :key="wp.id"
          class="wp-card"
          :class="{ checked: wp.checkedIn, selected: store.state.selectedWaypointId === wp.id }"
          @click="selectAndFocus(wp.id)"
        >
          <button class="icon-btn" title="点击更换图标" @click.stop="$emit('open-icon-picker', wp.id)">
            <GtaIcon :icon-key="wp.iconKey" :checked="wp.checkedIn" :size="34" :show-badge="true" />
          </button>

          <div class="wp-body">
            <div class="wp-title-row">
              <span class="wp-index mono">{{ String(idx + 1).padStart(2, '0') }}</span>
              <span class="wp-name">{{ wp.name }}</span>
            </div>
            <div class="wp-meta">
              <span v-if="wp.isStart" class="pill start">起点</span>
              <span v-if="wp.isEnd" class="pill end">终点</span>
              <span v-if="wp.timeConstraint.label" class="pill time">@{{ wp.timeConstraint.label }}</span>
              <span v-if="wp.checkedInAt" class="pill done mono">✓ {{ wp.checkedInAt }}</span>
            </div>
            <div v-if="wp.note" class="wp-note">{{ wp.note }}</div>
            <div class="wp-ops">
              <button class="mini-op" @click.stop="$emit('open-edit-waypoint', wp.id)">编辑</button>
              <button class="mini-op" @click.stop="store.setStartWaypoint(wp.id)">{{ wp.isStart ? '取消起点' : '设为起点' }}</button>
              <button class="mini-op" @click.stop="store.setEndWaypoint(wp.id)">{{ wp.isEnd ? '取消终点' : '设为终点' }}</button>
              <button class="mini-op danger" @click.stop="store.removeWaypoint(wp.id)">移除</button>
            </div>
          </div>

          <button
            class="checkin-btn"
            :class="{ done: wp.checkedIn }"
            :title="wp.checkedIn ? '取消打卡' : '点击打卡'"
            @click.stop="store.toggleCheckIn(wp.id)"
          >{{ wp.checkedIn ? '✓' : '打卡' }}</button>
        </div>
      </TransitionGroup>

      <form class="quick-add" @submit.prevent="handleQuickAdd">
        <input v-model="newPlaceName" class="liquid-input" placeholder="输入地点名回车快加，添加后可在列表中按需编辑…" />
        <button type="submit" class="liquid-btn accent" title="快速添加">+</button>
      </form>
    </aside>

    <transition name="slide-right">
      <aside v-if="aiOpen" class="right-drawer liquid-glass">
        <AiChatPanel :closable="true" @close="aiOpen = false" />
      </aside>
    </transition>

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
import { computed, defineAsyncComponent, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import TacticalMapCanvas from '@/components/map/TacticalMapCanvas.vue'
import { useTripStore } from '@/core/store'
import type { DayPlan } from '@/core/types'

const AiChatPanel = defineAsyncComponent(() => import('@/components/glass/AiChatPanel.vue'))

defineProps<{ pickingLabel?: string | null }>()

defineEmits<{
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

const store = useTripStore()
const mapRef = ref<InstanceType<typeof TacticalMapCanvas> | null>(null)
const aiOpen = ref(false)
const newPlaceName = ref('')
const pendingDeleteDay = ref<{ id: string; dayIndex: number; title: string; count: number } | null>(null)
const activeWaypoints = computed(() => store.activeDay.value?.waypoints || [])
const desktopSafeInsets = computed(() => ({ top: 84, right: aiOpen.value ? 392 : 28, bottom: 24, left: 380 }))

function askDeleteDay(d: DayPlan) {
  pendingDeleteDay.value = { id: d.id, dayIndex: d.dayIndex, title: d.title, count: d.waypoints.length }
}

function confirmDeleteDay() {
  if (!pendingDeleteDay.value) return
  store.removeDay(pendingDeleteDay.value.id)
  pendingDeleteDay.value = null
}

function selectAndFocus(id: string) {
  store.state.selectedWaypointId = id
  mapRef.value?.focusWaypoint(id)
}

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
    name, iconKey: inferGtaIcon(name),
    lng: Number.NaN, lat: Number.NaN,
    note: '手动添加坐标点', timeConstraint: { type: 'none' }, checkedIn: false
  }, true)
  if (ok) newPlaceName.value = ''
}
</script>

<style scoped>
.desktop-shell{position:relative;width:100%;height:100%;overflow:hidden}
.top-hud{position:absolute;top:16px;left:16px;right:16px;z-index:20;border-radius:22px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.hud-left,.hud-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.brand-tag{display:inline-flex;align-items:center;gap:7px;padding-right:10px;border-right:1px solid var(--divider)}
.brand-dot{width:10px;height:10px;border-radius:50%;background:var(--gta-gps);box-shadow:0 0 10px var(--gta-gps)}
.brand-name{font-weight:800;letter-spacing:.9px;font-size:14px}
.brand-city{font-size:11px;padding:3px 9px;border-radius:999px;background:var(--badge-bg);border:1px solid var(--divider);color:var(--text-primary);cursor:pointer;transition:all .16s ease}
.brand-city:hover{border-color:var(--gta-gps);background:rgba(168,85,247,.16)}
.day-tabs{display:flex;align-items:center;gap:4px}
.day-tab-wrap{display:inline-flex;align-items:center;border-radius:999px;border:1px solid transparent;transition:all .16s ease}
.day-tab-wrap.active{background:var(--badge-bg);border-color:var(--glass-border)}
.day-tab-wrap.active .day-tab{color:var(--text-primary)}
.day-tab{padding:6px 10px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--text-secondary);font-size:12.5px;font-weight:600;cursor:pointer;transition:all .16s ease}
.day-del-btn{width:18px;height:18px;margin-right:5px;border-radius:999px;border:none;background:transparent;color:var(--text-muted);font-size:13px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:all .14s ease}
.day-del-btn:hover{background:rgba(244,63,94,.24);color:#FDA4AF}
.day-tab.add-day{padding:6px 10px;border:1px dashed var(--divider)}
.empty-day-box{padding:24px 14px;border-radius:18px;border:1px dashed var(--glass-border);background:var(--badge-bg);display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px}
.empty-title{font-size:14px;font-weight:700}
.empty-sub{font-size:11.5px;color:var(--text-secondary);line-height:1.5}
.stat-chip{font-size:11.5px;color:var(--text-secondary);padding:5px 10px;border-radius:999px;background:var(--badge-bg)}
.left-sidebar{position:absolute;top:84px;left:16px;bottom:18px;width:348px;z-index:15;border-radius:26px;padding:16px;display:flex;flex-direction:column;gap:12px}
.sidebar-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.trip-title{font-size:16px;font-weight:700}
.trip-date{font-size:11.5px;color:var(--text-muted);margin-top:2px}
.waypoint-list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:9px;padding-right:4px}
.wp-card{display:flex;align-items:flex-start;gap:10px;padding:11px;border-radius:18px;background:var(--badge-bg);border:1px solid var(--divider);cursor:pointer;transition:all .18s ease}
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
.wp-ops{margin-top:7px;display:flex;gap:8px}
.mini-op{background:transparent;border:none;padding:0;font-size:11px;color:var(--text-muted);cursor:pointer}
.mini-op:hover{color:var(--text-primary)}
.mini-op.danger:hover{color:#FB7185}
.checkin-btn{padding:6px 10px;border-radius:999px;font-size:11.5px;font-weight:700;border:1px solid var(--glass-border);background:var(--glass-bg);color:var(--text-primary);cursor:pointer;flex-shrink:0}
.checkin-btn.done{background:#10B981;border-color:#34D399;color:#052E16}
.quick-add{display:flex;gap:8px}
.wp-move-move{transition:transform .38s cubic-bezier(.22,1,.36,1)}
.right-drawer{position:absolute;top:84px;right:16px;bottom:54px;width:360px;z-index:16;border-radius:26px;padding:16px}
.slide-right-enter-active,.slide-right-leave-active{transition:all .26s cubic-bezier(.22,1,.36,1)}
.slide-right-enter-from,.slide-right-leave-to{opacity:0;transform:translateX(28px)}
</style>
