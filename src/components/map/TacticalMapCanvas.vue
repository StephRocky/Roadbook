<template>
  <div
    ref="stageRef"
    class="map-stage"
    :class="[theme, { interacting: isInteracting }]"
    @wheel.prevent="onWheel"
    @mousedown="onMouseDown"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
  >
    <!-- Real AMap Minimalist Basemap Layer (Active when user enables AMap mode with JS Key) -->
    <div
      v-show="mapMode === 'amap'"
      ref="amapContainer"
      class="amap-layer"
    />

    <!-- Tactical Offline / Zero-Key Vector Radar Layer (Transforms in sync with virtual camera) -->
    <svg
      v-show="mapMode === 'tactical'"
      class="tactical-bg-svg"
      viewBox="0 0 1200 840"
      preserveAspectRatio="xMidYMid slice"
      :style="tacticalBgStyle"
    >
      <defs>
        <pattern id="gtaGrid" width="48" height="48" patternUnits="userSpaceOnUse">
          <path
            d="M 48 0 L 0 0 0 48"
            fill="none"
            :stroke="theme === 'dark' ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.055)'"
            stroke-width="1"
          />
        </pattern>
        <radialGradient id="radarGlow" cx="50%" cy="50%" r="55%">
          <stop offset="0%" :stop-color="theme === 'dark' ? 'rgba(168,85,247,0.14)' : 'rgba(168,85,247,0.10)'" />
          <stop offset="100%" stop-color="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>

      <rect width="1200" height="840" :fill="theme === 'dark' ? '#0D1117' : '#E7ECF2'" />
      <rect width="1200" height="840" fill="url(#gtaGrid)" />
      <rect width="1200" height="840" fill="url(#radarGlow)" />

      <!-- Minimalist Stylized River / Water Channel -->
      <path
        d="M -30 610 C 180 560, 320 670, 560 595 C 790 520, 960 650, 1240 580"
        fill="none"
        :stroke="theme === 'dark' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.25)'"
        stroke-width="34"
        stroke-linecap="round"
      />

      <!-- Minimalist City Ring Roads & Arteries -->
      <g
        fill="none"
        :stroke="theme === 'dark' ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.12)'"
        stroke-linecap="round"
      >
        <ellipse cx="600" cy="420" rx="430" ry="280" stroke-width="10" />
        <ellipse cx="600" cy="420" rx="250" ry="165" stroke-width="6" />
        <path d="M 80 180 L 1120 660" stroke-width="6" />
        <path d="M 110 680 L 1090 160" stroke-width="6" />
        <path d="M 600 40 L 600 800" stroke-width="5" />
        <path d="M 60 420 L 1140 420" stroke-width="5" />
      </g>

      <!-- Tactical Compass Crosshair -->
      <g :stroke="theme === 'dark' ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.10)'" stroke-dasharray="4 6">
        <circle cx="600" cy="420" r="340" fill="none" />
      </g>
    </svg>

    <!-- 1:1 Pixel-Locked Interactive GTA Route & Blips SVG Overlay -->
    <svg
      ref="overlaySvg"
      class="route-overlay-svg"
      :viewBox="`0 0 ${stageW} ${stageH}`"
    >
      <defs>
        <filter id="gpsGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <linearGradient id="doneGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#34D399" />
          <stop offset="100%" stop-color="#38BDF8" />
        </linearGradient>
      </defs>

      <!-- Full GTA Purple GPS Path -->
      <g v-if="projectedPoints.length > 1">
        <!-- Bold Black GTA Road Casing -->
        <path
          :d="fullPathD"
          fill="none"
          stroke="#0A0C0F"
          stroke-width="10"
          stroke-linecap="round"
          stroke-linejoin="round"
          opacity="0.88"
        />
        <!-- Classic GTA Purple GPS Route -->
        <path
          :d="fullPathD"
          fill="none"
          stroke="#A855F7"
          stroke-width="5.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          filter="url(#gpsGlow)"
          :stroke-dasharray="isReplaying ? '12 8' : 'none'"
        />
        <!-- Completed Progress Segment -->
        <path
          v-if="completedPathD"
          :d="completedPathD"
          fill="none"
          stroke="url(#doneGrad)"
          stroke-width="5.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          filter="url(#gpsGlow)"
        />
      </g>

      <!-- Segment Distance Badges (Hide when segment is too short on screen to avoid clutter) -->
      <g
        v-for="(seg, idx) in segmentMidpoints"
        :key="`seg_${idx}`"
        class="dist-chip"
      >
        <rect
          :x="seg.x - 26"
          :y="seg.y - 11"
          width="52"
          height="20"
          rx="10"
          :fill="theme === 'dark' ? 'rgba(13,17,23,0.82)' : 'rgba(255,255,255,0.88)'"
          stroke="rgba(168,85,247,0.45)"
          stroke-width="1"
        />
        <text
          :x="seg.x"
          :y="seg.y + 3"
          text-anchor="middle"
          font-size="10"
          font-weight="700"
          font-family="SF Mono, Menlo, monospace"
          :fill="theme === 'dark' ? '#E9D5FF' : '#6B21A8'"
        >
          {{ seg.km }}km
        </text>
      </g>

      <!-- Waypoint Blip Nodes -->
      <g
        v-for="(pt, idx) in projectedPoints"
        :key="`${pt.wp.id}_${replayTick}`"
        class="blip-node"
        :class="{
          checked: pt.wp.checkedIn,
          selected: selectedWaypointId === pt.wp.id,
          visible: idx < visibleCount
        }"
        :transform="`translate(${pt.x}, ${pt.y})`"
        @click.stop="onBlipClick(pt.wp.id)"
        @dblclick.stop="$emit('toggle-checkin', pt.wp.id)"
        @touchstart="onBlipTouchStart($event, pt.wp.id)"
        @touchmove="onBlipTouchMove"
        @touchend="onBlipTouchEnd"
        @touchcancel="onBlipTouchEnd"
      >
        <!-- Ambient Pulse Ring on Active/Next Target -->
        <circle
          v-if="idx === nextTargetIndex"
          cx="0"
          cy="0"
          r="24"
          fill="none"
          stroke="#A855F7"
          stroke-width="2.5"
          class="pulse-circle"
        />

        <!-- Blip Base Pedestal -->
        <circle
          cx="0"
          cy="0"
          r="20"
          :fill="pt.wp.checkedIn ? 'rgba(16,185,129,0.22)' : theme === 'dark' ? 'rgba(13,17,23,0.78)' : 'rgba(255,255,255,0.88)'"
          :stroke="pt.wp.checkedIn ? '#34D399' : selectedWaypointId === pt.wp.id ? '#A855F7' : '#0A0C0F'"
          stroke-width="2.5"
        />

        <!-- Embedded GTA SVG Icon -->
        <g
          transform="translate(-16, -16) scale(0.73)"
          :style="{ color: pt.wp.checkedIn ? getIconSpec(pt.wp.iconKey).accentColor : getIconSpec(pt.wp.iconKey).mutedColor }"
          v-html="getIconSpec(pt.wp.iconKey).svgBody"
        />

        <!-- Order Index Pill -->
        <g transform="translate(-17, -17)">
          <circle cx="0" cy="0" r="8.5" fill="#0A0C0F" stroke="rgba(255,255,255,0.3)" stroke-width="1" />
          <text
            x="0"
            y="3.5"
            text-anchor="middle"
            font-size="9.5"
            font-weight="800"
            fill="#FFFFFF"
            font-family="SF Mono, Menlo, monospace"
          >
            {{ idx + 1 }}
          </text>
        </g>

        <!-- Role / Check-in Badge -->
        <g v-if="pt.wp.checkedIn" transform="translate(16, -16)">
          <circle cx="0" cy="0" r="8" fill="#10B981" stroke="#0A0C0F" stroke-width="2" />
          <text x="0" y="3.5" text-anchor="middle" font-size="9" font-weight="900" fill="#052E16">✓</text>
        </g>
        <g v-else-if="pt.wp.isStart || pt.wp.isEnd" transform="translate(18, -16)">
          <rect x="-13" y="-8" width="26" height="15" rx="6" :fill="pt.wp.isStart ? '#10B981' : '#F43F5E'" stroke="#0A0C0F" stroke-width="1.5" />
          <text x="0" y="3" text-anchor="middle" font-size="8.5" font-weight="800" fill="#FFF">
            {{ pt.wp.isStart ? '起' : '终' }}
          </text>
        </g>

        <!-- Clean Label Pill -->
        <g transform="translate(0, 32)">
          <rect
            :x="-labelWidth(pt.wp.name) / 2"
            y="-10"
            :width="labelWidth(pt.wp.name)"
            height="20"
            rx="10"
            :fill="theme === 'dark' ? 'rgba(13,17,23,0.84)' : 'rgba(255,255,255,0.92)'"
            :stroke="pt.wp.checkedIn ? 'rgba(52,211,153,0.5)' : 'rgba(255,255,255,0.16)'"
            stroke-width="1"
          />
          <text
            x="0"
            y="3.5"
            text-anchor="middle"
            font-size="11"
            font-weight="700"
            :fill="theme === 'dark' ? '#F8FAFC' : '#0F172A'"
          >
            {{ pt.wp.name }}
          </text>
        </g>
      </g>

      <!-- Animated GTA Player Arrow (Pixel-locked during zoom/pan, smooth glide on check-in) -->
      <g
        v-if="playerState"
        class="gta-player-arrow"
        :class="{ 'no-transition': isInteracting }"
        :style="{
          transform: `translate(${playerState.x}px, ${playerState.y}px) rotate(${playerState.angle}deg)`
        }"
      >
        <!-- Radar Vision Cone -->
        <path
          d="M 0 0 L -24 -48 A 54 54 0 0 1 24 -48 Z"
          fill="rgba(56, 189, 248, 0.24)"
        />
        <!-- Classic GTA Player Cursor -->
        <path
          d="M 0 -17 L 13 13 L 0 6 L -13 13 Z"
          fill="#FFFFFF"
          stroke="#0A0C0F"
          stroke-width="3.6"
          stroke-linejoin="round"
        />
      </g>
    </svg>

    <!-- Long-Press Drop-Pin Ripple Feedback -->
    <transition name="ripple">
      <div
        v-if="dropPinRipple"
        class="drop-pin-ripple"
        :style="{ left: `${dropPinRipple.x}px`, top: `${dropPinRipple.y}px` }"
      />
    </transition>

    <!-- One-Finger Zoom Visual Indicator -->
    <transition name="fade">
      <div
        v-if="oneFingerZoomHud"
        class="one-finger-zoom-hud liquid-glass-elevated mono"
        :style="{ left: `${oneFingerZoomHud.x}px`, top: `${oneFingerZoomHud.y}px` }"
      >
        {{ zoomDisplayText }}
      </div>
    </transition>

    <!-- Floating Liquid Glass Map Zoom & Camera Controls -->
    <div
      class="map-controls"
      :style="mapControlsStyle"
      @mousedown.stop
      @touchstart.stop
      @dblclick.stop
    >
      <transition name="pop-mini">
        <button
          v-if="Math.abs(activeRotation) > 1.5"
          class="map-ctrl-btn liquid-glass compass-btn"
          title="重置正北方向"
          @click="resetRotation"
        >
          <span class="compass-arrow" :style="{ transform: `rotate(${-activeRotation}deg)` }">▲</span>
        </button>
      </transition>
      <div class="ctrl-group liquid-glass">
        <button class="ctrl-item" title="放大" @click="zoomIn">+</button>
        <div class="ctrl-divider" />
        <button class="ctrl-item" title="缩小" @click="zoomOut">−</button>
      </div>
      <button class="map-ctrl-btn liquid-glass" title="全览路线" @click="fitRouteBounds(true)">
        ⌖
      </button>
    </div>

    <!-- Floating Map Status Corner Badge -->
    <div
      class="map-hud-badge liquid-glass"
      :style="hudBadgeStyle"
      @mousedown.stop
      @touchstart.stop
    >
      <span class="status-dot" :class="{ online: mapMode === 'amap' && amapReady }" />
      <span class="mono">
        {{ mapMode === 'amap' ? 'AMAP LIVE SYNC' : 'TACTICAL RADAR' }} · {{ zoomDisplayText }}
      </span>
      <span v-if="amapError" class="err-hint">· {{ amapError }}</span>
    </div>

    <!-- Quick Check-in Floating Card when a map node is selected -->
    <transition name="pop">
      <div
        v-if="selectedWaypoint"
        class="selected-popover liquid-glass-elevated"
        :style="popoverStyle"
        @mousedown.stop
        @touchstart.stop
        @dblclick.stop
      >
        <div class="pop-head">
          <GtaIcon :icon-key="selectedWaypoint.iconKey" :checked="selectedWaypoint.checkedIn" :size="36" />
          <div class="pop-info">
            <div class="pop-title">{{ selectedWaypoint.name }}</div>
            <div class="pop-sub">
              <span v-if="selectedWaypoint.timeConstraint.label" class="tag-pill">
                @{{ selectedWaypoint.timeConstraint.label }}
              </span>
              <span>{{ selectedWaypoint.note || selectedWaypoint.address || '点击下方完成打卡' }}</span>
            </div>
          </div>
          <button class="close-x" @click="$emit('select-waypoint', null)">✕</button>
        </div>
        <div class="pop-actions">
          <button
            class="liquid-pill"
            :class="selectedWaypoint.checkedIn ? 'success' : 'primary'"
            @click="$emit('toggle-checkin', selectedWaypoint.id)"
          >
            {{ selectedWaypoint.checkedIn ? `✓ 已打卡 (${selectedWaypoint.checkedInAt || '刚刚'})` : '📍 抵达打卡' }}
          </button>
          <button class="liquid-btn" @click="$emit('open-icon-picker', selectedWaypoint.id)">
            更换图标
          </button>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { GTA_ICONS } from '@/assets/gta-icons/icons'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { haversineKm } from '@/core/routeOptimizer'
