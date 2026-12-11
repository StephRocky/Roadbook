<template>
  <div
    ref="stageRef"
    class="map-stage"
    :class="[theme, { interacting: isInteracting, coastal: effectiveMapMode === 'tactical' && cityMap.isCoastal, picking: !!pickingLabel }]"
    @wheel.prevent="onWheel"
    @mousedown="onMouseDown"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
  >
    <div v-show="effectiveMapMode === 'amap'" ref="amapContainer" class="amap-layer" />
    <div v-show="effectiveMapMode === 'amap'" class="amap-tactical-veil" />
    <canvas v-show="effectiveMapMode === 'tactical'" ref="tacCanvas" class="tactical-canvas" />

    <svg class="route-overlay-svg" :viewBox="`0 0 ${stageW} ${stageH}`">
      <defs>
        <filter id="gpsGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4.5" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <linearGradient id="doneGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#34D399" /><stop offset="100%" stop-color="#38BDF8" />
        </linearGradient>
      </defs>

      <g v-if="projectedPoints.length > 1" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path :d="fullPathD" stroke="#0A0C0F" stroke-width="10" opacity="0.88" />
        <path :d="fullPathD" stroke="#A855F7" stroke-width="5.2" filter="url(#gpsGlow)" :stroke-dasharray="isReplaying ? '12 8' : 'none'" />
        <path v-if="completedPathD" :d="completedPathD" stroke="url(#doneGrad)" stroke-width="5.6" filter="url(#gpsGlow)" />
      </g>

      <g v-for="(seg, idx) in segmentMidpoints" :key="`s${idx}`">
        <rect :x="seg.x - 26" :y="seg.y - 11" width="52" height="20" rx="10" :fill="theme === 'dark' ? 'rgba(13,17,23,.82)' : 'rgba(255,255,255,.88)'" stroke="rgba(168,85,247,.45)" stroke-width="1" />
        <text :x="seg.x" :y="seg.y + 3" text-anchor="middle" font-size="10" font-weight="700" font-family="SF Mono,Menlo,monospace" :fill="theme === 'dark' ? '#E9D5FF' : '#6B21A8'">{{ seg.km }}km</text>
      </g>

      <g
        v-for="(pt, idx) in projectedPoints"
        :key="`${pt.wp.id}_${replayTick}`"
        class="blip-node"
        :class="{ checked: pt.wp.checkedIn, selected: selectedWaypointId === pt.wp.id, visible: idx < visibleCount }"
        :transform="`translate(${pt.x}, ${pt.y})`"
        @click.stop="onBlipClick(pt.wp.id)"
        @dblclick.stop="$emit('toggle-checkin', pt.wp.id)"
        @touchstart="onBlipTouchStart($event, pt.wp.id)"
        @touchmove="onBlipTouchMove"
        @touchend="clearBlipLP"
        @touchcancel="clearBlipLP"
      >
        <circle v-if="idx === nextTargetIndex" r="24" fill="none" stroke="#A855F7" stroke-width="2.5" class="pulse-circle" />
        <circle r="20" stroke-width="2.5" :fill="pt.wp.checkedIn ? 'rgba(16,185,129,.22)' : theme === 'dark' ? 'rgba(13,17,23,.78)' : 'rgba(255,255,255,.88)'" :stroke="pt.wp.checkedIn ? '#34D399' : selectedWaypointId === pt.wp.id ? '#A855F7' : '#0A0C0F'" />
        <g transform="translate(-16,-16) scale(.73)" :style="{ color: pt.wp.checkedIn ? getIconSpec(pt.wp.iconKey).accentColor : getIconSpec(pt.wp.iconKey).mutedColor }" v-html="getIconSpec(pt.wp.iconKey).svgBody" />
        <g transform="translate(-17,-17)">
          <circle r="8.5" fill="#0A0C0F" stroke="rgba(255,255,255,.3)" stroke-width="1" />
          <text y="3.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#FFF" font-family="SF Mono,Menlo,monospace">{{ idx + 1 }}</text>
        </g>
        <g v-if="pt.wp.checkedIn" transform="translate(16,-16)">
          <circle r="8" fill="#10B981" stroke="#0A0C0F" stroke-width="2" />
          <text y="3.5" text-anchor="middle" font-size="9" font-weight="900" fill="#052E16">✓</text>
        </g>
        <g v-else-if="pt.wp.isStart || pt.wp.isEnd" transform="translate(18,-16)">
          <rect x="-13" y="-8" width="26" height="15" rx="6" :fill="pt.wp.isStart ? '#10B981' : '#F43F5E'" stroke="#0A0C0F" stroke-width="1.5" />
          <text y="3" text-anchor="middle" font-size="8.5" font-weight="800" fill="#FFF">{{ pt.wp.isStart ? '起' : '终' }}</text>
        </g>
        <g transform="translate(0,32)">
          <rect :x="-labelWidth(pt.wp.name)/2" y="-10" :width="labelWidth(pt.wp.name)" height="20" rx="10" :fill="theme === 'dark' ? 'rgba(13,17,23,.84)' : 'rgba(255,255,255,.92)'" :stroke="pt.wp.checkedIn ? 'rgba(52,211,153,.5)' : 'rgba(255,255,255,.16)'" stroke-width="1" />
          <text y="3.5" text-anchor="middle" font-size="11" font-weight="700" :fill="theme === 'dark' ? '#F8FAFC' : '#0F172A'">{{ pt.wp.name }}</text>
        </g>
      </g>

      <g v-if="playerState" class="gta-player-arrow" :class="{ 'no-transition': isInteracting }" :style="{ transform: `translate(${playerState.x}px,${playerState.y}px) rotate(${playerState.angle}deg)` }">
        <path d="M 0 0 L -24 -48 A 54 54 0 0 1 24 -48 Z" fill="rgba(56,189,248,.24)" />
        <path d="M 0 -17 L 13 13 L 0 6 L -13 13 Z" fill="#FFF" stroke="#0A0C0F" stroke-width="3.6" stroke-linejoin="round" />
      </g>
    </svg>

    <transition name="ripple">
      <div v-if="dropPinRipple" class="drop-pin-ripple" :style="{ left: `${dropPinRipple.x}px`, top: `${dropPinRipple.y}px` }" />
    </transition>
    <transition name="fade">
      <div v-if="oneFingerZoomHud" class="one-finger-zoom-hud liquid-glass-elevated mono" :style="{ left: `${oneFingerZoomHud.x}px`, top: `${oneFingerZoomHud.y}px` }">{{ zoomDisplayText }}</div>
    </transition>

    <div class="map-controls" :style="mapControlsStyle" @mousedown.stop @touchstart.stop @dblclick.stop>
      <transition name="pop-mini">
        <button v-if="Math.abs(activeRotation) > 1.5" class="map-ctrl-btn liquid-glass" title="重置正北方向" @click="resetRotation">
          <span class="compass-arrow" :style="{ transform: `rotate(${-activeRotation}deg)` }">▲</span>
        </button>
      </transition>
      <div class="ctrl-group liquid-glass">
        <button class="ctrl-item" title="放大" @click="zoomIn">+</button>
        <div class="ctrl-divider" />
        <button class="ctrl-item" title="缩小" @click="zoomOut">−</button>
      </div>
      <button class="map-ctrl-btn liquid-glass" title="全览路线" @click="fitRouteBounds(true)">⌖</button>
    </div>

    <div class="map-hud-badge liquid-glass" :style="hudBadgeStyle" @mousedown.stop @touchstart.stop>
      <span class="status-dot" :class="{ online: effectiveMapMode === 'amap' && amapReady }" />
      <span class="mono">{{ cityMap.cityName }} · {{ effectiveMapMode === 'amap' ? (theme === 'dark' ? 'AMAP 暗黑战术图' : 'AMAP 浅色战术图') : '离线战术矢量图' }} · {{ zoomDisplayText }}</span>
      <span v-if="effectiveMapMode === 'amap' && amapError" class="err-hint">· {{ amapError }}</span>
    </div>

    <div v-if="!waypoints.length && !pickingLabel" class="empty-map-hint liquid-glass" :style="popoverStyle">
      <span>🗺 {{ cityMap.cityName }}空白画布 · 输入地点名回车快加，或长按地图任意处点亮第一个坐标</span>
    </div>

    <transition name="pop-mini">
      <div v-if="pickingLabel" class="picking-banner liquid-glass-elevated" @mousedown.stop @touchstart.stop @click.stop>
        <span>🎯 正在为「{{ pickingLabel }}」重选坐标 · 点击地图任意位置确认</span>
        <button type="button" class="liquid-btn sm-pick-cancel" @click="$emit('cancel-pick')">取消</button>
      </div>
    </transition>

    <transition name="pop">
      <div v-if="selectedWaypoint" class="selected-popover liquid-glass-elevated" :style="popoverStyle" @mousedown.stop @touchstart.stop @dblclick.stop>
        <div class="pop-head">
          <GtaIcon :icon-key="selectedWaypoint.iconKey" :checked="selectedWaypoint.checkedIn" :size="36" />
          <div class="pop-info">
            <div class="pop-title">{{ selectedWaypoint.name }}</div>
            <div class="pop-sub">
              <span v-if="selectedWaypoint.timeConstraint.label" class="tag-pill">@{{ selectedWaypoint.timeConstraint.label }}</span>
              <span>{{ selectedWaypoint.note || selectedWaypoint.address || '点击下方完成打卡' }}</span>
            </div>
          </div>
          <button class="close-x" @click="$emit('select-waypoint', null)">✕</button>
        </div>
        <div class="pop-actions">
          <button class="liquid-pill" :class="selectedWaypoint.checkedIn ? 'success' : 'primary'" @click="$emit('toggle-checkin', selectedWaypoint.id)">
            {{ selectedWaypoint.checkedIn ? `✓ 已打卡 (${selectedWaypoint.checkedInAt || '刚刚'})` : '📍 抵达打卡' }}
          </button>
          <button class="liquid-btn" @click="$emit('edit-waypoint', selectedWaypoint.id)">编辑</button>
          <button class="liquid-btn" @click="$emit('open-icon-picker', selectedWaypoint.id)">换标</button>
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { GTA_ICONS } from '@/assets/gta-icons/icons'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { buildCityVectorMap, isLosSantosCity } from '@/core/cityMapData'
import { haversineKm } from '@/core/routeOptimizer'
import { loadAmapSdk, reverseGeocodeAmap } from '@/core/services/amap'
import type { GtaIconKey, Waypoint } from '@/core/types'