import { loadAmapSdk, reverseGeocodeAmap } from '@/core/services/amap'
import type { GtaIconKey, Waypoint } from '@/core/types'

export interface SafeInsets {
  top?: number
  right?: number
  bottom?: number
  left?: number
}

interface ProjectedPoint {
  wp: Waypoint
  idx: number
  x: number
  y: number
}

const props = withDefaults(
  defineProps<{
    waypoints: Waypoint[]
    selectedWaypointId: string | null
    theme: 'dark' | 'light'
    mapMode: 'tactical' | 'amap'
    amapKey: string
    amapSecurityCode: string
    replayTick: number
    safeInsets?: SafeInsets
  }>(),
  {
    safeInsets: () => ({ top: 80, right: 24, bottom: 24, left: 24 })
  }
)

const emit = defineEmits<{
  (e: 'select-waypoint', id: string | null): void
  (e: 'toggle-checkin', id: string): void
  (e: 'open-icon-picker', id: string): void
  (e: 'drop-pin', payload: { lng: number; lat: number; name?: string; address?: string }): void
}>()

// Dynamic container size (1:1 CSS pixels with AMap container)
const stageRef = ref<HTMLElement | null>(null)
const stageW = ref(1000)
const stageH = ref(680)
let resizeObserver: ResizeObserver | null = null

const insets = computed(() => ({
  top: props.safeInsets?.top ?? 80,
  right: props.safeInsets?.right ?? 24,
  bottom: props.safeInsets?.bottom ?? 24,
  left: props.safeInsets?.left ?? 24
}))

// AMap live instance & real-time projection state
const amapContainer = ref<HTMLElement | null>(null)
const amapError = ref('')
const amapReady = ref(false)
const amapZoom = ref(12)
const amapRotation = ref(0)
const amapProjectedPoints = shallowRef<ProjectedPoint[]>([])
let amapInstance: any = null
let amapRafId: number | null = null
let amapRafUntil = 0
let amapContinuousLock = false

// Tactical Radar virtual camera state (pan / zoom / rotate)
const tacScale = ref(1)
const tacTx = ref(0)
const tacTy = ref(0)
const tacRotation = ref(0)
const isInteracting = ref(false)
let inertiaRafId: number | null = null

// Gesture visual feedback states
const dropPinRipple = ref<{ x: number; y: number } | null>(null)
const oneFingerZoomHud = ref<{ x: number; y: number } | null>(null)

// Sequential node lighting animation state
const visibleCount = ref(props.waypoints.length)
const isReplaying = ref(false)
let replayTimers: number[] = []

function triggerHaptic(pattern: number | number[] = 12) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern)
    } catch {
      // ignore unsupported browsers
    }
  }
}

function runLightUpAnimation() {
  replayTimers.forEach((t) => window.clearTimeout(t))
  replayTimers = []
  visibleCount.value = 0
  isReplaying.value = true
  props.waypoints.forEach((_, idx) => {
    const t = window.setTimeout(() => {
      visibleCount.value = idx + 1
      if (idx === props.waypoints.length - 1) {
        isReplaying.value = false
      }
    }, 160 * (idx + 1))
    replayTimers.push(t)
  })
}

watch(
  () => props.replayTick,
  () => runLightUpAnimation()
)

watch(
  () => props.waypoints.length,
  (n) => {
    if (visibleCount.value < n) visibleCount.value = n
  }
)

// ==================== TACTICAL RADAR GEOGRAPHIC PROJECTION ====================

const tacticalGeoBounds = computed(() => {
  const list = props.waypoints
  if (list.length === 0) {
    return {
      centerLng: 104.0668,
      centerLat: 30.657,
      cosLat: Math.cos((30.657 * Math.PI) / 180),
      pxPerDeg: 4000,
      originX: stageW.value / 2,
      originY: stageH.value / 2
    }
  }

  const lngs = list.map((w) => w.lng)
  const lats = list.map((w) => w.lat)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)

  const centerLng = (minLng + maxLng) / 2
  const centerLat = (minLat + maxLat) / 2
  const cosLat = Math.cos((centerLat * Math.PI) / 180)

  const spanX = Math.max((maxLng - minLng) * cosLat, 0.018)
  const spanY = Math.max(maxLat - minLat, 0.018)

  const safeW = Math.max(220, stageW.value - insets.value.left - insets.value.right - 96)
  const safeH = Math.max(180, stageH.value - insets.value.top - insets.value.bottom - 96)
  const pxPerDeg = Math.min(safeW / spanX, safeH / spanY)

  const originX = insets.value.left + (stageW.value - insets.value.left - insets.value.right) / 2
  const originY = insets.value.top + (stageH.value - insets.value.top - insets.value.bottom) / 2

  return { centerLng, centerLat, cosLat, pxPerDeg, originX, originY }
})

function projectTacticalPoint(lng: number, lat: number): { x: number; y: number } {
  const b = tacticalGeoBounds.value
  const bx = b.originX + (lng - b.centerLng) * b.cosLat * b.pxPerDeg
  const by = b.originY - (lat - b.centerLat) * b.pxPerDeg

  const cx = stageW.value / 2
  const cy = stageH.value / 2
  const dx = (bx - cx) * tacScale.value
  const dy = (by - cy) * tacScale.value
  const rad = (tacRotation.value * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)

  return {
    x: Number((cx + tacTx.value + dx * cos - dy * sin).toFixed(1)),
    y: Number((cy + tacTy.value + dx * sin + dy * cos).toFixed(1))
  }
}

function unprojectTacticalPoint(sx: number, sy: number): { lng: number; lat: number } {
  const b = tacticalGeoBounds.value
  const cx = stageW.value / 2
  const cy = stageH.value / 2

  const rx = sx - cx - tacTx.value
  const ry = sy - cy - tacTy.value
  const rad = (-tacRotation.value * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)

  const bx = cx + (rx * cos - ry * sin) / tacScale.value
  const by = cy + (rx * sin + ry * cos) / tacScale.value

  const lng = b.centerLng + (bx - b.originX) / (b.cosLat * b.pxPerDeg)
  const lat = b.centerLat - (by - b.originY) / b.pxPerDeg
  return {
    lng: Number(lng.toFixed(5)),
    lat: Number(lat.toFixed(5))
  }
}