export interface SafeInsets { top?: number; right?: number; bottom?: number; left?: number }
interface ProjectedPoint { wp: Waypoint; idx: number; x: number; y: number }

const props = withDefaults(
  defineProps<{
    waypoints: Waypoint[]
    selectedWaypointId: string | null
    theme: 'dark' | 'light'
    mapMode: 'tactical' | 'amap'
    amapKey: string
    amapSecurityCode: string
    replayTick: number
    cityName?: string
    cityCenter?: { lng: number; lat: number }
    safeInsets?: SafeInsets
    pickingLabel?: string | null
  }>(),
  { cityName: '洛圣都', pickingLabel: null, safeInsets: () => ({ top: 80, right: 24, bottom: 24, left: 24 }) }
)

const emit = defineEmits<{
  (e: 'select-waypoint', id: string | null): void
  (e: 'toggle-checkin', id: string): void
  (e: 'open-icon-picker', id: string): void
  (e: 'edit-waypoint', id: string): void
  (e: 'drop-pin', payload: { lng: number; lat: number; name?: string; address?: string }): void
  (e: 'pick-coord', payload: { lng: number; lat: number; address?: string }): void
  (e: 'cancel-pick'): void
}>()

const stageRef = ref<HTMLElement | null>(null)
const tacCanvas = ref<HTMLCanvasElement | null>(null)
const amapContainer = ref<HTMLElement | null>(null)
const stageW = ref(1000)
const stageH = ref(680)
let resizeObserver: ResizeObserver | null = null

const insets = computed(() => ({
  top: props.safeInsets?.top ?? 80, right: props.safeInsets?.right ?? 24,
  bottom: props.safeInsets?.bottom ?? 24, left: props.safeInsets?.left ?? 24
}))
const isLosSantos = computed(() => isLosSantosCity(props.cityName || '', props.waypoints))
const effectiveMapMode = computed<'tactical' | 'amap'>(() => (props.mapMode === 'amap' && !isLosSantos.value ? 'amap' : 'tactical'))
const cityMap = computed(() => buildCityVectorMap(props.cityName || '洛圣都', props.waypoints, props.cityCenter))

const amapError = ref(''), amapReady = ref(false), amapZoom = ref(12), amapRotation = ref(0)
const amapProjectedPoints = shallowRef<ProjectedPoint[]>([])
let amapInstance: any = null, amapRafId: number | null = null, amapRafUntil = 0, amapLock = false, amapSig = '', amapInitSeq = 0

const tacScale = ref(1), tacTx = ref(0), tacTy = ref(0), tacRotation = ref(0), isInteracting = ref(false)
let inertiaRafId: number | null = null, drawRafId: number | null = null

const dropPinRipple = ref<{ x: number; y: number } | null>(null)
const oneFingerZoomHud = ref<{ x: number; y: number } | null>(null)
const visibleCount = ref(props.waypoints.length), isReplaying = ref(false)
let replayTimers: number[] = []
const haptic = (p: number | number[] = 12) => { try { navigator?.vibrate?.(p) } catch {} }

function runLightUp() {
  replayTimers.forEach(clearTimeout); replayTimers = []
  visibleCount.value = 0; isReplaying.value = true
  props.waypoints.forEach((_, i) => {
    replayTimers.push(window.setTimeout(() => { visibleCount.value = i + 1; if (i === props.waypoints.length - 1) isReplaying.value = false }, 160 * (i + 1)))
  })
}
watch(() => props.replayTick, runLightUp)
watch(() => props.waypoints.length, n => { if (visibleCount.value < n) visibleCount.value = n })

const geoBounds = computed(() => {
  const list = props.waypoints, cb = cityMap.value.bounds
  const xs = list.length ? list.map(w => w.lng) : [cb.centerLng], ys = list.length ? list.map(w => w.lat) : [cb.centerLat]
  const cLng = (Math.min(...xs) + Math.max(...xs)) / 2, cLat = (Math.min(...ys) + Math.max(...ys)) / 2
  const cosLat = Math.cos((cLat * Math.PI) / 180)
  const spX = Math.max((Math.max(...xs) - Math.min(...xs)) * cosLat, 0.028), spY = Math.max(Math.max(...ys) - Math.min(...ys), 0.024)
  const sW = Math.max(220, stageW.value - insets.value.left - insets.value.right - 96)
  const sH = Math.max(180, stageH.value - insets.value.top - insets.value.bottom - 96)
  const spread = 2.35
  return {
    cLng, cLat, cosLat, pxPerDeg: Math.min(sW / spX, sH / spY) * spread, fitScale: +(1 / spread).toFixed(3),
    ox: insets.value.left + (stageW.value - insets.value.left - insets.value.right) / 2,
    oy: insets.value.top + (stageH.value - insets.value.top - insets.value.bottom) / 2
  }
})

const projBase = (lng: number, lat: number) => {
  const b = geoBounds.value
  return { x: b.ox + (lng - b.cLng) * b.cosLat * b.pxPerDeg, y: b.oy - (lat - b.cLat) * b.pxPerDeg }
}