const tacticalProjectedPoints = computed<ProjectedPoint[]>(() => {
  return props.waypoints.map((wp, idx) => {
    const pt = projectTacticalPoint(wp.lng, wp.lat)
    return { wp, idx, x: pt.x, y: pt.y }
  })
})

const tacticalBgStyle = computed(() => ({
  transform: `translate3d(${tacTx.value}px, ${tacTy.value}px, 0) scale(${tacScale.value}) rotate(${tacRotation.value}deg)`,
  transformOrigin: 'center center'
}))

// Unified projected points (Real-time AMap pixel projection vs Tactical Radar projection)
const projectedPoints = computed<ProjectedPoint[]>(() => {
  if (props.mapMode === 'amap' && amapReady.value && amapProjectedPoints.value.length === props.waypoints.length) {
    return amapProjectedPoints.value
  }
  return tacticalProjectedPoints.value
})

const activeRotation = computed(() =>
  props.mapMode === 'amap' && amapReady.value ? amapRotation.value : tacRotation.value
)

const zoomDisplayText = computed(() => {
  if (props.mapMode === 'amap' && amapReady.value) {
    return `Z${amapZoom.value.toFixed(1)}`
  }
  return `${tacScale.value.toFixed(1)}×`
})

// ==================== SVG PATHS & ROUTE METRICS ====================

function buildSmoothCurve(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return ''
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const mx = (p0.x + p1.x) / 2
    const my = (p0.y + p1.y) / 2
    d += ` Q ${p0.x} ${p0.y}, ${mx} ${my}`
  }
  const last = pts[pts.length - 1]
  d += ` T ${last.x} ${last.y}`
  return d
}

const fullPathD = computed(() => buildSmoothCurve(projectedPoints.value))

const lastCheckedIdx = computed(() => {
  let last = -1
  props.waypoints.forEach((w, i) => {
    if (w.checkedIn) last = i
  })
  return last
})

const nextTargetIndex = computed(() => {
  return props.waypoints.findIndex((w) => !w.checkedIn)
})

const completedPathD = computed(() => {
  if (lastCheckedIdx.value <= 0) return ''
  return buildSmoothCurve(projectedPoints.value.slice(0, lastCheckedIdx.value + 1))
})

const segmentMidpoints = computed(() => {
  const pts = projectedPoints.value
  const res: { x: number; y: number; km: string }[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const screenDist = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y)
    if (screenDist < 68) continue
    const km = haversineKm(pts[i].wp, pts[i + 1].wp)
    res.push({
      x: (pts[i].x + pts[i + 1].x) / 2,
      y: (pts[i].y + pts[i + 1].y) / 2,
      km: km.toFixed(1)
    })
  }
  return res
})

const playerState = computed(() => {
  const pts = projectedPoints.value
  if (pts.length === 0) return null
  const idx = lastCheckedIdx.value >= 0 ? lastCheckedIdx.value : 0
  const curr = pts[idx]
  const target = pts[Math.min(idx + 1, pts.length - 1)]
  const prev = pts[Math.max(idx - 1, 0)]

  let dx = target.x - curr.x
  let dy = target.y - curr.y
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
    dx = curr.x - prev.x
    dy = curr.y - prev.y
  }
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90
  return { x: curr.x, y: curr.y, angle }
})

const selectedWaypoint = computed(() =>
  props.waypoints.find((w) => w.id === props.selectedWaypointId) || null
)

function getIconSpec(key: GtaIconKey) {
  return GTA_ICONS[key] || GTA_ICONS.custom
}

function labelWidth(text: string): number {
  return Math.min(180, Math.max(66, text.length * 12 + 22))
}

// Dynamic positioning for floating controls & popover respecting mobile bottom sheet
const mapControlsStyle = computed(() => ({
  right: `${Math.max(14, insets.value.right - 10)}px`,
  bottom: `${Math.max(54, insets.value.bottom + 42)}px`
}))

const hudBadgeStyle = computed(() => ({
  right: `${Math.max(14, insets.value.right - 10)}px`,
  bottom: `${Math.max(14, insets.value.bottom + 8)}px`
}))

const popoverStyle = computed(() => ({
  bottom: `${Math.max(24, insets.value.bottom + 14)}px`
}))

// ==================== AMAP REAL-TIME 60FPS SYNC ENGINE ====================

function syncAmapProjection() {
  if (!amapInstance || !window.AMap || props.mapMode !== 'amap') return
  try {
    const z = amapInstance.getZoom?.()
    if (typeof z === 'number' && !Number.isNaN(z)) {
      amapZoom.value = Number(z.toFixed(2))
    }
    const rot = amapInstance.getRotation?.()
    if (typeof rot === 'number' && !Number.isNaN(rot)) {
      amapRotation.value = Number(rot.toFixed(1))
    }

    const nextPts: ProjectedPoint[] = props.waypoints.map((wp, idx) => {
      const pixel = amapInstance.lngLatToContainer(new window.AMap.LngLat(wp.lng, wp.lat))
      return {
        wp,
        idx,
        x: Number((pixel?.x ?? 0).toFixed(1)),
        y: Number((pixel?.y ?? 0).toFixed(1))
      }
    })
    amapProjectedPoints.value = nextPts
  } catch {
    // ignore transient projection calls during destroy
  }
}

function runAmapRafTick() {
  syncAmapProjection()
  if (amapContinuousLock || performance.now() < amapRafUntil) {
    amapRafId = window.requestAnimationFrame(runAmapRafTick)
  } else {
    amapRafId = null
    isInteracting.value = false
  }
}

function kickAmapSync(durationMs = 360) {
  amapRafUntil = Math.max(amapRafUntil, performance.now() + durationMs)
  if (!amapRafId) {
    amapRafId = window.requestAnimationFrame(runAmapRafTick)
  }
}

function fitRouteBounds(animate = true) {
  if (props.mapMode === 'amap' && amapInstance && window.AMap) {
    const list = props.waypoints
    if (list.length === 0) return
    isInteracting.value = true
    if (list.length === 1) {
      amapInstance.setZoomAndCenter(14, [list[0].lng, list[0].lat], !animate)
    } else {
      const lngs = list.map((w) => w.lng)
      const lats = list.map((w) => w.lat)
      const sw = new window.AMap.LngLat(Math.min(...lngs), Math.min(...lats))
      const ne = new window.AMap.LngLat(Math.max(...lngs), Math.max(...lats))
      const bounds = new window.AMap.Bounds(sw, ne)
      const padTop = Math.round(insets.value.top + 36)
      const padRight = Math.round(insets.value.right + 44)
      const padBottom = Math.round(insets.value.bottom + 52)
      const padLeft = Math.round(insets.value.left + 44)
      amapInstance.setBounds(bounds, !animate, [padTop, padRight, padBottom, padLeft])
    }
    kickAmapSync(animate ? 650 : 120)
    return
  }

  // Tactical mode smooth reset
  stopInertia()
  tacScale.value = 1
  tacTx.value = 0
  tacTy.value = 0
  tacRotation.value = 0
}