const compiledMap = computed(() => {
  const cm = cityMap.value, polyPaths = new Map<string, Path2D>(), roadPaths = new Map<string, Path2D>()
  const getP = (m: Map<string, Path2D>, k: string) => { let p = m.get(k); if (!p) { p = new Path2D(); m.set(k, p) } return p }

  for (const poly of cm.polygons) {
    const pts = poly.points; if (pts.length < 3) continue
    const lod = poly.lod ?? 0
    const key = poly.kind === 'park' || poly.kind === 'water' || poly.kind === 'pier' ? `${poly.kind}_${lod >= 1 ? 1 : 0}`
      : poly.kind === 'block' || poly.kind === 'block-tall' ? `${poly.kind}_${lod}` : poly.kind
    const p2d = getP(polyPaths, key), p0 = projBase(pts[0][0], pts[0][1])
    p2d.moveTo(p0.x, p0.y)
    for (let i = 1; i < pts.length; i++) { const p = projBase(pts[i][0], pts[i][1]); p2d.lineTo(p.x, p.y) }
    p2d.closePath()
  }

  for (const road of cm.roads) {
    const pts = road.points; if (pts.length < 2) continue
    const p2d = getP(roadPaths, road.tier), mp = pts.map(([x, y]) => projBase(x, y))
    if (road.closed && mp.length >= 3) {
      const last = mp[mp.length - 1]
      p2d.moveTo((last.x + mp[0].x) / 2, (last.y + mp[0].y) / 2)
      for (let i = 0; i < mp.length; i++) { const a = mp[i], b = mp[(i + 1) % mp.length]; p2d.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2) }
      p2d.closePath()
    } else {
      p2d.moveTo(mp[0].x, mp[0].y)
      for (let i = 1; i < mp.length; i++) p2d.lineTo(mp[i].x, mp[i].y)
    }
  }

  const labels = cm.labels.map(l => ({ ...projBase(l.lng, l.lat), text: l.text, kind: l.kind, lod: l.lod }))
  const nw = projBase(cm.bounds.minLng, cm.bounds.maxLat), se = projBase(cm.bounds.maxLng, cm.bounds.minLat)
  return { polyPaths, roadPaths, labels, frame: { x: Math.min(nw.x, se.x), y: Math.min(nw.y, se.y), w: Math.max(100, Math.abs(se.x - nw.x)), h: Math.max(100, Math.abs(se.y - nw.y)) } }
})

type PaintSpec = [string | null, string | null, number?, number[]?]
const PAL: Record<'dark' | 'light', {
  ocean: string; bg: string; grid: string; vig: string; frame: string
  poly: Record<string, PaintSpec>; road: Record<string, [string, number, number[]?]>; lbl: Record<string, [string, string, string, number]>
}> = {
  dark: {
    ocean: '#071320', bg: '#0C1118', grid: 'rgba(255,255,255,.032)', vig: 'rgba(168,85,247,.08)', frame: 'rgba(168,85,247,.2)',
    poly: {
      land: ['#0E151F', 'rgba(56,189,248,.28)', 2], desert: ['rgba(120,96,66,.22)', 'rgba(180,148,104,.18)', 1],
      beach: ['rgba(217,179,124,.26)', 'rgba(245,208,148,.28)', 1], 'terrain-low': ['rgba(30,41,59,.42)', 'rgba(148,163,184,.14)', 1, [4, 5]],
      'terrain-mid': ['rgba(51,65,85,.4)', 'rgba(148,163,184,.2)', 1], 'terrain-high': ['rgba(71,85,105,.44)', 'rgba(203,213,225,.24)', 1],
      'terrain-peak': ['rgba(100,116,139,.46)', 'rgba(226,232,240,.3)', 1.1], farm: ['rgba(101,163,13,.15)', 'rgba(163,230,53,.22)', 0.9],
      park: ['rgba(16,185,129,.14)', 'rgba(52,211,153,.26)', 1.1], water: ['rgba(14,116,144,.42)', 'rgba(56,189,248,.34)', 1.2],
      airport: ['rgba(51,65,85,.54)', 'rgba(148,163,184,.34)', 1.2, [5, 3]], pier: ['rgba(120,94,70,.75)', 'rgba(217,179,124,.45)', 1],
      block: ['rgba(30,41,59,.74)', 'rgba(148,163,184,.18)', 0.7], 'block-tall': ['rgba(51,65,85,.86)', 'rgba(203,213,225,.3)', 0.9],
      helipad: ['rgba(251,191,36,.22)', 'rgba(251,191,36,.72)', 1.1, [3, 2]]
    },
    road: {
      alley: ['rgba(148,163,184,.16)', 1], trail: ['rgba(217,179,124,.36)', 1.4, [4, 4]], street: ['rgba(148,163,184,.26)', 1.8],
      rail: ['rgba(251,191,36,.28)', 1.8, [6, 6]], runwayA: ['rgba(15,23,42,.85)', 6], runwayB: ['rgba(248,250,252,.65)', 1.2, [5, 5]],
      artA: ['rgba(7,10,14,.85)', 6.5], artB: ['rgba(148,163,184,.38)', 3.4], ringA: ['rgba(7,10,14,.92)', 9], ringB: ['rgba(203,213,225,.36)', 4.8]
    },
    lbl: {
      district: ['800 13px system-ui,sans-serif', 'rgba(226,232,240,.36)', 'rgba(12,17,24,.75)', 3],
      road: ['700 9.5px system-ui,sans-serif', 'rgba(203,213,225,.64)', 'rgba(12,17,24,.86)', 2.4],
      water: ['italic 700 10px system-ui,sans-serif', 'rgba(125,211,252,.74)', 'rgba(12,17,24,.78)', 2.2],
      park: ['700 9px system-ui,sans-serif', 'rgba(110,231,183,.78)', 'rgba(12,17,24,.78)', 2],
      poi: ['700 9px system-ui,sans-serif', 'rgba(233,213,255,.82)', 'rgba(12,17,24,.82)', 2.2]
    }
  },
  light: {
    ocean: '#B8DCF2', bg: '#E8EDF3', grid: 'rgba(15,23,42,.042)', vig: 'rgba(168,85,247,.05)', frame: 'rgba(124,58,237,.22)',
    poly: {
      land: ['#EAEFF4', 'rgba(14,165,233,.38)', 2], desert: ['rgba(228,208,174,.56)', 'rgba(196,168,124,.42)', 1],
      beach: ['rgba(245,219,172,.72)', 'rgba(217,179,124,.55)', 1], 'terrain-low': ['rgba(203,213,225,.42)', 'rgba(100,116,139,.22)', 1, [4, 5]],
      'terrain-mid': ['rgba(186,198,214,.46)', 'rgba(100,116,139,.28)', 1], 'terrain-high': ['rgba(164,179,198,.48)', 'rgba(71,85,105,.34)', 1],
      'terrain-peak': ['rgba(148,163,184,.5)', 'rgba(71,85,105,.38)', 1.1], farm: ['rgba(163,230,53,.26)', 'rgba(101,163,13,.38)', 0.9],
      park: ['rgba(16,185,129,.18)', 'rgba(16,185,129,.38)', 1.1], water: ['rgba(56,189,248,.32)', 'rgba(14,165,233,.48)', 1.2],
      airport: ['rgba(148,163,184,.34)', 'rgba(71,85,105,.44)', 1.2, [5, 3]], pier: ['rgba(180,146,112,.78)', 'rgba(120,94,70,.55)', 1],
      block: ['rgba(203,213,225,.78)', 'rgba(100,116,139,.26)', 0.7], 'block-tall': ['rgba(180,194,210,.88)', 'rgba(71,85,105,.36)', 0.9],
      helipad: ['rgba(245,158,11,.24)', 'rgba(180,83,9,.72)', 1.1, [3, 2]]
    },
    road: {
      alley: ['rgba(100,116,139,.22)', 1], trail: ['rgba(146,108,62,.44)', 1.4, [4, 4]], street: ['rgba(100,116,139,.34)', 1.8],
      rail: ['rgba(180,83,9,.36)', 1.8, [6, 6]], runwayA: ['rgba(15,23,42,.85)', 6], runwayB: ['rgba(248,250,252,.65)', 1.2, [5, 5]],
      artA: ['rgba(100,116,139,.4)', 6.2], artB: ['rgba(255,255,255,.92)', 3.6], ringA: ['rgba(71,85,105,.42)', 8.6], ringB: ['rgba(255,255,255,.96)', 5]
    },
    lbl: {
      district: ['800 13px system-ui,sans-serif', 'rgba(30,41,59,.4)', 'rgba(232,237,243,.82)', 3],
      road: ['700 9.5px system-ui,sans-serif', 'rgba(51,65,85,.78)', 'rgba(255,255,255,.9)', 2.4],
      water: ['italic 700 10px system-ui,sans-serif', 'rgba(2,132,199,.86)', 'rgba(255,255,255,.86)', 2.2],
      park: ['700 9px system-ui,sans-serif', 'rgba(5,150,105,.86)', 'rgba(255,255,255,.86)', 2],
      poi: ['700 9px system-ui,sans-serif', 'rgba(107,33,168,.86)', 'rgba(255,255,255,.88)', 2.2]
    }
  }
}