function zoomIn() {
  if (props.mapMode === 'amap' && amapInstance) {
    isInteracting.value = true
    amapInstance.setZoom(Math.min(20, amapInstance.getZoom() + 1.15), false)
    kickAmapSync(480)
  } else {
    zoomTacticalAt(stageW.value / 2, stageH.value / 2, 1.35)
  }
}

function zoomOut() {
  if (props.mapMode === 'amap' && amapInstance) {
    isInteracting.value = true
    amapInstance.setZoom(Math.max(3, amapInstance.getZoom() - 1.15), false)
    kickAmapSync(480)
  } else {
    zoomTacticalAt(stageW.value / 2, stageH.value / 2, 1 / 1.35)
  }
}

function resetRotation() {
  triggerHaptic(10)
  if (props.mapMode === 'amap' && amapInstance) {
    isInteracting.value = true
    amapInstance.setRotation?.(0, false)
    kickAmapSync(420)
  } else {
    tacRotation.value = 0
  }
}

function focusWaypoint(wpId: string) {
  const wp = props.waypoints.find((w) => w.id === wpId)
  if (!wp) return
  if (props.mapMode === 'amap' && amapInstance) {
    isInteracting.value = true
    const targetZoom = Math.max(amapInstance.getZoom(), 13.5)
    amapInstance.setZoomAndCenter(targetZoom, [wp.lng, wp.lat], false)
    kickAmapSync(600)
    return
  }
  const pt = projectTacticalPoint(wp.lng, wp.lat)
  const targetX = insets.value.left + (stageW.value - insets.value.left - insets.value.right) / 2
  const targetY = insets.value.top + (stageH.value - insets.value.top - insets.value.bottom) / 2
  tacTx.value += targetX - pt.x
  tacTy.value += targetY - pt.y
}

defineExpose({
  zoomIn,
  zoomOut,
  fitRouteBounds,
  resetRotation,
  focusWaypoint
})

async function initOrUpdateAmap() {
  if (props.mapMode !== 'amap' || !props.amapKey || !amapContainer.value) return
  amapError.value = ''
  try {
    const AMap = await loadAmapSdk(props.amapKey, props.amapSecurityCode)
    const centerWp = props.waypoints[0] || { lng: 104.0668, lat: 30.657 }
    const style = props.theme === 'dark' ? 'amap://styles/dark' : 'amap://styles/whitesmoke'

    if (!amapInstance) {
      amapInstance = new AMap.Map(amapContainer.value, {
        zoom: 12,
        zooms: [3, 20],
        center: [centerWp.lng, centerWp.lat],
        mapStyle: style,
        features: ['bg', 'road', 'building'],
        showLabel: false,
        viewMode: '2D',
        rotateEnable: true,
        touchZoom: true,
        touchZoomCenter: 0,
        dragEnable: true,
        doubleClickZoom: true,
        animateEnable: true
      })

      const onCameraStart = () => {
        isInteracting.value = true
        amapContinuousLock = true
        kickAmapSync(500)
      }
      const onCameraMove = () => {
        isInteracting.value = true
        syncAmapProjection()
        kickAmapSync(220)
      }
      const onCameraEnd = () => {
        amapContinuousLock = false
        syncAmapProjection()
        kickAmapSync(180)
      }

      amapInstance.on('movestart', onCameraStart)
      amapInstance.on('zoomstart', onCameraStart)
      amapInstance.on('mapmove', onCameraMove)
      amapInstance.on('zoomchange', onCameraMove)
      amapInstance.on('dragging', onCameraMove)
      amapInstance.on('rotatechange', onCameraMove)
      amapInstance.on('resize', onCameraMove)
      amapInstance.on('moveend', onCameraEnd)
      amapInstance.on('zoomend', onCameraEnd)
      amapInstance.on('dragend', onCameraEnd)
      amapInstance.on('complete', () => {
        amapReady.value = true
        fitRouteBounds(false)
        syncAmapProjection()
      })

      amapReady.value = true
      fitRouteBounds(false)
      syncAmapProjection()
    } else {
      amapInstance.setMapStyle(style)
      amapReady.value = true
      syncAmapProjection()
    }
  } catch (err: any) {
    amapReady.value = false
    amapError.value = err?.message || '高德底图加载失败'
  }
}

watch(() => [props.mapMode, props.theme, props.amapKey], () => {
  if (props.mapMode === 'amap') {
    initOrUpdateAmap()
  }
})

// Re-sync & fit when waypoints list changes (e.g. switching day, importing markdown, optimizing)
watch(
  () => props.waypoints.map((w) => `${w.id}:${w.lng}:${w.lat}`).join('|'),
  (nextSig, prevSig) => {
    if (props.mapMode === 'amap' && amapReady.value) {
      syncAmapProjection()
      if (!prevSig || nextSig.split('|')[0] !== prevSig.split('|')[0]) {
        fitRouteBounds(true)
      }
    }
  }
)

// ==================== TACTICAL CAMERA HELPERS & INERTIA ====================

function clampScale(s: number) {
  return Math.max(0.55, Math.min(6.0, s))
}

function zoomTacticalAt(anchorX: number, anchorY: number, factor: number) {
  const cx = stageW.value / 2
  const cy = stageH.value / 2
  const oldScale = tacScale.value
  const newScale = clampScale(oldScale * factor)
  const ratio = newScale / oldScale

  tacTx.value = (anchorX - cx) - (anchorX - cx - tacTx.value) * ratio
  tacTy.value = (anchorY - cy) - (anchorY - cy - tacTy.value) * ratio
  tacScale.value = newScale
}

function stopInertia() {
  if (inertiaRafId) {
    window.cancelAnimationFrame(inertiaRafId)
    inertiaRafId = null
  }
}

function startInertia(vx: number, vy: number) {
  stopInertia()
  let curVx = vx
  let curVy = vy
  const step = () => {
    curVx *= 0.92
    curVy *= 0.92
    if (Math.hypot(curVx, curVy) < 0.25) {
      inertiaRafId = null
      isInteracting.value = false
      return
    }
    tacTx.value += curVx
    tacTy.value += curVy
    inertiaRafId = window.requestAnimationFrame(step)
  }
  inertiaRafId = window.requestAnimationFrame(step)
}

// ==================== LONG-PRESS DROP PIN ====================

let longPressTimer: number | null = null

function clearLongPress() {
  if (longPressTimer !== null) {
    window.clearTimeout(longPressTimer)
    longPressTimer = null
  }
}

async function handleDropPinAt(clientX: number, clientY: number) {
  if (!stageRef.value) return
  const rect = stageRef.value.getBoundingClientRect()
  const sx = clientX - rect.left
  const sy = clientY - rect.top

  triggerHaptic([16, 30, 12])
  dropPinRipple.value = { x: sx, y: sy }
  window.setTimeout(() => {
    dropPinRipple.value = null
  }, 680)

  let lng: number
  let lat: number

  if (props.mapMode === 'amap' && amapInstance && window.AMap) {
    const lnglat = amapInstance.containerToLngLat(new window.AMap.Pixel(sx, sy))
    lng = Number(lnglat.lng.toFixed(5))
    lat = Number(lnglat.lat.toFixed(5))
  } else {
    const geo = unprojectTacticalPoint(sx, sy)
    lng = geo.lng
    lat = geo.lat
  }

  let name: string | undefined
  let address: string | undefined
  if (props.amapKey) {
    const geoInfo = await reverseGeocodeAmap(lng, lat, props.amapKey, props.amapSecurityCode).catch(() => null)
    if (geoInfo) {
      name = geoInfo.name
      address = geoInfo.address
    }
  }

  emit('drop-pin', { lng, lat, name, address })
}

// ==================== BLIP TOUCH (LONG-PRESS TO PICK ICON) ====================

let blipLongPressTimer: number | null = null
let blipLongPressTriggered = false
let blipTouchStart = { x: 0, y: 0 }

function onBlipTouchStart(e: TouchEvent, wpId: string) {
  if (e.touches.length !== 1) {
    clearBlipLongPress()
    return
  }
  clearLongPress()
  blipLongPressTriggered = false
  blipTouchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  blipLongPressTimer = window.setTimeout(() => {
    blipLongPressTriggered = true
    triggerHaptic(18)
    emit('open-icon-picker', wpId)
  }, 460)
}

function onBlipTouchMove(e: TouchEvent) {
  if (!blipLongPressTimer || e.touches.length !== 1) return
  const dist = Math.hypot(
    e.touches[0].clientX - blipTouchStart.x,
    e.touches[0].clientY - blipTouchStart.y
  )
  if (dist > 10) clearBlipLongPress()
}

function onBlipTouchEnd() {
  clearBlipLongPress()
}

function clearBlipLongPress() {
  if (blipLongPressTimer !== null) {
    window.clearTimeout(blipLongPressTimer)
    blipLongPressTimer = null
  }
}

function onBlipClick(wpId: string) {
  if (blipLongPressTriggered) {
    blipLongPressTriggered = false
    return
  }
  emit('select-waypoint', wpId)
}

// ==================== DESKTOP WHEEL & MOUSE PAN ====================

function onWheel(e: WheelEvent) {
  if (props.mapMode === 'amap') {
    kickAmapSync(320)
    return
  }
  if (!stageRef.value) return
  stopInertia()
  const rect = stageRef.value.getBoundingClientRect()
  const ax = e.clientX - rect.left
  const ay = e.clientY - rect.top
  const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14
  zoomTacticalAt(ax, ay, factor)
}

function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return
  const target = e.target as HTMLElement | null
  const isOnBlip = !!target?.closest('.blip-node')

  if (!isOnBlip) {
    clearLongPress()
    const downX = e.clientX
    const downY = e.clientY
    longPressTimer = window.setTimeout(() => {
      handleDropPinAt(downX, downY)
    }, 560)
  }

  if (props.mapMode === 'amap') {
    const cancelMove = (ev: MouseEvent) => {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) {
        clearLongPress()
      }
    }
    const cleanUp = () => {
      clearLongPress()
      window.removeEventListener('mousemove', cancelMove)
      window.removeEventListener('mouseup', cleanUp)
    }
    window.addEventListener('mousemove', cancelMove)
    window.addEventListener('mouseup', cleanUp)
    return
  }

  if (isOnBlip) return
  stopInertia()
  isInteracting.value = true
  let lastX = e.clientX
  let lastY = e.clientY
  let vx = 0
  let vy = 0

  const onMove = (ev: MouseEvent) => {
    const dx = ev.clientX - lastX
    const dy = ev.clientY - lastY
    if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) {
      clearLongPress()
    }
    tacTx.value += dx
    tacTy.value += dy
    vx = dx
    vy = dy
    lastX = ev.clientX
    lastY = ev.clientY
  }

  const onUp = () => {
    clearLongPress()
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
    if (Math.hypot(vx, vy) > 2) {
      startInertia(vx, vy)
    } else {
      isInteracting.value = false
    }
  }

  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

// ==================== MOBILE MULTI-TOUCH GESTURE ENGINE ====================
// Supports:
// 1. Pinch-to-zoom + Two-finger pan + Two-finger rotate (AMap synced 60fps & Tactical native)
// 2. Single-finger drag + inertia (Tactical native / AMap synced)
// 3. Double-tap to zoom in
// 4. Double-tap-and-drag one-finger zoom (works on BOTH AMap & Tactical!)
// 5. Two-finger single tap to zoom out (works on BOTH AMap & Tactical!)
// 6. Long-press to drop pin (with AMap reverse geocoding!)

let lastSingleTap = { time: 0, x: 0, y: 0 }
let doubleTapArmed = false
let oneFingerZooming = false
let oneFingerStartY = 0
let oneFingerAnchor = { x: 0, y: 0 }
let oneFingerInitZoom = 12
let oneFingerInitScale = 1

let twoFingerTapCandidate = false
let twoFingerStartTime = 0
let twoFingerStartPos: { x0: number; y0: number; x1: number; y1: number } | null = null

let singleDragActive = false
let singleDragLast = { x: 0, y: 0 }
let singleDragVel = { vx: 0, vy: 0 }
let singleStartPos = { x: 0, y: 0 }

let pinchState: {
  lastMidX: number
  lastMidY: number
  lastDist: number
  lastAngle: number
  initAngle: number
  rotationUnlocked: boolean
} | null = null

function getTouchMetrics(t0: Touch, t1: Touch) {
  const rect = stageRef.value?.getBoundingClientRect()
  const ox = rect?.left ?? 0
  const oy = rect?.top ?? 0
  const x0 = t0.clientX - ox
  const y0 = t0.clientY - oy
  const x1 = t1.clientX - ox
  const y1 = t1.clientY - oy
  return {
    midX: (x0 + x1) / 2,
    midY: (y0 + y1) / 2,
    dist: Math.max(1, Math.hypot(x1 - x0, y1 - y0)),
    angle: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI
  }
}