function renderTacticalCanvas() {
  drawRafId = null
  const cv = tacCanvas.value
  if (!cv || effectiveMapMode.value !== 'tactical') return
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = stageW.value, h = stageH.value
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph }
  const ctx = cv.getContext('2d')
  if (!ctx) return

  const pal = PAL[props.theme], cm = compiledMap.value
  const s = tacScale.value, tx = tacTx.value, ty = tacTy.value, rad = (tacRotation.value * Math.PI) / 180
  const cx = w / 2, cy = h / 2, lod = s >= 1.12 ? 2 : s >= 0.58 ? 1 : 0

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = cityMap.value.isCoastal ? pal.ocean : pal.bg
  ctx.fillRect(0, 0, w, h)

  ctx.save()
  ctx.translate(cx + tx, cy + ty)
  if (rad) ctx.rotate(rad)
  ctx.scale(s, s)
  ctx.translate(-cx, -cy)

  const paintPoly = (k: string, sk: string) => {
    const p = cm.polyPaths.get(k); if (!p) return
    const [fill, stroke, lw, dash] = pal.poly[sk]
    if (fill) { ctx.fillStyle = fill; ctx.fill(p) }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.setLineDash(dash || []); ctx.stroke(p) }
  }
  const paintRoad = (t: string, sk: string) => {
    const p = cm.roadPaths.get(t); if (!p) return
    const [stroke, lw, dash] = pal.road[sk]
    ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.setLineDash(dash || []); ctx.stroke(p)
  }

  paintPoly('land', 'land'); paintPoly('desert', 'desert'); paintPoly('beach', 'beach')

  const invS = 1 / s, vr = Math.hypot(w, h) * 0.65 * invS
  const wx0 = Math.floor((cx - tx * invS - vr) / 64) * 64, wx1 = Math.ceil((cx - tx * invS + vr) / 64) * 64
  const wy0 = Math.floor((cy - ty * invS - vr) / 64) * 64, wy1 = Math.ceil((cy - ty * invS + vr) / 64) * 64
  ctx.beginPath()
  for (let x = wx0; x <= wx1; x += 64) { ctx.moveTo(x, wy0); ctx.lineTo(x, wy1) }
  for (let y = wy0; y <= wy1; y += 64) { ctx.moveTo(wx0, y); ctx.lineTo(wx1, y) }
  ctx.strokeStyle = pal.grid; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.stroke()

  ;['terrain-low', 'terrain-mid', 'terrain-high', 'terrain-peak', 'farm'].forEach(k => paintPoly(k, k))
  paintPoly('park_0', 'park'); if (lod >= 1) paintPoly('park_1', 'park')
  paintPoly('water_0', 'water'); if (lod >= 1) paintPoly('water_1', 'water')
  paintPoly('airport', 'airport'); paintPoly('pier_0', 'pier'); if (lod >= 1) paintPoly('pier_1', 'pier')
  paintPoly('block_0', 'block'); if (lod >= 1) paintPoly('block_1', 'block'); if (lod >= 2) paintPoly('block_2', 'block')
  paintPoly('block-tall_0', 'block-tall'); if (lod >= 1) paintPoly('block-tall_1', 'block-tall')
  if (lod >= 2) { paintPoly('block-tall_2', 'block-tall'); paintPoly('helipad', 'helipad') }

  ctx.lineCap = ctx.lineJoin = 'round'
  if (lod >= 2) paintRoad('alley', 'alley')
  if (lod >= 1) { paintRoad('trail', 'trail'); paintRoad('street', 'street') }
  paintRoad('runway', 'runwayA'); paintRoad('runway', 'runwayB')
  if (lod >= 1) paintRoad('rail', 'rail')
  paintRoad('arterial', 'artA'); paintRoad('arterial', 'artB')
  paintRoad('ring', 'ringA'); paintRoad('ring', 'ringB')

  const f = cm.frame
  ctx.strokeStyle = pal.frame; ctx.lineWidth = 1.5; ctx.setLineDash([8, 8]); ctx.strokeRect(f.x, f.y, f.w, f.h); ctx.setLineDash([])
  ctx.restore()

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.6)
  grad.addColorStop(0, pal.vig); grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h)

  const cosR = Math.cos(rad), sinR = Math.sin(rad)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  for (const l of cm.labels) {
    if (l.lod > lod) continue
    const dx = (l.x - cx) * s, dy = (l.y - cy) * s
    const sx = cx + tx + dx * cosR - dy * sinR, sy = cy + ty + dx * sinR + dy * cosR
    if (sx < -90 || sx > w + 90 || sy < -30 || sy > h + 30) continue
    const [font, fill, stroke, sw] = pal.lbl[l.kind]
    ctx.font = font; ctx.strokeStyle = stroke; ctx.lineWidth = sw; ctx.strokeText(l.text, sx, sy)
    ctx.fillStyle = fill; ctx.fillText(l.text, sx, sy)
  }
}

const scheduleDraw = () => { if (effectiveMapMode.value === 'tactical' && drawRafId === null) drawRafId = requestAnimationFrame(renderTacticalCanvas) }
watch([compiledMap, () => props.theme, effectiveMapMode, tacScale, tacTx, tacTy, tacRotation, stageW, stageH], scheduleDraw, { flush: 'post' })

function clampPan() {
  const f = compiledMap.value.frame, b = geoBounds.value, cx = stageW.value / 2, cy = stageH.value / 2, s = tacScale.value
  const safeW = Math.max(220, stageW.value - insets.value.left - insets.value.right)
  const safeH = Math.max(180, stageH.value - insets.value.top - insets.value.bottom)
  const fcx = (f.x + f.w / 2 - cx) * s, fcy = (f.y + f.h / 2 - cy) * s, hw = (f.w * s) / 2, hh = (f.h * s) / 2
  const baseTx = b.ox - cx - fcx, baseTy = b.oy - cy - fcy
  const sx = hw <= safeW / 2 ? Math.max(80, (safeW / 2 - hw) * 0.5 + 60) : hw - safeW / 2 + 120
  const sy = hh <= safeH / 2 ? Math.max(80, (safeH / 2 - hh) * 0.5 + 60) : hh - safeH / 2 + 120
  tacTx.value = Math.max(baseTx - sx, Math.min(baseTx + sx, tacTx.value))
  tacTy.value = Math.max(baseTy - sy, Math.min(baseTy + sy, tacTy.value))
}

function centerTacticalAt(scale: number) {
  stopInertia()
  tacScale.value = scale
  tacRotation.value = 0
  const b = geoBounds.value, cx = stageW.value / 2, cy = stageH.value / 2
  tacTx.value = (b.ox - cx) * (1 - scale)
  tacTy.value = (b.oy - cy) * (1 - scale)
  clampPan()
}

function projTac(lng: number, lat: number) {
  const b = projBase(lng, lat), cx = stageW.value / 2, cy = stageH.value / 2
  const dx = (b.x - cx) * tacScale.value, dy = (b.y - cy) * tacScale.value
  const r = (tacRotation.value * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
  return { x: +(cx + tacTx.value + dx * c - dy * s).toFixed(1), y: +(cy + tacTy.value + dx * s + dy * c).toFixed(1) }
}

function unprojTac(sx: number, sy: number) {
  const b = geoBounds.value, cx = stageW.value / 2, cy = stageH.value / 2
  const rx = sx - cx - tacTx.value, ry = sy - cy - tacTy.value
  const r = (-tacRotation.value * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r)
  const bx = cx + (rx * c - ry * s) / tacScale.value, by = cy + (rx * s + ry * c) / tacScale.value
  return { lng: +(b.cLng + (bx - b.ox) / (b.cosLat * b.pxPerDeg)).toFixed(5), lat: +(b.cLat - (by - b.oy) / b.pxPerDeg).toFixed(5) }
}

const projectedPoints = computed<ProjectedPoint[]>(() => {
  if (effectiveMapMode.value === 'amap') {
    return amapReady.value && amapProjectedPoints.value.length === props.waypoints.length ? amapProjectedPoints.value : []
  }
  return props.waypoints.map((wp, idx) => ({ wp, idx, ...projTac(wp.lng, wp.lat) }))
})
const activeRotation = computed(() => (effectiveMapMode.value === 'amap' && amapReady.value ? amapRotation.value : tacRotation.value))
const zoomDisplayText = computed(() => (effectiveMapMode.value === 'amap' && amapReady.value ? `Z${amapZoom.value.toFixed(1)}` : `${tacScale.value.toFixed(1)}×`))

function smoothCurve(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; d += ` Q ${a.x} ${a.y},${(a.x + b.x) / 2} ${(a.y + b.y) / 2}` }
  const l = pts[pts.length - 1]
  return `${d} T ${l.x} ${l.y}`
}

const fullPathD = computed(() => smoothCurve(projectedPoints.value))
const lastCheckedIdx = computed(() => { let k = -1; props.waypoints.forEach((w, i) => { if (w.checkedIn) k = i }); return k })
const nextTargetIndex = computed(() => props.waypoints.findIndex(w => !w.checkedIn))
const completedPathD = computed(() => (lastCheckedIdx.value > 0 ? smoothCurve(projectedPoints.value.slice(0, lastCheckedIdx.value + 1)) : ''))

const segmentMidpoints = computed(() => {
  const pts = projectedPoints.value, res: { x: number; y: number; km: string }[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    if (Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y) < 68) continue
    res.push({ x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2, km: haversineKm(pts[i].wp, pts[i + 1].wp).toFixed(1) })
  }
  return res
})

const playerState = computed(() => {
  const pts = projectedPoints.value; if (!pts.length) return null
  const idx = Math.max(0, lastCheckedIdx.value), cur = pts[idx], nxt = pts[Math.min(idx + 1, pts.length - 1)], prv = pts[Math.max(idx - 1, 0)]
  let dx = nxt.x - cur.x, dy = nxt.y - cur.y
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) { dx = cur.x - prv.x; dy = cur.y - prv.y }
  return { x: cur.x, y: cur.y, angle: (Math.atan2(dy, dx) * 180) / Math.PI + 90 }
})

const selectedWaypoint = computed(() => props.waypoints.find(w => w.id === props.selectedWaypointId) || null)
const getIconSpec = (k: GtaIconKey) => GTA_ICONS[k] || GTA_ICONS.custom
const labelWidth = (t: string) => Math.min(180, Math.max(66, t.length * 12 + 22))
const mapControlsStyle = computed(() => ({ right: `${Math.max(14, insets.value.right - 10)}px`, bottom: `${Math.max(54, insets.value.bottom + 42)}px` }))
const hudBadgeStyle = computed(() => ({ right: `${Math.max(14, insets.value.right - 10)}px`, bottom: `${Math.max(14, insets.value.bottom + 8)}px` }))
const popoverStyle = computed(() => ({ bottom: `${Math.max(24, insets.value.bottom + 14)}px` }))

function syncAmap() {
  if (!amapInstance || !window.AMap || effectiveMapMode.value !== 'amap') return
  try {
    const z = amapInstance.getZoom?.(), r = amapInstance.getRotation?.()
    if (typeof z === 'number' && !Number.isNaN(z)) amapZoom.value = +z.toFixed(2)
    if (typeof r === 'number' && !Number.isNaN(r)) amapRotation.value = +r.toFixed(1)
    amapProjectedPoints.value = props.waypoints.map((wp, idx) => {
      const px = amapInstance.lngLatToContainer(new window.AMap.LngLat(wp.lng, wp.lat))
      return { wp, idx, x: +(px?.x ?? 0).toFixed(1), y: +(px?.y ?? 0).toFixed(1) }
    })
  } catch {}
}

function kickAmap(ms = 360) {
  amapRafUntil = Math.max(amapRafUntil, performance.now() + ms)
  if (amapRafId) return
  const tick = () => {
    syncAmap()
    if (amapLock || performance.now() < amapRafUntil) amapRafId = requestAnimationFrame(tick)
    else { amapRafId = null; isInteracting.value = false }
  }
  amapRafId = requestAnimationFrame(tick)
}

function applyAmapLimit() {
  if (!amapInstance || !window.AMap || effectiveMapMode.value !== 'amap') return
  amapInstance.clearLimitBounds?.()
  const cb = cityMap.value.bounds
  amapInstance.setLimitBounds?.(new window.AMap.Bounds(new window.AMap.LngLat(cb.minLng - 0.25, cb.minLat - 0.22), new window.AMap.LngLat(cb.maxLng + 0.25, cb.maxLat + 0.22)))
}

function fitRouteBounds(animate = true) {
  if (effectiveMapMode.value === 'amap' && amapInstance && window.AMap) {
    const list = props.waypoints
    isInteracting.value = true
    if (!list.length) {
      const cb = cityMap.value.bounds
      amapInstance.setZoomAndCenter(12, [cb.centerLng, cb.centerLat], !animate)
      kickAmap(animate ? 520 : 120); return
    }
    if (list.length === 1) amapInstance.setZoomAndCenter(14, [list[0].lng, list[0].lat], !animate)
    else {
      const xs = list.map(w => w.lng), ys = list.map(w => w.lat)
      amapInstance.setBounds(new window.AMap.Bounds(new window.AMap.LngLat(Math.min(...xs), Math.min(...ys)), new window.AMap.LngLat(Math.max(...xs), Math.max(...ys))), !animate,
        [Math.round(insets.value.top + 36), Math.round(insets.value.right + 44), Math.round(insets.value.bottom + 52), Math.round(insets.value.left + 44)])
    }
    kickAmap(animate ? 650 : 120); return
  }
  const fit = geoBounds.value.fitScale || 0.45
  const b = geoBounds.value, cx = stageW.value / 2, cy = stageH.value / 2
  const fitTx = (b.ox - cx) * (1 - fit), fitTy = (b.oy - cy) * (1 - fit)
  const atOv = Math.abs(tacScale.value - fit) < 0.08 && Math.abs(tacTx.value - fitTx) < 28 && Math.abs(tacTy.value - fitTy) < 28
  centerTacticalAt(atOv ? Math.max(0.85, fit * 1.8) : fit)
}

function zoomIn() {
  if (effectiveMapMode.value === 'amap' && amapInstance) { isInteracting.value = true; amapInstance.setZoom(Math.min(18, amapInstance.getZoom() + 1.15), false); kickAmap(480) }
  else zoomAt(geoBounds.value.ox, geoBounds.value.oy, 1.35)
}
function zoomOut() {
  if (effectiveMapMode.value === 'amap' && amapInstance) { isInteracting.value = true; amapInstance.setZoom(Math.max(10, amapInstance.getZoom() - 1.15), false); kickAmap(480) }
  else zoomAt(geoBounds.value.ox, geoBounds.value.oy, 1 / 1.35)
}
function resetRotation() {
  haptic(10)
  if (effectiveMapMode.value === 'amap' && amapInstance) { isInteracting.value = true; amapInstance.setRotation?.(0, false); kickAmap(420) }
  else tacRotation.value = 0
}
function focusWaypoint(id: string) {
  const wp = props.waypoints.find(w => w.id === id); if (!wp) return
  if (effectiveMapMode.value === 'amap' && amapInstance) { isInteracting.value = true; amapInstance.setZoomAndCenter(Math.max(amapInstance.getZoom(), 14), [wp.lng, wp.lat], false); kickAmap(600); return }
  stopInertia()
  const minFocus = Math.min(0.95, Math.max(0.72, (geoBounds.value.fitScale || 0.45) * 1.65))
  if (tacScale.value < minFocus) tacScale.value = minFocus
  const pt = projTac(wp.lng, wp.lat)
  tacTx.value += geoBounds.value.ox - pt.x
  tacTy.value += geoBounds.value.oy - pt.y
  clampPan()
}
defineExpose({ zoomIn, zoomOut, fitRouteBounds, resetRotation, focusWaypoint })