function onTouchStart(e: TouchEvent) {
  clearLongPress()
  stopInertia()

  const target = e.target as HTMLElement | null
  const isOnBlip = !!target?.closest('.blip-node')
  const now = performance.now()

  if (e.touches.length === 1) {
    const t = e.touches[0]
    const rect = stageRef.value?.getBoundingClientRect()
    const sx = t.clientX - (rect?.left ?? 0)
    const sy = t.clientY - (rect?.top ?? 0)

    singleStartPos = { x: t.clientX, y: t.clientY }
    singleDragLast = { x: t.clientX, y: t.clientY }
    singleDragVel = { vx: 0, vy: 0 }
    twoFingerTapCandidate = false
    pinchState = null

    // Check if this is the 2nd tap of a double-tap (for double-tap zoom OR one-finger zoom)
    const dt = now - lastSingleTap.time
    const distFromLast = Math.hypot(t.clientX - lastSingleTap.x, t.clientY - lastSingleTap.y)
    if (!isOnBlip && dt < 320 && distFromLast < 38) {
      doubleTapArmed = true
      oneFingerZooming = false
      oneFingerStartY = t.clientY
      oneFingerAnchor = { x: sx, y: sy }
      oneFingerInitZoom = amapInstance ? amapInstance.getZoom() : amapZoom.value
      oneFingerInitScale = tacScale.value
      return
    }

    doubleTapArmed = false
    oneFingerZooming = false

    // Arm long-press drop-pin on map background
    if (!isOnBlip) {
      longPressTimer = window.setTimeout(() => {
        singleDragActive = false
        handleDropPinAt(t.clientX, t.clientY)
      }, 520)
    }

    if (props.mapMode === 'tactical' && !isOnBlip) {
      singleDragActive = true
      isInteracting.value = true
    } else if (props.mapMode === 'amap') {
      amapContinuousLock = true
      kickAmapSync(400)
    }
  } else if (e.touches.length === 2) {
    // Transition to 2-finger gesture
    doubleTapArmed = false
    oneFingerZooming = false
    oneFingerZoomHud.value = null
    singleDragActive = false

    const t0 = e.touches[0]
    const t1 = e.touches[1]
    twoFingerTapCandidate = true
    twoFingerStartTime = now
    twoFingerStartPos = { x0: t0.clientX, y0: t0.clientY, x1: t1.clientX, y1: t1.clientY }

    if (props.mapMode === 'tactical') {
      isInteracting.value = true
      const m = getTouchMetrics(t0, t1)
      pinchState = {
        lastMidX: m.midX,
        lastMidY: m.midY,
        lastDist: m.dist,
        lastAngle: m.angle,
        initAngle: m.angle,
        rotationUnlocked: false
      }
    } else if (props.mapMode === 'amap') {
      isInteracting.value = true
      amapContinuousLock = true
      kickAmapSync(500)
    }
  }
}

function onTouchMove(e: TouchEvent) {
  if (e.touches.length === 1) {
    const t = e.touches[0]
    const totalMove = Math.hypot(t.clientX - singleStartPos.x, t.clientY - singleStartPos.y)
    if (totalMove > 10) clearLongPress()

    // One-Finger Double-Tap-and-Drag Zoom (Both AMap & Tactical!)
    if (doubleTapArmed) {
      const dy = t.clientY - oneFingerStartY
      if (!oneFingerZooming && Math.abs(dy) > 8) {
        oneFingerZooming = true
        isInteracting.value = true
        if (props.mapMode === 'amap' && amapInstance) {
          amapInstance.setStatus({ dragEnable: false })
        }
      }
      if (oneFingerZooming) {
        e.preventDefault()
        e.stopPropagation()
        oneFingerZoomHud.value = { x: oneFingerAnchor.x, y: Math.max(48, oneFingerAnchor.y - 44) }
        if (props.mapMode === 'amap' && amapInstance) {
          const nextZ = Math.max(3, Math.min(20, oneFingerInitZoom + dy * 0.016))
          amapInstance.setZoom(nextZ, true)
          syncAmapProjection()
        } else {
          const factor = Math.pow(1.0075, dy)
          const targetScale = clampScale(oneFingerInitScale * factor)
          zoomTacticalAt(oneFingerAnchor.x, oneFingerAnchor.y, targetScale / tacScale.value)
        }
      }
      return
    }

    if (props.mapMode === 'tactical' && singleDragActive) {
      e.preventDefault()
      const dx = t.clientX - singleDragLast.x
      const dy = t.clientY - singleDragLast.y
      tacTx.value += dx
      tacTy.value += dy
      singleDragVel = { vx: dx, vy: dy }
      singleDragLast = { x: t.clientX, y: t.clientY }
    } else if (props.mapMode === 'amap') {
      syncAmapProjection()
    }
  } else if (e.touches.length === 2) {
    const t0 = e.touches[0]
    const t1 = e.touches[1]

    if (twoFingerTapCandidate && twoFingerStartPos) {
      const d0 = Math.hypot(t0.clientX - twoFingerStartPos.x0, t0.clientY - twoFingerStartPos.y0)
      const d1 = Math.hypot(t1.clientX - twoFingerStartPos.x1, t1.clientY - twoFingerStartPos.y1)
      if (d0 > 14 || d1 > 14) {
        twoFingerTapCandidate = false
      }
    }

    if (props.mapMode === 'tactical' && pinchState) {
      e.preventDefault()
      const m = getTouchMetrics(t0, t1)

      // 1. Pan by midpoint delta
      tacTx.value += m.midX - pinchState.lastMidX
      tacTy.value += m.midY - pinchState.lastMidY

      // 2. Pinch zoom anchored at midpoint
      const scaleFactor = m.dist / pinchState.lastDist
      zoomTacticalAt(m.midX, m.midY, scaleFactor)

      // 3. Two-finger rotate (with 8deg deadzone so normal pinch stays level)
      let deltaAngle = m.angle - pinchState.lastAngle
      if (deltaAngle > 180) deltaAngle -= 360
      if (deltaAngle < -180) deltaAngle += 360
      let totalTwist = m.angle - pinchState.initAngle
      if (totalTwist > 180) totalTwist -= 360
      if (totalTwist < -180) totalTwist += 360

      if (!pinchState.rotationUnlocked && Math.abs(totalTwist) > 8) {
        pinchState.rotationUnlocked = true
      }
      if (pinchState.rotationUnlocked) {
        tacRotation.value = Number(((tacRotation.value + deltaAngle) % 360).toFixed(1))
      }

      pinchState.lastMidX = m.midX
      pinchState.lastMidY = m.midY
      pinchState.lastDist = m.dist
      pinchState.lastAngle = m.angle
    } else if (props.mapMode === 'amap') {
      syncAmapProjection()
    }
  }
}

function onTouchEnd(e: TouchEvent) {
  clearLongPress()
  const now = performance.now()

  // Complete One-Finger Zoom OR Double-Tap Zoom In
  if (doubleTapArmed && e.touches.length === 0) {
    if (oneFingerZooming) {
      oneFingerZooming = false
      oneFingerZoomHud.value = null
      isInteracting.value = false
      if (props.mapMode === 'amap' && amapInstance) {
        amapInstance.setStatus({ dragEnable: true })
        kickAmapSync(240)
      }
    } else {
      // Quick double-tap -> Zoom In around tap point
      triggerHaptic(10)
      if (props.mapMode === 'amap' && amapInstance && window.AMap) {
        const lnglat = amapInstance.containerToLngLat(new window.AMap.Pixel(oneFingerAnchor.x, oneFingerAnchor.y))
        isInteracting.value = true
        amapInstance.setZoomAndCenter(Math.min(20, amapInstance.getZoom() + 1.2), lnglat, false)
        kickAmapSync(520)
      } else {
        zoomTacticalAt(oneFingerAnchor.x, oneFingerAnchor.y, 1.45)
      }
    }
    doubleTapArmed = false
    lastSingleTap = { time: 0, x: 0, y: 0 }
    return
  }

  // Two-Finger Tap -> Zoom Out
  if (twoFingerTapCandidate && e.touches.length === 0) {
    twoFingerTapCandidate = false
    if (now - twoFingerStartTime < 260) {
      triggerHaptic(10)
      zoomOut()
    }
  }

  if (e.touches.length === 0) {
    // Record potential first tap for double-tap detection
    if (e.changedTouches.length === 1) {
      const ct = e.changedTouches[0]
      const moveDist = Math.hypot(ct.clientX - singleStartPos.x, ct.clientY - singleStartPos.y)
      if (moveDist < 12) {
        lastSingleTap = { time: now, x: ct.clientX, y: ct.clientY }
      }
    }

    pinchState = null
    amapContinuousLock = false

    if (props.mapMode === 'tactical' && singleDragActive) {
      singleDragActive = false
      if (Math.hypot(singleDragVel.vx, singleDragVel.vy) > 2.2) {
        startInertia(singleDragVel.vx, singleDragVel.vy)
      } else {
        isInteracting.value = false
      }
    } else if (props.mapMode === 'amap') {
      kickAmapSync(260)
    } else {
      isInteracting.value = false
    }
  }
}

// ==================== LIFECYCLE ====================

onMounted(() => {
  if (stageRef.value) {
    const rect = stageRef.value.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      stageW.value = Math.round(rect.width)
      stageH.value = Math.round(rect.height)
    }
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const w = Math.round(entry.contentRect.width)
      const h = Math.round(entry.contentRect.height)
      if (w > 0 && h > 0) {
        stageW.value = w
        stageH.value = h
        if (props.mapMode === 'amap' && amapInstance) {
          amapInstance.resize?.()
          syncAmapProjection()
        }
      }
    })
    resizeObserver.observe(stageRef.value)
  }

  runLightUpAnimation()
  if (props.mapMode === 'amap') {
    initOrUpdateAmap()
  }
})

onBeforeUnmount(() => {
  clearLongPress()
  clearBlipLongPress()
  stopInertia()
  replayTimers.forEach((t) => window.clearTimeout(t))
  if (amapRafId) {
    window.cancelAnimationFrame(amapRafId)
    amapRafId = null
  }
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (amapInstance) {
    amapInstance.destroy()
    amapInstance = null
  }
})
</script>

<style scoped>
.map-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  user-select: none;
  touch-action: none;
  -webkit-user-select: none;
}

.amap-layer,
.tactical-bg-svg,
.route-overlay-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.amap-layer {
  z-index: 1;
}

.tactical-bg-svg {
  z-index: 1;
  will-change: transform;
}

.route-overlay-svg {
  z-index: 2;
  pointer-events: none;
}

.blip-node {
  pointer-events: auto;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.36s ease;
}

.blip-node.visible {
  opacity: 1;
}

.pulse-circle {
  transform-box: fill-box;
  transform-origin: center;
  animation: pulse-ring 1.9s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.gta-player-arrow {
  transition: transform 0.75s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.gta-player-arrow.no-transition {
  transition: none !important;
}

/* Long-press ripple */
.drop-pin-ripple {
  position: absolute;
  z-index: 12;
  width: 64px;
  height: 64px;
  margin-left: -32px;
  margin-top: -32px;
  border-radius: 50%;
  border: 2.5px solid #A855F7;
  background: radial-gradient(circle, rgba(168, 85, 247, 0.34), rgba(168, 85, 247, 0));
  pointer-events: none;
  animation: drop-ripple 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes drop-ripple {
  0% {
    transform: scale(0.35);
    opacity: 1;
  }
  100% {
    transform: scale(1.65);
    opacity: 0;
  }
}

.one-finger-zoom-hud {
  position: absolute;
  z-index: 15;
  transform: translate(-50%, -50%);
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  color: #E9D5FF;
  pointer-events: none;
}

/* Floating Liquid Glass Map Controls */
.map-controls {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  transition: bottom 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.ctrl-group {
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  overflow: hidden;
  width: 38px;
}

.ctrl-item {
  width: 38px;
  height: 36px;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s ease;
}

.ctrl-item:hover {
  background: var(--glass-bg-hover);
}

.ctrl-item:active {
  transform: scale(0.92);
}

.ctrl-divider {
  height: 1px;
  background: var(--divider);
  margin: 0 6px;
}

.map-ctrl-btn {
  width: 38px;
  height: 38px;
  border-radius: 14px;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.16s ease, background 0.15s ease;
}

.map-ctrl-btn:hover {
  background: var(--glass-bg-hover);
}

.map-ctrl-btn:active {
  transform: scale(0.92);
}

.compass-arrow {
  display: inline-block;
  font-size: 12px;
  color: #FB7185;
  transition: transform 0.1s linear;
}

.map-hud-badge {
  position: absolute;
  z-index: 8;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-secondary);
  transition: bottom 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #A855F7;
  box-shadow: 0 0 8px #A855F7;
}

.status-dot.online {
  background: #34D399;
  box-shadow: 0 0 8px #34D399;
}

.err-hint {
  color: #FB7185;
}

.selected-popover {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  z-index: 18;
  width: min(380px, calc(100% - 32px));
  border-radius: 22px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: bottom 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.pop-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.pop-info {
  flex: 1;
  min-width: 0;
}

.pop-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pop-sub {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-pill {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(168, 85, 247, 0.22);
  color: #D8B4FE;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
}

.close-x {
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 14px;
  padding: 4px;
}

.pop-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pop-actions .liquid-pill {
  flex: 1;
}

.pop-enter-active,
.pop-leave-active {
  transition: all 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translate(-50%, 16px) scale(0.96);
}

.pop-mini-enter-active,
.pop-mini-leave-active,
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.pop-mini-enter-from,
.pop-mini-leave-to,
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: scale(0.85);
}
</style>