async function initAmap() {
  if (effectiveMapMode.value !== 'amap' || !props.amapKey.trim() || !amapContainer.value) return
  const seq = ++amapInitSeq
  if (amapRafId !== null) { cancelAnimationFrame(amapRafId); amapRafId = null }
  amapLock = false
  isInteracting.value = false
  amapError.value = ''
  const sig = `${props.amapKey.trim()}|${props.amapSecurityCode.trim()}`
  if (amapInstance && amapSig && amapSig !== sig) { amapInstance.destroy(); amapInstance = null; amapReady.value = false; amapProjectedPoints.value = [] }
  try {
    const AMap = await loadAmapSdk(props.amapKey, props.amapSecurityCode)
    if (seq !== amapInitSeq || !amapContainer.value || effectiveMapMode.value !== 'amap') return
    amapSig = sig
    const c = props.waypoints[0] || { lng: cityMap.value.bounds.centerLng, lat: cityMap.value.bounds.centerLat }
    const style = props.theme === 'dark' ? 'amap://styles/dark' : 'amap://styles/normal'
    const features = props.theme === 'dark' ? ['bg', 'road', 'building'] : ['bg', 'road', 'building', 'point']
    if (!amapInstance) {
      amapInstance = new AMap.Map(amapContainer.value, {
        zoom: 12.5, zooms: [10, 18], center: [c.lng, c.lat], mapStyle: style,
        features, showLabel: true, buildingAnimation: false,
        viewMode: '2D', rotateEnable: true, touchZoom: true, touchZoomCenter: 0, dragEnable: true, doubleClickZoom: true, animateEnable: true
      })
      const onS = () => { isInteracting.value = true; amapLock = true; kickAmap(500) }
      const onM = () => { isInteracting.value = true; syncAmap(); kickAmap(220) }
      const onE = () => { amapLock = false; syncAmap(); kickAmap(180) }
      ;['movestart', 'zoomstart'].forEach(e => amapInstance.on(e, onS))
      ;['mapmove', 'zoomchange', 'dragging', 'rotatechange', 'resize'].forEach(e => amapInstance.on(e, onM))
      ;['moveend', 'zoomend', 'dragend'].forEach(e => amapInstance.on(e, onE))
      amapInstance.on('complete', () => { amapReady.value = true; applyAmapLimit(); fitRouteBounds(false); syncAmap() })
      amapReady.value = true
    } else {
      amapInstance.setMapStyle(style); amapInstance.setFeatures?.(features); amapInstance.resize?.(); amapReady.value = true; applyAmapLimit(); fitRouteBounds(false); syncAmap()
    }
  } catch (err: any) { amapReady.value = false; amapError.value = err?.message || '高德底图加载失败' }
}

watch(() => [effectiveMapMode.value, props.theme, props.amapKey, props.amapSecurityCode], () => {
  if (effectiveMapMode.value === 'amap') initAmap()
  else { centerTacticalAt(geoBounds.value.fitScale || 0.45); scheduleDraw() }
}, { flush: 'post' })
watch(() => [props.cityName, props.cityCenter?.lng, props.cityCenter?.lat], () => {
  if (effectiveMapMode.value === 'amap' && amapReady.value) { applyAmapLimit(); fitRouteBounds(true) }
  else if (effectiveMapMode.value === 'tactical') centerTacticalAt(geoBounds.value.fitScale || 0.45)
})
watch(() => props.waypoints.map(w => `${w.id}:${w.lng}:${w.lat}`).join('|'), (n, p) => {
  const tripChanged = !p || n.split('|')[0] !== p.split('|')[0]
  if (effectiveMapMode.value === 'amap' && amapReady.value) {
    applyAmapLimit(); syncAmap()
    if (tripChanged || props.waypoints.length === 1) fitRouteBounds(true)
  } else if (effectiveMapMode.value === 'tactical' && tripChanged) {
    centerTacticalAt(geoBounds.value.fitScale || 0.45)
  }
})

const clampScale = (s: number) => Math.max(Math.min(0.42, (geoBounds.value.fitScale || 0.42) * 0.85), Math.min(4.8, s))
function zoomAt(ax: number, ay: number, factor: number) {
  const cx = stageW.value / 2, cy = stageH.value / 2, ns = clampScale(tacScale.value * factor), r = ns / tacScale.value
  tacTx.value = (ax - cx) - (ax - cx - tacTx.value) * r; tacTy.value = (ay - cy) - (ay - cy - tacTy.value) * r
  tacScale.value = ns; clampPan()
}
function stopInertia() { if (inertiaRafId) { cancelAnimationFrame(inertiaRafId); inertiaRafId = null } }
function startInertia(vx: number, vy: number) {
  stopInertia()
  const step = () => {
    vx *= 0.92; vy *= 0.92
    if (Math.hypot(vx, vy) < 0.25) { inertiaRafId = null; isInteracting.value = false; return }
    tacTx.value += vx; tacTy.value += vy; clampPan(); inertiaRafId = requestAnimationFrame(step)
  }
  inertiaRafId = requestAnimationFrame(step)
}

let lpTimer: number | null = null
const clearLP = () => { if (lpTimer !== null) { clearTimeout(lpTimer); lpTimer = null } }
function screenToGeo(sx: number, sy: number) {
  return effectiveMapMode.value === 'amap' && amapInstance && window.AMap
    ? (() => { const g = amapInstance.containerToLngLat(new window.AMap.Pixel(sx, sy)); return { lng: +g.lng.toFixed(5), lat: +g.lat.toFixed(5) } })()
    : unprojTac(sx, sy)
}
async function dropPinAt(cx: number, cy: number) {
  if (!stageRef.value || props.pickingLabel) return
  const r = stageRef.value.getBoundingClientRect(), sx = cx - r.left, sy = cy - r.top
  haptic([16, 30, 12]); dropPinRipple.value = { x: sx, y: sy }; setTimeout(() => { dropPinRipple.value = null }, 680)
  const { lng, lat } = screenToGeo(sx, sy)
  const geo = effectiveMapMode.value === 'amap' && props.amapKey ? await reverseGeocodeAmap(lng, lat, props.amapKey, props.amapSecurityCode).catch(() => null) : null
  emit('drop-pin', { lng, lat, name: geo?.name, address: geo?.address })
}
async function pickCoordAt(cx: number, cy: number) {
  if (!stageRef.value) return
  const r = stageRef.value.getBoundingClientRect(), sx = cx - r.left, sy = cy - r.top
  haptic([14, 24]); dropPinRipple.value = { x: sx, y: sy }; setTimeout(() => { dropPinRipple.value = null }, 680)
  const { lng, lat } = screenToGeo(sx, sy)
  const geo = effectiveMapMode.value === 'amap' && props.amapKey ? await reverseGeocodeAmap(lng, lat, props.amapKey, props.amapSecurityCode).catch(() => null) : null
  emit('pick-coord', { lng, lat, address: geo?.address || geo?.name })
}

let bTimer: number | null = null, bFired = false, bStart = { x: 0, y: 0 }
const clearBlipLP = () => { if (bTimer !== null) { clearTimeout(bTimer); bTimer = null } }
function onBlipTouchStart(e: TouchEvent, id: string) {
  if (props.pickingLabel || e.touches.length !== 1) return clearBlipLP()
  clearLP(); bFired = false; bStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  bTimer = window.setTimeout(() => { bFired = true; haptic(18); emit('open-icon-picker', id) }, 460)
}
const onBlipTouchMove = (e: TouchEvent) => { if (bTimer && e.touches.length === 1 && Math.hypot(e.touches[0].clientX - bStart.x, e.touches[0].clientY - bStart.y) > 10) clearBlipLP() }
const onBlipClick = (id: string) => { if (props.pickingLabel) return; if (bFired) { bFired = false; return } emit('select-waypoint', id) }

function onWheel(e: WheelEvent) {
  if (effectiveMapMode.value === 'amap') return kickAmap(320)
  if (!stageRef.value) return
  stopInertia()
  const r = stageRef.value.getBoundingClientRect()
  zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.14 : 1 / 1.14)
}

function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return
  const onBlip = !!(e.target as HTMLElement | null)?.closest('.blip-node')
  if (!onBlip && !props.pickingLabel) { clearLP(); lpTimer = window.setTimeout(() => dropPinAt(e.clientX, e.clientY), 560) }
  if (effectiveMapMode.value === 'amap') {
    const mv = (ev: MouseEvent) => { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8) clearLP() }
    const up = (ev: MouseEvent) => {
      clearLP(); window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up)
      if (props.pickingLabel && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 5) pickCoordAt(ev.clientX, ev.clientY)
    }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); return
  }
  if (onBlip && !props.pickingLabel) return
  stopInertia(); isInteracting.value = true
  let lx = e.clientX, ly = e.clientY, vx = 0, vy = 0
  const mv = (ev: MouseEvent) => {
    const dx = ev.clientX - lx, dy = ev.clientY - ly
    if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) clearLP()
    tacTx.value += dx; tacTy.value += dy; clampPan(); vx = dx; vy = dy; lx = ev.clientX; ly = ev.clientY
  }
  const up = (ev: MouseEvent) => {
    clearLP(); window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up)
    if (props.pickingLabel && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 5) {
      isInteracting.value = false; pickCoordAt(ev.clientX, ev.clientY); return
    }
    Math.hypot(vx, vy) > 2 ? startInertia(vx, vy) : (isInteracting.value = false)
  }
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
}

let lastTap = { t: 0, x: 0, y: 0 }, dblArmed = false, ofZoom = false, ofY = 0, ofAnc = { x: 0, y: 0 }, ofZ = 12.5, ofS = 1
let twoTap = false, twoT0 = 0, twoPos: number[] | null = null
let dragOn = false, dragL = { x: 0, y: 0 }, dragV = { vx: 0, vy: 0 }, tStart = { x: 0, y: 0 }
let pinch: { mx: number; my: number; d: number; a: number; a0: number; rot: boolean } | null = null

function tMetrics(t0: Touch, t1: Touch) {
  const r = stageRef.value?.getBoundingClientRect()
  const x0 = t0.clientX - (r?.left ?? 0), y0 = t0.clientY - (r?.top ?? 0), x1 = t1.clientX - (r?.left ?? 0), y1 = t1.clientY - (r?.top ?? 0)
  return { mx: (x0 + x1) / 2, my: (y0 + y1) / 2, d: Math.max(1, Math.hypot(x1 - x0, y1 - y0)), a: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI }
}

function onTouchStart(e: TouchEvent) {
  clearLP(); stopInertia()
  const onBlip = !!(e.target as HTMLElement | null)?.closest('.blip-node'), now = performance.now()
  if (e.touches.length === 1) {
    const t = e.touches[0], r = stageRef.value?.getBoundingClientRect()
    tStart = { x: t.clientX, y: t.clientY }; dragL = { ...tStart }; dragV = { vx: 0, vy: 0 }; twoTap = false; pinch = null
    if (!props.pickingLabel && !onBlip && now - lastTap.t < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 38) {
      dblArmed = true; ofZoom = false; ofY = t.clientY; ofAnc = { x: t.clientX - (r?.left ?? 0), y: t.clientY - (r?.top ?? 0) }
      ofZ = amapInstance ? amapInstance.getZoom() : amapZoom.value; ofS = tacScale.value; return
    }
    dblArmed = false; ofZoom = false
    if (!onBlip && !props.pickingLabel) lpTimer = window.setTimeout(() => { dragOn = false; dropPinAt(t.clientX, t.clientY) }, 520)
    if (effectiveMapMode.value === 'tactical' && (!onBlip || props.pickingLabel)) { dragOn = true; isInteracting.value = true }
    else if (effectiveMapMode.value === 'amap') { amapLock = true; kickAmap(400) }
  } else if (e.touches.length === 2) {
    dblArmed = false; ofZoom = false; oneFingerZoomHud.value = null; dragOn = false
    const [t0, t1] = [e.touches[0], e.touches[1]]
    twoTap = true; twoT0 = now; twoPos = [t0.clientX, t0.clientY, t1.clientX, t1.clientY]; isInteracting.value = true
    if (effectiveMapMode.value === 'tactical') { const m = tMetrics(t0, t1); pinch = { ...m, a0: m.a, rot: false } }
    else { amapLock = true; kickAmap(500) }
  }
}

function onTouchMove(e: TouchEvent) {
  if (e.touches.length === 1) {
    const t = e.touches[0]
    if (Math.hypot(t.clientX - tStart.x, t.clientY - tStart.y) > 10) clearLP()
    if (dblArmed) {
      const dy = t.clientY - ofY
      if (!ofZoom && Math.abs(dy) > 8) { ofZoom = true; isInteracting.value = true; if (effectiveMapMode.value === 'amap' && amapInstance) amapInstance.setStatus({ dragEnable: false }) }
      if (ofZoom) {
        e.preventDefault(); e.stopPropagation(); oneFingerZoomHud.value = { x: ofAnc.x, y: Math.max(48, ofAnc.y - 44) }
        if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.setZoom(Math.max(10, Math.min(18, ofZ + dy * 0.016)), true); syncAmap() }
        else zoomAt(ofAnc.x, ofAnc.y, clampScale(ofS * Math.pow(1.0075, dy)) / tacScale.value)
      }
      return
    }
    if (effectiveMapMode.value === 'tactical' && dragOn) {
      e.preventDefault()
      const dx = t.clientX - dragL.x, dy = t.clientY - dragL.y
      tacTx.value += dx; tacTy.value += dy; clampPan(); dragV = { vx: dx, vy: dy }; dragL = { x: t.clientX, y: t.clientY }
    } else if (effectiveMapMode.value === 'amap') syncAmap()
  } else if (e.touches.length === 2) {
    const [t0, t1] = [e.touches[0], e.touches[1]]
    if (twoTap && twoPos && (Math.hypot(t0.clientX - twoPos[0], t0.clientY - twoPos[1]) > 14 || Math.hypot(t1.clientX - twoPos[2], t1.clientY - twoPos[3]) > 14)) twoTap = false
    if (effectiveMapMode.value === 'tactical' && pinch) {
      e.preventDefault()
      const m = tMetrics(t0, t1)
      tacTx.value += m.mx - pinch.mx; tacTy.value += m.my - pinch.my; zoomAt(m.mx, m.my, m.d / pinch.d)
      const wrap = (v: number) => (v > 180 ? v - 360 : v < -180 ? v + 360 : v)
      const da = wrap(m.a - pinch.a), tw = wrap(m.a - pinch.a0)
      if (!pinch.rot && Math.abs(tw) > 8) pinch.rot = true
      if (pinch.rot) tacRotation.value = +((tacRotation.value + da) % 360).toFixed(1)
      pinch.mx = m.mx; pinch.my = m.my; pinch.d = m.d; pinch.a = m.a
    } else if (effectiveMapMode.value === 'amap') syncAmap()
  }
}

function onTouchEnd(e: TouchEvent) {
  clearLP()
  const now = performance.now()
  if (dblArmed && !e.touches.length) {
    if (ofZoom) {
      ofZoom = false; oneFingerZoomHud.value = null; isInteracting.value = false
      if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.setStatus({ dragEnable: true }); kickAmap(240) }
    } else {
      haptic(10)
      if (effectiveMapMode.value === 'amap' && amapInstance && window.AMap) {
        isInteracting.value = true
        amapInstance.setZoomAndCenter(Math.min(18, amapInstance.getZoom() + 1.2), amapInstance.containerToLngLat(new window.AMap.Pixel(ofAnc.x, ofAnc.y)), false)
        kickAmap(520)
      } else zoomAt(ofAnc.x, ofAnc.y, 1.45)
    }
    dblArmed = false; lastTap = { t: 0, x: 0, y: 0 }; return
  }
  if (twoTap && !e.touches.length) { twoTap = false; if (now - twoT0 < 260) { haptic(10); zoomOut() } }
  if (!e.touches.length) {
    if (props.pickingLabel && e.changedTouches.length === 1 && Math.hypot(e.changedTouches[0].clientX - tStart.x, e.changedTouches[0].clientY - tStart.y) <= 8) {
      pinch = null; amapLock = false; dragOn = false; isInteracting.value = false
      pickCoordAt(e.changedTouches[0].clientX, e.changedTouches[0].clientY)
      return
    }
    if (e.changedTouches.length === 1 && Math.hypot(e.changedTouches[0].clientX - tStart.x, e.changedTouches[0].clientY - tStart.y) < 12)
      lastTap = { t: now, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY }
    pinch = null; amapLock = false
    if (effectiveMapMode.value === 'tactical' && dragOn) {
      dragOn = false; Math.hypot(dragV.vx, dragV.vy) > 2.2 ? startInertia(dragV.vx, dragV.vy) : (isInteracting.value = false)
    } else if (effectiveMapMode.value === 'amap') kickAmap(260)
    else isInteracting.value = false
  }
}

onMounted(() => {
  if (stageRef.value) {
    const r = stageRef.value.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) { stageW.value = Math.round(r.width); stageH.value = Math.round(r.height) }
    resizeObserver = new ResizeObserver(([en]) => {
      if (!en) return
      const w = Math.round(en.contentRect.width), h = Math.round(en.contentRect.height)
      if (w > 0 && h > 0) { stageW.value = w; stageH.value = h; if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.resize?.(); syncAmap() } }
    })
    resizeObserver.observe(stageRef.value)
  }
  if (effectiveMapMode.value === 'tactical') centerTacticalAt(geoBounds.value.fitScale || 0.45)
  runLightUp(); scheduleDraw()
  if (effectiveMapMode.value === 'amap') initAmap()
})

onBeforeUnmount(() => {
  clearLP(); clearBlipLP(); stopInertia(); replayTimers.forEach(clearTimeout)
  if (drawRafId !== null) cancelAnimationFrame(drawRafId)
  if (amapRafId !== null) cancelAnimationFrame(amapRafId)
  resizeObserver?.disconnect(); amapInstance?.destroy()
})
</script>

<style scoped>
.map-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;touch-action:none;-webkit-user-select:none;background:#0C1118}
.map-stage.picking{cursor:crosshair}
.map-stage.light{background:#E8EDF3}
.map-stage.dark.coastal{background:#071320}
.map-stage.light.coastal{background:#B8DCF2}
.picking-banner{position:absolute;top:86px;left:50%;transform:translateX(-50%);z-index:26;display:inline-flex;align-items:center;gap:10px;padding:8px 12px 8px 16px;border-radius:999px;font-size:12.5px;font-weight:700;color:var(--text-primary);border:1px solid rgba(168,85,247,.55);max-width:calc(100% - 28px)}
.sm-pick-cancel{padding:4px 10px;font-size:11.5px}
.amap-layer,.amap-tactical-veil,.tactical-canvas,.route-overlay-svg{position:absolute;inset:0;width:100%;height:100%}
.amap-layer,.tactical-canvas{z-index:1;display:block}
.map-stage.dark .amap-layer{filter:grayscale(.42) contrast(1.24) brightness(.84) saturate(.78) hue-rotate(8deg)}
.map-stage.light .amap-layer{filter:saturate(.82) contrast(1.06)}
.amap-tactical-veil{z-index:1;pointer-events:none;background-image:linear-gradient(to right,rgba(148,163,184,.045) 1px,transparent 1px),linear-gradient(to bottom,rgba(148,163,184,.045) 1px,transparent 1px),radial-gradient(circle at 50% 50%,rgba(168,85,247,.06) 0%,rgba(7,12,20,.36) 100%);background-size:64px 64px,64px 64px,100% 100%}
.map-stage.light .amap-tactical-veil{background-image:linear-gradient(to right,rgba(15,23,42,.03) 1px,transparent 1px),linear-gradient(to bottom,rgba(15,23,42,.03) 1px,transparent 1px),radial-gradient(circle at 50% 50%,rgba(168,85,247,.03) 0%,rgba(15,23,42,.08) 100%)}
.route-overlay-svg{z-index:2;pointer-events:none}
.blip-node{pointer-events:auto;cursor:pointer;opacity:0;transition:opacity .36s ease}
.blip-node.visible{opacity:1}
.pulse-circle{transform-box:fill-box;transform-origin:center;animation:pulse-ring 1.9s cubic-bezier(.22,1,.36,1) infinite}
.gta-player-arrow{transition:transform .75s cubic-bezier(.22,1,.36,1);pointer-events:none}
.gta-player-arrow.no-transition{transition:none!important}
.drop-pin-ripple{position:absolute;z-index:12;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:2.5px solid #A855F7;background:radial-gradient(circle,rgba(168,85,247,.34),rgba(168,85,247,0));pointer-events:none;animation:drop-ripple .65s cubic-bezier(.22,1,.36,1) forwards}
@keyframes drop-ripple{0%{transform:scale(.35);opacity:1}100%{transform:scale(1.65);opacity:0}}
.one-finger-zoom-hud{position:absolute;z-index:15;transform:translate(-50%,-50%);padding:5px 11px;border-radius:999px;font-size:12px;font-weight:800;color:#E9D5FF;pointer-events:none}
.map-controls{position:absolute;z-index:10;display:flex;flex-direction:column;align-items:center;gap:8px;transition:bottom .24s cubic-bezier(.22,1,.36,1)}
.ctrl-group{display:flex;flex-direction:column;border-radius:16px;overflow:hidden;width:38px}
.ctrl-item,.map-ctrl-btn{width:38px;border:none;color:var(--text-primary);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .15s ease,background .15s ease}
.ctrl-item{height:36px;background:transparent;font-size:18px;font-weight:600}
.map-ctrl-btn{height:38px;border-radius:14px;font-size:16px;font-weight:700}
.ctrl-item:hover,.map-ctrl-btn:hover{background:var(--glass-bg-hover)}
.ctrl-item:active,.map-ctrl-btn:active{transform:scale(.92)}
.ctrl-divider{height:1px;background:var(--divider);margin:0 6px}
.compass-arrow{display:inline-block;font-size:12px;color:#FB7185;transition:transform .1s linear}
.map-hud-badge{position:absolute;z-index:8;display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;font-size:11px;font-weight:700;color:var(--text-secondary);transition:bottom .24s cubic-bezier(.22,1,.36,1)}
.status-dot{width:7px;height:7px;border-radius:50%;background:#A855F7;box-shadow:0 0 8px #A855F7}
.status-dot.online{background:#34D399;box-shadow:0 0 8px #34D399}
.err-hint{color:#FB7185}
.empty-map-hint{position:absolute;left:50%;transform:translateX(-50%);z-index:12;padding:8px 16px;border-radius:999px;font-size:12px;font-weight:600;color:var(--text-primary);white-space:nowrap;max-width:calc(100% - 32px);overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.selected-popover{position:absolute;left:50%;transform:translateX(-50%);z-index:18;width:min(400px,calc(100% - 32px));border-radius:22px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;transition:bottom .24s cubic-bezier(.22,1,.36,1)}
.pop-head{display:flex;align-items:center;gap:12px}
.pop-info{flex:1;min-width:0}
.pop-title{font-size:15px;font-weight:700;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pop-sub{margin-top:3px;font-size:12px;color:var(--text-secondary);display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tag-pill{padding:1px 6px;border-radius:6px;background:rgba(168,85,247,.22);color:#D8B4FE;font-family:var(--font-mono);font-size:11px;font-weight:700}
.close-x{background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:14px;padding:4px}
.pop-actions{display:flex;align-items:center;gap:10px}
.pop-actions .liquid-pill{flex:1}
.pop-enter-active,.pop-leave-active{transition:all .24s cubic-bezier(.22,1,.36,1)}
.pop-enter-from,.pop-leave-to{opacity:0;transform:translate(-50%,16px) scale(.96)}
.pop-mini-enter-active,.pop-mini-leave-active,.fade-enter-active,.fade-leave-active{transition:opacity .18s ease,transform .18s ease}
.pop-mini-enter-from,.pop-mini-leave-to,.fade-enter-from,.fade-leave-to{opacity:0;transform:scale(.85)}
</style>
