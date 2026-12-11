<template>
  <div
    ref="stageRef"
    class="map-stage"
    :class="[theme, { coastal: effectiveMapMode === 'tactical' && cityMap.isCoastal, picking: !!pickingLabel }]"
    @wheel.prevent="onWheel"
    @mousedown="onMouseDown"
    @touchstart="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
  >
    <div v-show="effectiveMapMode === 'amap'" ref="amapContainer" class="amap-layer" />
    <div v-show="effectiveMapMode === 'amap'" class="amap-tactical-veil" />
    <canvas ref="mapCanvas" class="tactical-canvas" />

    <svg class="route-overlay-svg" :viewBox="`0 0 ${stageW} ${stageH}`">
      <g
        v-for="(m, idx) in waypointMeta"
        :key="`${m.wp.id}_${replayTick}`"
        :ref="el => setBlipEl(idx, el as SVGGElement | null)"
        class="blip-node"
        :class="{ checked: m.wp.checkedIn, selected: selectedWaypointId === m.wp.id, visible: idx < visibleCount && blipsReady }"
        @click.stop="onBlipClick(m.wp.id)"
        @dblclick.stop="$emit('toggle-checkin', m.wp.id)"
        @touchstart="onBlipTouchStart($event, m.wp.id)"
        @touchmove="onBlipTouchMove"
        @touchend="clearBlipLP"
        @touchcancel="clearBlipLP"
      >
        <circle v-if="idx === nextTargetIndex" r="24" fill="none" stroke="#A855F7" stroke-width="2.5" class="pulse-circle" />
        <circle r="20" stroke-width="2.5" :fill="m.wp.checkedIn ? 'rgba(16,185,129,.22)' : theme === 'dark' ? 'rgba(13,17,23,.78)' : 'rgba(255,255,255,.88)'" :stroke="m.wp.checkedIn ? '#34D399' : selectedWaypointId === m.wp.id ? '#A855F7' : '#0A0C0F'" />
        <g transform="translate(-16,-16) scale(.73)" :style="{ color: m.wp.checkedIn ? m.icon.accentColor : m.icon.mutedColor }" v-html="m.icon.svgBody" />
        <g transform="translate(-17,-17)">
          <circle r="8.5" fill="#0A0C0F" stroke="rgba(255,255,255,.3)" stroke-width="1" />
          <text y="3.5" text-anchor="middle" font-size="9.5" font-weight="800" fill="#FFF" font-family="SF Mono,Menlo,monospace">{{ idx + 1 }}</text>
        </g>
        <g v-if="m.wp.checkedIn" transform="translate(16,-16)">
          <circle r="8" fill="#10B981" stroke="#0A0C0F" stroke-width="2" />
          <text y="3.5" text-anchor="middle" font-size="9" font-weight="900" fill="#052E16">✓</text>
        </g>
        <g v-else-if="m.wp.isStart || m.wp.isEnd" transform="translate(18,-16)">
          <rect x="-13" y="-8" width="26" height="15" rx="6" :fill="m.wp.isStart ? '#10B981' : '#F43F5E'" stroke="#0A0C0F" stroke-width="1.5" />
          <text y="3" text-anchor="middle" font-size="8.5" font-weight="800" fill="#FFF">{{ m.wp.isStart ? '起' : '终' }}</text>
        </g>
        <g transform="translate(0,32)">
          <rect :x="-m.labelW / 2" y="-10" :width="m.labelW" height="20" rx="10" :fill="theme === 'dark' ? 'rgba(13,17,23,.84)' : 'rgba(255,255,255,.92)'" :stroke="m.wp.checkedIn ? 'rgba(52,211,153,.5)' : 'rgba(255,255,255,.16)'" stroke-width="1" />
          <text y="3.5" text-anchor="middle" font-size="11" font-weight="700" :fill="theme === 'dark' ? '#F8FAFC' : '#0F172A'">{{ m.wp.name }}</text>
        </g>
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
        <button v-if="Math.abs(rotHud) > 1.5" class="map-ctrl-btn liquid-glass" title="重置正北方向" @click="resetRotation">
          <span class="compass-arrow" :style="{ transform: `rotate(${-rotHud}deg)` }">▲</span>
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
      <span class="mono">{{ cityMap.cityName }}<template v-if="props.mapScope === 'province'"> (省级)</template> · {{ effectiveMapMode === 'amap' ? (theme === 'dark' ? 'AMAP 深色地图' : 'AMAP 浅色地图') : '离线模拟地图' }} · {{ zoomDisplayText }}</span>
      <span v-if="props.mapMode === 'amap' && amapError" class="err-hint">· {{ amapError }}</span>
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
import { isAmapValidCoord, isLosSantosCity } from '@/core/amapGuard'
import type { CityVectorMap } from '@/core/cityMapData'
import { getProvinceBounds, resolveRegionCenter, type RegionBounds } from '@/core/cityPresets'
import { haversineKm } from '@/core/geo'
import type { MapScope, Waypoint } from '@/core/types'

export interface SafeInsets { top?: number; right?: number; bottom?: number; left?: number }

const props = withDefaults(defineProps<{
  waypoints: Waypoint[]; selectedWaypointId: string | null; theme: 'dark' | 'light'; mapMode: 'tactical' | 'amap'
  amapKey: string; amapSecurityCode: string; replayTick: number; cityName?: string; mapScope?: MapScope; routeDrawn?: boolean
  cityCenter?: { lng: number; lat: number }; safeInsets?: SafeInsets; pickingLabel?: string | null
}>(), { cityName: '洛圣都', mapScope: 'city', routeDrawn: false, pickingLabel: null, safeInsets: () => ({ top: 80, right: 24, bottom: 24, left: 24 }) })

const emit = defineEmits<{
  (e: 'select-waypoint', id: string | null): void; (e: 'toggle-checkin', id: string): void
  (e: 'open-icon-picker', id: string): void; (e: 'edit-waypoint', id: string): void
  (e: 'drop-pin', p: { lng: number; lat: number; name?: string; address?: string }): void
  (e: 'pick-coord', p: { lng: number; lat: number; address?: string }): void; (e: 'cancel-pick'): void
}>()

const stageRef = ref<HTMLElement | null>(null), mapCanvas = ref<HTMLCanvasElement | null>(null), amapContainer = ref<HTMLElement | null>(null)
const stageW = ref(1000), stageH = ref(680)
let stageRect = { left: 0, top: 0 }, resizeObserver: ResizeObserver | null = null, cachedCtx: CanvasRenderingContext2D | null = null
const blipEls: (SVGGElement | null)[] = []
const setBlipEl = (i: number, el: SVGGElement | null) => { blipEls[i] = el }

const insets = computed(() => ({ top: props.safeInsets?.top ?? 80, right: props.safeInsets?.right ?? 24, bottom: props.safeInsets?.bottom ?? 24, left: props.safeInsets?.left ?? 24 }))
const amapFailed = ref(false)
const effectiveMapMode = computed<'tactical' | 'amap'>(() => (props.mapMode === 'amap' && !amapFailed.value && !isLosSantosCity(props.cityName || '', props.waypoints) ? 'amap' : 'tactical'))

const cityMapBuilder = shallowRef<((c: string, w: Waypoint[], ctr?: { lng: number; lat: number }, scope?: MapScope) => CityVectorMap) | null>(null)
let builderLoading = false
async function ensureBuilder() {
  if (cityMapBuilder.value || builderLoading) return
  builderLoading = true
  try { cityMapBuilder.value = (await import('@/core/cityMapData')).buildCityVectorMap } finally { builderLoading = false }
}

const fallbackMap = computed<CityVectorMap>(() => {
  const c = props.cityCenter || resolveRegionCenter(props.cityName || '洛圣都', props.mapScope)
  if (props.mapScope === 'province') {
    const pb = getProvinceBounds(props.cityName || '')
    if (pb) {
      const xs = props.waypoints.length ? [pb.minLng, pb.maxLng, ...props.waypoints.map(w => w.lng)] : [pb.minLng, pb.maxLng]
      const ys = props.waypoints.length ? [pb.minLat, pb.maxLat, ...props.waypoints.map(w => w.lat)] : [pb.minLat, pb.maxLat]
      const minLng = Math.min(...xs), maxLng = Math.max(...xs), minLat = Math.min(...ys), maxLat = Math.max(...ys)
      return { cityName: props.cityName || '洛圣都', isCoastal: false, bounds: { minLng, maxLng, minLat, maxLat, centerLng: (minLng + maxLng) / 2, centerLat: (minLat + maxLat) / 2 }, polygons: [], roads: [], labels: [] }
    }
  }
  const padX = props.mapScope === 'province' ? 2.4 : .08, padY = props.mapScope === 'province' ? 1.8 : .06
  const xs = props.waypoints.length ? props.waypoints.map(w => w.lng) : [c.lng], ys = props.waypoints.length ? props.waypoints.map(w => w.lat) : [c.lat]
  const minLng = Math.min(...xs) - padX, maxLng = Math.max(...xs) + padX, minLat = Math.min(...ys) - padY, maxLat = Math.max(...ys) + padY
  return { cityName: props.cityName || '洛圣都', isCoastal: false, bounds: { minLng, maxLng, minLat, maxLat, centerLng: (minLng + maxLng) / 2, centerLat: (minLat + maxLat) / 2 }, polygons: [], roads: [], labels: [] }
})
const cityMap = computed<CityVectorMap>(() => effectiveMapMode.value !== 'tactical' ? fallbackMap.value : cityMapBuilder.value ? cityMapBuilder.value(props.cityName || '洛圣都', props.waypoints, props.cityCenter, props.mapScope) : (ensureBuilder(), fallbackMap.value))

// Non-reactive camera state for 120fps zero-VDOM gestures
const cam = { s: 1, tx: 0, ty: 0, rot: 0 }
const zoomDisplayText = ref('1.0×'), rotHud = ref(0), amapError = ref(''), amapReady = ref(false)
const blipsReady = computed(() => effectiveMapMode.value === 'tactical' || amapReady.value)
let amapInstance: any = null, amapRafId: number | null = null, amapRafUntil = 0, amapLock = false, amapSig = '', amapInitSeq = 0
let inertiaRafId: number | null = null, drawRafId: number | null = null

const dropPinRipple = ref<{ x: number; y: number } | null>(null), oneFingerZoomHud = ref<{ x: number; y: number } | null>(null)
const visibleCount = ref(props.waypoints.length), isReplaying = ref(false)
let replayTimers: number[] = []
const haptic = (p: number | number[] = 12) => { try { navigator?.vibrate?.(p) } catch {} }

function syncHud() {
  if (effectiveMapMode.value === 'amap' && amapInstance) {
    const z = amapInstance.getZoom?.(), r = amapInstance.getRotation?.()
    if (typeof z === 'number' && !Number.isNaN(z)) { const t = `Z${z.toFixed(1)}`; if (zoomDisplayText.value !== t) zoomDisplayText.value = t }
    if (typeof r === 'number' && !Number.isNaN(r) && Math.abs(rotHud.value - r) > .3) rotHud.value = +r.toFixed(1)
  } else {
    const t = `${cam.s.toFixed(1)}×`
    if (zoomDisplayText.value !== t) zoomDisplayText.value = t
    if (Math.abs(rotHud.value - cam.rot) > .3) rotHud.value = +cam.rot.toFixed(1)
  }
}

function runLightUp() {
  replayTimers.forEach(clearTimeout); replayTimers = []
  if (!props.waypoints.length) { visibleCount.value = 0; isReplaying.value = false; scheduleDraw(); return }
  visibleCount.value = 0; isReplaying.value = true; scheduleDraw()
  const stepMs = 700, startDelay = 280
  props.waypoints.forEach((_, i) => {
    replayTimers.push(window.setTimeout(() => {
      visibleCount.value = i + 1
      scheduleDraw()
      if (i === props.waypoints.length - 1) {
        replayTimers.push(window.setTimeout(() => { isReplaying.value = false; scheduleDraw() }, 420))
      }
    }, startDelay + stepMs * i))
  })
}
watch(() => props.replayTick, runLightUp)
watch(() => props.waypoints.length, n => { blipEls.length = n; if (visibleCount.value < n) visibleCount.value = n })

const geoBounds = computed(() => {
  const list = props.waypoints, cb = cityMap.value.bounds
  const xs = list.length ? list.map(w => w.lng) : [cb.centerLng], ys = list.length ? list.map(w => w.lat) : [cb.centerLat]
  const cLng = (Math.min(...xs) + Math.max(...xs)) / 2, cLat = (Math.min(...ys) + Math.max(...ys)) / 2, cosLat = Math.cos(cLat * 0.0174533)
  const spX = Math.max((Math.max(...xs) - Math.min(...xs)) * cosLat, .028), spY = Math.max(Math.max(...ys) - Math.min(...ys), .024)
  const sW = Math.max(220, stageW.value - insets.value.left - insets.value.right - 96), sH = Math.max(180, stageH.value - insets.value.top - insets.value.bottom - 96)
  return {
    cLng, cLat, cosLat, pxPerDeg: Math.min(sW / spX, sH / spY) * 2.35, fitScale: 0.426,
    ox: insets.value.left + (stageW.value - insets.value.left - insets.value.right) / 2,
    oy: insets.value.top + (stageH.value - insets.value.top - insets.value.bottom) / 2
  }
})
const projBase = (lng: number, lat: number) => { const b = geoBounds.value; return { x: b.ox + (lng - b.cLng) * b.cosLat * b.pxPerDeg, y: b.oy - (lat - b.cLat) * b.pxPerDeg } }

const compiledMap = computed(() => {
  const cm = cityMap.value, polyPaths = new Map<string, Path2D>(), roadPaths = new Map<string, Path2D>()
  const getP = (m: Map<string, Path2D>, k: string) => { let p = m.get(k); if (!p) { p = new Path2D(); m.set(k, p) } return p }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  const exp = (x: number, y: number) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y }
  for (const poly of cm.polygons) {
    if (poly.points.length < 3) continue
    const lod = poly.lod ?? 0
    const key = poly.kind === 'park' || poly.kind === 'water' || poly.kind === 'pier' ? `${poly.kind}_${lod >= 1 ? 1 : 0}` : poly.kind === 'block' || poly.kind === 'block-tall' ? `${poly.kind}_${lod}` : poly.kind
    const p2d = getP(polyPaths, key), p0 = projBase(poly.points[0][0], poly.points[0][1])
    p2d.moveTo(p0.x, p0.y); exp(p0.x, p0.y)
    for (let i = 1; i < poly.points.length; i++) { const p = projBase(poly.points[i][0], poly.points[i][1]); p2d.lineTo(p.x, p.y); exp(p.x, p.y) }
    p2d.closePath()
  }
  for (const road of cm.roads) {
    if (road.points.length < 2) continue
    const p2d = getP(roadPaths, road.tier), mp = road.points.map(([x, y]) => { const p = projBase(x, y); exp(p.x, p.y); return p })
    if (road.closed && mp.length >= 3) {
      const l = mp[mp.length - 1]; p2d.moveTo((l.x + mp[0].x) / 2, (l.y + mp[0].y) / 2)
      for (let i = 0; i < mp.length; i++) { const a = mp[i], b = mp[(i + 1) % mp.length]; p2d.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2) }
      p2d.closePath()
    } else { p2d.moveTo(mp[0].x, mp[0].y); for (let i = 1; i < mp.length; i++) p2d.lineTo(mp[i].x, mp[i].y) }
  }
  const labelsByKind: Record<string, { x: number; y: number; text: string; lod: 0 | 1 | 2 }[]> = {}
  for (const l of cm.labels) { const p = projBase(l.lng, l.lat); (labelsByKind[l.kind] ||= []).push({ x: p.x, y: p.y, text: l.text, lod: l.lod }) }
  const nw = projBase(cm.bounds.minLng, cm.bounds.maxLat), se = projBase(cm.bounds.maxLng, cm.bounds.minLat)
  const frame = { x: Math.min(nw.x, se.x), y: Math.min(nw.y, se.y), w: Math.max(100, Math.abs(se.x - nw.x)), h: Math.max(100, Math.abs(se.y - nw.y)) }
  exp(frame.x, frame.y); exp(frame.x + frame.w, frame.y + frame.h)
  const worldBox = Number.isFinite(minX) ? { x: minX - 24, y: minY - 24, w: Math.max(100, maxX - minX + 48), h: Math.max(100, maxY - minY + 48) } : { x: frame.x - 24, y: frame.y - 24, w: frame.w + 48, h: frame.h + 48 }
  return { polyPaths, roadPaths, labelsByKind, frame, worldBox }
})

type PaintSpec = [string | null, string | null, number?, number[]?]
const PAL: Record<'dark' | 'light', { ocean: string; bg: string; grid: string; vig: string; frame: string; poly: Record<string, PaintSpec>; road: Record<string, [string, number, number[]?]>; lbl: Record<string, [string, string, string, number]> }> = {
  dark: {
    ocean: '#071320', bg: '#0C1118', grid: 'rgba(255,255,255,.032)', vig: 'rgba(168,85,247,.08)', frame: 'rgba(168,85,247,.2)',
    poly: { land: ['#0E151F', 'rgba(56,189,248,.28)', 2], desert: ['rgba(120,96,66,.22)', 'rgba(180,148,104,.18)', 1], beach: ['rgba(217,179,124,.26)', 'rgba(245,208,148,.28)', 1], 'terrain-low': ['rgba(30,41,59,.42)', 'rgba(148,163,184,.14)', 1, [4, 5]], 'terrain-mid': ['rgba(51,65,85,.4)', 'rgba(148,163,184,.2)', 1], 'terrain-high': ['rgba(71,85,105,.44)', 'rgba(203,213,225,.24)', 1], 'terrain-peak': ['rgba(100,116,139,.46)', 'rgba(226,232,240,.3)', 1.1], farm: ['rgba(101,163,13,.15)', 'rgba(163,230,53,.22)', .9], park: ['rgba(16,185,129,.14)', 'rgba(52,211,153,.26)', 1.1], water: ['rgba(14,116,144,.42)', 'rgba(56,189,248,.34)', 1.2], airport: ['rgba(51,65,85,.54)', 'rgba(148,163,184,.34)', 1.2, [5, 3]], pier: ['rgba(120,94,70,.75)', 'rgba(217,179,124,.45)', 1], block: ['rgba(30,41,59,.74)', 'rgba(148,163,184,.18)', .7], 'block-tall': ['rgba(51,65,85,.86)', 'rgba(203,213,225,.3)', .9], helipad: ['rgba(251,191,36,.22)', 'rgba(251,191,36,.72)', 1.1, [3, 2]] },
    road: { alley: ['rgba(148,163,184,.16)', 1], trail: ['rgba(217,179,124,.36)', 1.4, [4, 4]], street: ['rgba(148,163,184,.26)', 1.8], rail: ['rgba(251,191,36,.28)', 1.8, [6, 6]], runwayA: ['rgba(15,23,42,.85)', 6], runwayB: ['rgba(248,250,252,.65)', 1.2, [5, 5]], artA: ['rgba(7,10,14,.85)', 6.5], artB: ['rgba(148,163,184,.38)', 3.4], ringA: ['rgba(7,10,14,.92)', 9], ringB: ['rgba(203,213,225,.36)', 4.8] },
    lbl: { district: ['800 13px system-ui,sans-serif', 'rgba(226,232,240,.36)', 'rgba(12,17,24,.75)', 3], road: ['700 9.5px system-ui,sans-serif', 'rgba(203,213,225,.64)', 'rgba(12,17,24,.86)', 2.4], water: ['italic 700 10px system-ui,sans-serif', 'rgba(125,211,252,.74)', 'rgba(12,17,24,.78)', 2.2], park: ['700 9px system-ui,sans-serif', 'rgba(110,231,183,.78)', 'rgba(12,17,24,.78)', 2], poi: ['700 9px system-ui,sans-serif', 'rgba(233,213,255,.82)', 'rgba(12,17,24,.82)', 2.2] }
  },
  light: {
    ocean: '#B8DCF2', bg: '#E8EDF3', grid: 'rgba(15,23,42,.042)', vig: 'rgba(168,85,247,.05)', frame: 'rgba(124,58,237,.22)',
    poly: { land: ['#EAEFF4', 'rgba(14,165,233,.38)', 2], desert: ['rgba(228,208,174,.56)', 'rgba(196,168,124,.42)', 1], beach: ['rgba(245,219,172,.72)', 'rgba(217,179,124,.55)', 1], 'terrain-low': ['rgba(203,213,225,.42)', 'rgba(100,116,139,.22)', 1, [4, 5]], 'terrain-mid': ['rgba(186,198,214,.46)', 'rgba(100,116,139,.28)', 1], 'terrain-high': ['rgba(164,179,198,.48)', 'rgba(71,85,105,.34)', 1], 'terrain-peak': ['rgba(148,163,184,.5)', 'rgba(71,85,105,.38)', 1.1], farm: ['rgba(163,230,53,.26)', 'rgba(101,163,13,.38)', .9], park: ['rgba(16,185,129,.18)', 'rgba(16,185,129,.38)', 1.1], water: ['rgba(56,189,248,.32)', 'rgba(14,165,233,.48)', 1.2], airport: ['rgba(148,163,184,.34)', 'rgba(71,85,105,.44)', 1.2, [5, 3]], pier: ['rgba(180,146,112,.78)', 'rgba(120,94,70,.55)', 1], block: ['rgba(203,213,225,.78)', 'rgba(100,116,139,.26)', .7], 'block-tall': ['rgba(180,194,210,.88)', 'rgba(71,85,105,.36)', .9], helipad: ['rgba(245,158,11,.24)', 'rgba(180,83,9,.72)', 1.1, [3, 2]] },
    road: { alley: ['rgba(100,116,139,.22)', 1], trail: ['rgba(146,108,62,.44)', 1.4, [4, 4]], street: ['rgba(100,116,139,.34)', 1.8], rail: ['rgba(180,83,9,.36)', 1.8, [6, 6]], runwayA: ['rgba(15,23,42,.85)', 6], runwayB: ['rgba(248,250,252,.65)', 1.2, [5, 5]], artA: ['rgba(100,116,139,.4)', 6.2], artB: ['rgba(255,255,255,.92)', 3.6], ringA: ['rgba(71,85,105,.42)', 8.6], ringB: ['rgba(255,255,255,.96)', 5] },
    lbl: { district: ['800 13px system-ui,sans-serif', 'rgba(30,41,59,.4)', 'rgba(232,237,243,.82)', 3], road: ['700 9.5px system-ui,sans-serif', 'rgba(51,65,85,.78)', 'rgba(255,255,255,.9)', 2.4], water: ['italic 700 10px system-ui,sans-serif', 'rgba(2,132,199,.86)', 'rgba(255,255,255,.86)', 2.2], park: ['700 9px system-ui,sans-serif', 'rgba(5,150,105,.86)', 'rgba(255,255,255,.86)', 2], poi: ['700 9px system-ui,sans-serif', 'rgba(107,33,168,.86)', 'rgba(255,255,255,.88)', 2.2] }
  }
}

const lodCache = new Map<number, HTMLCanvasElement>()
let lastCacheMap: unknown = null, lastCacheTheme = '', vigGrad: CanvasGradient | null = null, vigKey = ''

function getBakedLayer(cm: typeof compiledMap.value, theme: 'dark' | 'light', lod: number): HTMLCanvasElement | null {
  if (lastCacheMap !== cm || lastCacheTheme !== theme) { lodCache.clear(); lastCacheMap = cm; lastCacheTheme = theme }
  const cached = lodCache.get(lod); if (cached) return cached
  const box = cm.worldBox, bs = Math.max(.45, Math.min(2, 2400 / Math.max(box.w, box.h, 1)))
  const off = document.createElement('canvas'); off.width = Math.max(1, Math.ceil(box.w * bs)); off.height = Math.max(1, Math.ceil(box.h * bs))
  const octx = off.getContext('2d'); if (!octx) return null
  const pal = PAL[theme]
  octx.setTransform(bs, 0, 0, bs, -box.x * bs, -box.y * bs)
  const pPoly = (k: string, sk: string) => { const p = cm.polyPaths.get(k); if (!p) return; const [f, st, lw, d] = pal.poly[sk]; if (f) { octx.fillStyle = f; octx.fill(p) } if (st) { octx.strokeStyle = st; octx.lineWidth = lw || 1; octx.setLineDash(d || []); octx.stroke(p) } }
  const pRoad = (t: string, sk: string) => { const p = cm.roadPaths.get(t); if (!p) return; const [st, lw, d] = pal.road[sk]; octx.strokeStyle = st; octx.lineWidth = lw; octx.setLineDash(d || []); octx.stroke(p) }
  ;['land', 'desert', 'beach', 'terrain-low', 'terrain-mid', 'terrain-high', 'terrain-peak', 'farm'].forEach(k => pPoly(k, k))
  pPoly('park_0', 'park'); if (lod >= 1) pPoly('park_1', 'park')
  pPoly('water_0', 'water'); if (lod >= 1) pPoly('water_1', 'water')
  pPoly('airport', 'airport'); pPoly('pier_0', 'pier'); if (lod >= 1) pPoly('pier_1', 'pier')
  pPoly('block_0', 'block'); if (lod >= 1) pPoly('block_1', 'block'); if (lod >= 2) pPoly('block_2', 'block')
  pPoly('block-tall_0', 'block-tall'); if (lod >= 1) pPoly('block-tall_1', 'block-tall')
  if (lod >= 2) { pPoly('block-tall_2', 'block-tall'); pPoly('helipad', 'helipad') }
  octx.lineCap = octx.lineJoin = 'round'
  if (lod >= 2) pRoad('alley', 'alley')
  if (lod >= 1) { pRoad('trail', 'trail'); pRoad('street', 'street') }
  pRoad('runway', 'runwayA'); pRoad('runway', 'runwayB')
  if (lod >= 1) pRoad('rail', 'rail')
  pRoad('arterial', 'artA'); pRoad('arterial', 'artB'); pRoad('ring', 'ringA'); pRoad('ring', 'ringB')
  octx.strokeStyle = pal.frame; octx.lineWidth = 1.5; octx.setLineDash([8, 8]); octx.strokeRect(cm.frame.x, cm.frame.y, cm.frame.w, cm.frame.h); octx.setLineDash([])
  lodCache.set(lod, off); return off
}

const waypointMeta = computed(() => props.waypoints.map((wp, idx) => ({ wp, idx, icon: GTA_ICONS[wp.iconKey] || GTA_ICONS.custom, labelW: Math.min(180, Math.max(66, wp.name.length * 12 + 22)) })))
const segmentKms = computed(() => { const l = props.waypoints, o: string[] = []; for (let i = 0; i < l.length - 1; i++) o.push(haversineKm(l[i], l[i + 1]).toFixed(1)); return o })
const checkedSig = computed(() => props.waypoints.map(w => (w.checkedIn ? '1' : '0')).join(''))
const nextTargetIndex = computed(() => props.waypoints.findIndex(w => !w.checkedIn))
const selectedWaypoint = computed(() => props.waypoints.find(w => w.id === props.selectedWaypointId) || null)
const mapControlsStyle = computed(() => ({ right: `${Math.max(14, insets.value.right - 10)}px`, bottom: `${Math.max(54, insets.value.bottom + 42)}px` }))
const hudBadgeStyle = computed(() => ({ right: `${Math.max(14, insets.value.right - 10)}px`, bottom: `${Math.max(14, insets.value.bottom + 8)}px` }))
const popoverStyle = computed(() => ({ bottom: `${Math.max(24, insets.value.bottom + 14)}px` }))

function segBezier(pts: { x: number; y: number }[], i: number) {
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
  const t = 0.2
  return {
    p1, p2,
    cp1x: p1.x + (p2.x - p0.x) * t, cp1y: p1.y + (p2.y - p0.y) * t,
    cp2x: p2.x - (p3.x - p1.x) * t, cp2y: p2.y - (p3.y - p1.y) * t
  }
}
function traceFixedSpline(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], count: number) {
  if (count < 2) return
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 0; i < count - 1; i++) {
    const s = segBezier(pts, i)
    ctx.bezierCurveTo(s.cp1x, s.cp1y, s.cp2x, s.cp2y, s.p2.x, s.p2.y)
  }
}

function drawFrame() {
  drawRafId = null
  const cv = mapCanvas.value; if (!cv) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = stageW.value, h = stageH.value
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; vigKey = '' }
  const ctx = cachedCtx || (cachedCtx = cv.getContext('2d')); if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const isTac = effectiveMapMode.value === 'tactical', cx = w / 2, cy = h / 2
  const pts: { x: number; y: number }[] = []

  if (isTac) {
    const pal = PAL[props.theme], cm = compiledMap.value, s = cam.s, tx = cam.tx, ty = cam.ty, rad = cam.rot * 0.0174533
    const lod = s >= 1.12 ? 2 : s >= .58 ? 1 : 0, cosR = Math.cos(rad), sinR = Math.sin(rad)
    ctx.fillStyle = cityMap.value.isCoastal ? pal.ocean : pal.bg; ctx.fillRect(0, 0, w, h)
    ctx.save(); ctx.translate(cx + tx, cy + ty); if (rad) ctx.rotate(rad); ctx.scale(s, s); ctx.translate(-cx, -cy)
    const baked = getBakedLayer(cm, props.theme, lod)
    if (baked) ctx.drawImage(baked, cm.worldBox.x, cm.worldBox.y, cm.worldBox.w, cm.worldBox.h)
    const invS = 1 / s, vr = Math.hypot(w, h) * .65 * invS
    const wx0 = Math.floor((cx - tx * invS - vr) / 64) * 64, wx1 = Math.ceil((cx - tx * invS + vr) / 64) * 64
    const wy0 = Math.floor((cy - ty * invS - vr) / 64) * 64, wy1 = Math.ceil((cy - ty * invS + vr) / 64) * 64
    ctx.beginPath()
    for (let x = wx0; x <= wx1; x += 64) { ctx.moveTo(x, wy0); ctx.lineTo(x, wy1) }
    for (let y = wy0; y <= wy1; y += 64) { ctx.moveTo(wx0, y); ctx.lineTo(wx1, y) }
    ctx.strokeStyle = pal.grid; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.stroke(); ctx.restore()

    const vk = `${w}_${h}_${props.theme}`
    if (vigKey !== vk || !vigGrad) { vigGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * .6); vigGrad.addColorStop(0, pal.vig); vigGrad.addColorStop(1, 'rgba(0,0,0,0)'); vigKey = vk }
    ctx.fillStyle = vigGrad; ctx.fillRect(0, 0, w, h)

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    for (const kind in cm.labelsByKind) {
      const list = cm.labelsByKind[kind], [font, fill, stroke, sw] = pal.lbl[kind]
      let styled = false
      for (let i = 0; i < list.length; i++) {
        const l = list[i]; if (l.lod > lod) continue
        const dx = (l.x - cx) * s, dy = (l.y - cy) * s, sx = cx + tx + dx * cosR - dy * sinR, sy = cy + ty + dx * sinR + dy * cosR
        if (sx < -90 || sx > w + 90 || sy < -30 || sy > h + 30) continue
        if (!styled) { ctx.font = font; ctx.strokeStyle = stroke; ctx.lineWidth = sw; ctx.fillStyle = fill; styled = true }
        ctx.strokeText(l.text, sx, sy); ctx.fillText(l.text, sx, sy)
      }
    }
    const b = geoBounds.value
    for (let i = 0; i < props.waypoints.length; i++) {
      const wp = props.waypoints[i]
      const bx = b.ox + (wp.lng - b.cLng) * b.cosLat * b.pxPerDeg, by = b.oy - (wp.lat - b.cLat) * b.pxPerDeg
      const dx = (bx - cx) * s, dy = (by - cy) * s
      pts.push({ x: cx + tx + dx * cosR - dy * sinR, y: cy + ty + dx * sinR + dy * cosR })
    }
  } else {
    ctx.clearRect(0, 0, w, h)
    if (amapInstance && window.AMap && amapReady.value) {
      for (let i = 0; i < props.waypoints.length; i++) {
        const wp = props.waypoints[i]
        if (!isAmapValidCoord(wp.lng, wp.lat)) { pts.push({ x: -9999, y: -9999 }); continue }
        try {
          const px = amapInstance.lngLatToContainer(new window.AMap.LngLat(wp.lng, wp.lat))
          pts.push({ x: Number.isFinite(px?.x) ? px.x : -9999, y: Number.isFinite(px?.y) ? px.y : -9999 })
        } catch {
          pts.push({ x: -9999, y: -9999 })
        }
      }
    }
  }

  // Draw fixed spline route only when routeDrawn is true (after clicking 优化路线)
  const drawCount = isReplaying.value ? Math.min(visibleCount.value, pts.length) : pts.length
  if (props.routeDrawn && drawCount > 1) {
    ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'
    traceFixedSpline(ctx, pts, drawCount)
    ctx.strokeStyle = 'rgba(168,85,247,.22)'; ctx.lineWidth = 13; ctx.setLineDash([]); ctx.stroke()
    ctx.strokeStyle = 'rgba(10,12,15,.88)'; ctx.lineWidth = 10; ctx.stroke()

    const dash = isReplaying.value ? [12, 8] : []
    for (let i = 0; i < drawCount - 1; i++) {
      const s = segBezier(pts, i)
      const aDone = !!props.waypoints[i]?.checkedIn, bDone = !!props.waypoints[i + 1]?.checkedIn
      ctx.beginPath(); ctx.moveTo(s.p1.x, s.p1.y); ctx.bezierCurveTo(s.cp1x, s.cp1y, s.cp2x, s.cp2y, s.p2.x, s.p2.y)
      if (aDone && bDone) {
        ctx.setLineDash([]); ctx.strokeStyle = 'rgba(52,211,153,.28)'; ctx.lineWidth = 13; ctx.stroke()
        const grad = ctx.createLinearGradient(s.p1.x, s.p1.y, s.p2.x, s.p2.y)
        grad.addColorStop(0, '#34D399'); grad.addColorStop(1, '#38BDF8')
        ctx.strokeStyle = grad
      } else if (aDone !== bDone) {
        const grad = ctx.createLinearGradient(s.p1.x, s.p1.y, s.p2.x, s.p2.y)
        grad.addColorStop(0, aDone ? '#34D399' : '#A855F7')
        grad.addColorStop(1, bDone ? '#34D399' : '#A855F7')
        ctx.strokeStyle = grad
      } else {
        ctx.strokeStyle = '#A855F7'
      }
      ctx.setLineDash(dash); ctx.lineWidth = 5.4; ctx.stroke()
    }

    ctx.setLineDash([]); ctx.font = '700 10px SF Mono,Menlo,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const dark = props.theme === 'dark', kms = segmentKms.value
    for (let i = 0; i < drawCount - 1; i++) {
      if (Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y) < 68) continue
      const s = segBezier(pts, i)
      const mx = 0.125 * s.p1.x + 0.375 * s.cp1x + 0.375 * s.cp2x + 0.125 * s.p2.x
      const my = 0.125 * s.p1.y + 0.375 * s.cp1y + 0.375 * s.cp2y + 0.125 * s.p2.y
      const segDone = !!props.waypoints[i]?.checkedIn && !!props.waypoints[i + 1]?.checkedIn
      ctx.beginPath(); ctx.roundRect(mx - 26, my - 11, 52, 20, 10)
      ctx.fillStyle = dark ? 'rgba(13,17,23,.82)' : 'rgba(255,255,255,.88)'; ctx.fill()
      ctx.strokeStyle = segDone ? 'rgba(52,211,153,.55)' : 'rgba(168,85,247,.45)'; ctx.lineWidth = 1; ctx.stroke()
      ctx.fillStyle = segDone ? (dark ? '#6EE7B7' : '#047857') : (dark ? '#E9D5FF' : '#6B21A8')
      ctx.fillText(`${kms[i]}km`, mx, my - .5)
    }
    ctx.restore()
  }

  // Imperatively position blip DOM nodes (bypasses Vue VDOM completely!)
  for (let i = 0; i < pts.length; i++) {
    const el = blipEls[i]
    if (el) el.setAttribute('transform', `translate(${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)})`)
  }

  // Draw directional arrow anchored at start waypoint only when routeDrawn is true
  if (props.routeDrawn && pts.length > 1) {
    const cur = pts[0], nxt = pts[1]
    const dx = nxt.x - cur.x, dy = nxt.y - cur.y
    ctx.save(); ctx.translate(cur.x, cur.y); ctx.rotate(Math.atan2(dy, dx) + Math.PI / 2)
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-24, -48); ctx.arc(0, 0, 54, -Math.PI / 2 - .46, -Math.PI / 2 + .46); ctx.closePath()
    ctx.fillStyle = 'rgba(56,189,248,.24)'; ctx.fill()
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(13, 13); ctx.lineTo(0, 6); ctx.lineTo(-13, 13); ctx.closePath()
    ctx.fillStyle = '#FFF'; ctx.strokeStyle = '#0A0C0F'; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.fill(); ctx.stroke()
    ctx.restore()
  }
  syncHud()
}

const scheduleDraw = () => { if (drawRafId === null) drawRafId = requestAnimationFrame(drawFrame) }
watch([compiledMap, () => props.theme, () => props.routeDrawn, () => props.mapScope, effectiveMapMode, stageW, stageH, waypointMeta, checkedSig, amapReady], scheduleDraw, { flush: 'post' })

function clampPan() {
  const f = compiledMap.value.frame, b = geoBounds.value, cx = stageW.value / 2, cy = stageH.value / 2, s = cam.s
  const safeW = Math.max(220, stageW.value - insets.value.left - insets.value.right), safeH = Math.max(180, stageH.value - insets.value.top - insets.value.bottom)
  const hw = (f.w * s) / 2, hh = (f.h * s) / 2, baseTx = b.ox - cx - (f.x + f.w / 2 - cx) * s, baseTy = b.oy - cy - (f.y + f.h / 2 - cy) * s
  const sx = hw <= safeW / 2 ? Math.max(80, (safeW / 2 - hw) * .5 + 60) : hw - safeW / 2 + 120
  const sy = hh <= safeH / 2 ? Math.max(80, (safeH / 2 - hh) * .5 + 60) : hh - safeH / 2 + 120
  cam.tx = Math.max(baseTx - sx, Math.min(baseTx + sx, cam.tx)); cam.ty = Math.max(baseTy - sy, Math.min(baseTy + sy, cam.ty))
}
function centerTacticalAt(scale: number) {
  stopInertia(); cam.s = scale; cam.rot = 0
  const b = geoBounds.value; cam.tx = (b.ox - stageW.value / 2) * (1 - scale); cam.ty = (b.oy - stageH.value / 2) * (1 - scale)
  clampPan(); scheduleDraw()
}
function projTac(lng: number, lat: number) {
  const b = projBase(lng, lat), cx = stageW.value / 2, cy = stageH.value / 2, dx = (b.x - cx) * cam.s, dy = (b.y - cy) * cam.s
  const r = cam.rot * 0.0174533, c = Math.cos(r), s = Math.sin(r)
  return { x: cx + cam.tx + dx * c - dy * s, y: cy + cam.ty + dx * s + dy * c }
}
function unprojTac(sx: number, sy: number) {
  const b = geoBounds.value, cx = stageW.value / 2, cy = stageH.value / 2, rx = sx - cx - cam.tx, ry = sy - cy - cam.ty
  const r = -cam.rot * 0.0174533, c = Math.cos(r), s = Math.sin(r)
  const bx = cx + (rx * c - ry * s) / cam.s, by = cy + (rx * s + ry * c) / cam.s
  return { lng: +(b.cLng + (bx - b.ox) / (b.cosLat * b.pxPerDeg)).toFixed(5), lat: +(b.cLat - (by - b.oy) / b.pxPerDeg).toFixed(5) }
}

function kickAmap(ms = 360) {
  amapRafUntil = Math.max(amapRafUntil, performance.now() + ms)
  if (amapRafId) return
  const tick = () => { drawFrame(); if (amapLock || performance.now() < amapRafUntil) amapRafId = requestAnimationFrame(tick); else amapRafId = null }
  amapRafId = requestAnimationFrame(tick)
}
const minAmapZoom = computed(() => (props.mapScope === 'province' ? 4 : 10))
let amapLimitSeq = 0
let cachedDistrictBounds: { key: string; bounds: RegionBounds } | null = null

function safeAmapCenter(): [number, number] {
  const validWp = props.waypoints.find(w => isAmapValidCoord(w.lng, w.lat))
  if (validWp) return [validWp.lng, validWp.lat]
  const b = getBaseRegionBounds() || cityMap.value.bounds
  if (isAmapValidCoord(b.centerLng, b.centerLat)) return [b.centerLng, b.centerLat]
  const fb = resolveRegionCenter(props.cityName || '广州', props.mapScope)
  return [fb.lng, fb.lat]
}

function getBaseRegionBounds(): RegionBounds | null {
  const key = `${props.mapScope}:${props.cityName || ''}`
  if (cachedDistrictBounds?.key === key) return cachedDistrictBounds.bounds
  if (props.mapScope === 'province') {
    const pb = getProvinceBounds(props.cityName || '')
    if (pb) return pb
  }
  const cb = cityMap.value.bounds
  return isAmapValidCoord(cb.centerLng, cb.centerLat) ? cb : null
}

function expandBoundsWithWaypoints(b: RegionBounds, padLng: number, padLat: number) {
  let minLng = b.minLng - padLng, maxLng = b.maxLng + padLng, minLat = b.minLat - padLat, maxLat = b.maxLat + padLat
  for (const w of props.waypoints) {
    if (!isAmapValidCoord(w.lng, w.lat)) continue
    if (w.lng - 0.12 < minLng) minLng = w.lng - 0.12
    if (w.lng + 0.12 > maxLng) maxLng = w.lng + 0.12
    if (w.lat - 0.1 < minLat) minLat = w.lat - 0.1
    if (w.lat + 0.1 > maxLat) maxLat = w.lat + 0.1
  }
  return {
    minLng: Math.max(73.2, minLng),
    maxLng: Math.min(135.4, maxLng),
    minLat: Math.max(15.8, minLat),
    maxLat: Math.min(53.8, maxLat)
  }
}

function setAmapLimitBox(b: { minLng: number; maxLng: number; minLat: number; maxLat: number }) {
  if (!amapInstance || !window.AMap) return
  amapInstance.clearLimitBounds?.()
  amapInstance.setLimitBounds?.(new window.AMap.Bounds(new window.AMap.LngLat(b.minLng, b.minLat), new window.AMap.LngLat(b.maxLng, b.maxLat)))
}

function applyAmapLimit(fitIfEmpty = false) {
  if (!amapInstance || !window.AMap || effectiveMapMode.value !== 'amap') return
  const seq = ++amapLimitSeq
  const regionName = props.cityName || ''
  const scope = props.mapScope || 'city'
  const key = `${scope}:${regionName}`
  try {
    const base = getBaseRegionBounds()
    if (base) {
      const hasExact = cachedDistrictBounds?.key === key
      const padLng = hasExact ? 0 : (scope === 'province' ? 0.15 : 0.25)
      const padLat = hasExact ? 0 : (scope === 'province' ? 0.15 : 0.22)
      setAmapLimitBox(expandBoundsWithWaypoints(base, padLng, padLat))
    }
  } catch { /* ignore invalid bounds */ }

  if (!regionName || !props.amapKey.trim() || cachedDistrictBounds?.key === key) return
  import('@/core/services/amap')
    .then(({ getAmapDistrictBounds }) => getAmapDistrictBounds(regionName, scope, props.amapKey, props.amapSecurityCode))
    .then((exact) => {
      if (!exact || seq !== amapLimitSeq || !amapInstance || !window.AMap || effectiveMapMode.value !== 'amap') return
      cachedDistrictBounds = { key, bounds: exact }
      try {
        setAmapLimitBox(expandBoundsWithWaypoints(exact, 0, 0))
        if (fitIfEmpty && !props.waypoints.some(w => isAmapValidCoord(w.lng, w.lat))) {
          amapInstance.setBounds(
            new window.AMap.Bounds(new window.AMap.LngLat(exact.minLng, exact.minLat), new window.AMap.LngLat(exact.maxLng, exact.maxLat)),
            true,
            [Math.round(insets.value.top + 28), Math.round(insets.value.right + 32), Math.round(insets.value.bottom + 36), Math.round(insets.value.left + 32)]
          )
          kickAmap(160)
        }
      } catch { /* ignore */ }
    })
    .catch(() => { /* static fallback bounds already active */ })
}

function fitRouteBounds(animate = true) {
  if (effectiveMapMode.value === 'amap' && amapInstance && window.AMap) {
    try {
      const l = props.waypoints.filter(w => isAmapValidCoord(w.lng, w.lat))
      if (!l.length) {
        const rb = props.mapScope === 'province' ? getBaseRegionBounds() : null
        if (rb) {
          amapInstance.setBounds(
            new window.AMap.Bounds(new window.AMap.LngLat(rb.minLng, rb.minLat), new window.AMap.LngLat(rb.maxLng, rb.maxLat)),
            !animate,
            [Math.round(insets.value.top + 28), Math.round(insets.value.right + 32), Math.round(insets.value.bottom + 36), Math.round(insets.value.left + 32)]
          )
        } else {
          amapInstance.setZoomAndCenter(props.mapScope === 'province' ? 6 : 12, safeAmapCenter(), !animate)
        }
      } else if (l.length === 1) amapInstance.setZoomAndCenter(props.mapScope === 'province' ? 9 : 14, [l[0].lng, l[0].lat], !animate)
      else {
        const xs = l.map(w => w.lng), ys = l.map(w => w.lat)
        amapInstance.setBounds(new window.AMap.Bounds(new window.AMap.LngLat(Math.min(...xs), Math.min(...ys)), new window.AMap.LngLat(Math.max(...xs), Math.max(...ys))), !animate, [Math.round(insets.value.top + 36), Math.round(insets.value.right + 44), Math.round(insets.value.bottom + 52), Math.round(insets.value.left + 44)])
      }
    } catch { /* ignore bounds error */ }
    kickAmap(animate ? 650 : 120); return
  }
  const fit = geoBounds.value.fitScale, b = geoBounds.value, fitTx = (b.ox - stageW.value / 2) * (1 - fit), fitTy = (b.oy - stageH.value / 2) * (1 - fit)
  const atOv = Math.abs(cam.s - fit) < .08 && Math.abs(cam.tx - fitTx) < 28 && Math.abs(cam.ty - fitTy) < 28
  centerTacticalAt(atOv ? Math.max(.85, fit * 1.8) : fit)
}
const zoomIn = () => effectiveMapMode.value === 'amap' && amapInstance ? (amapInstance.setZoom(Math.min(18, amapInstance.getZoom() + 1.15), false), kickAmap(480)) : zoomAt(geoBounds.value.ox, geoBounds.value.oy, 1.35)
const zoomOut = () => effectiveMapMode.value === 'amap' && amapInstance ? (amapInstance.setZoom(Math.max(minAmapZoom.value, amapInstance.getZoom() - 1.15), false), kickAmap(480)) : zoomAt(geoBounds.value.ox, geoBounds.value.oy, 1 / 1.35)
const resetRotation = () => { haptic(10); if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.setRotation?.(0, false); kickAmap(420) } else { cam.rot = 0; scheduleDraw() } }
function focusWaypoint(id: string) {
  const wp = props.waypoints.find(w => w.id === id); if (!wp) return
  if (effectiveMapMode.value === 'amap' && amapInstance) {
    if (isAmapValidCoord(wp.lng, wp.lat)) {
      try { amapInstance.setZoomAndCenter(Math.max(amapInstance.getZoom(), 14), [wp.lng, wp.lat], false) } catch { /* ignore */ }
      kickAmap(600)
    }
    return
  }
  stopInertia(); if (cam.s < .72) cam.s = .72
  const pt = projTac(wp.lng, wp.lat); cam.tx += geoBounds.value.ox - pt.x; cam.ty += geoBounds.value.oy - pt.y; clampPan(); scheduleDraw()
}
defineExpose({ zoomIn, zoomOut, fitRouteBounds, resetRotation, focusWaypoint })

async function initAmap() {
  if (effectiveMapMode.value !== 'amap' || !props.amapKey.trim() || !amapContainer.value) return
  const seq = ++amapInitSeq
  if (amapRafId !== null) { cancelAnimationFrame(amapRafId); amapRafId = null }
  amapLock = false; amapError.value = ''
  const sig = `${props.amapKey.trim()}|${props.amapSecurityCode.trim()}`
  if (amapInstance && amapSig && amapSig !== sig) { amapInstance.destroy(); amapInstance = null; amapReady.value = false }
  try {
    const { loadAmapSdk } = await import('@/core/services/amap')
    const AMap = await loadAmapSdk(props.amapKey, props.amapSecurityCode)
    if (seq !== amapInitSeq || !amapContainer.value || effectiveMapMode.value !== 'amap') return
    amapSig = sig
    const center = safeAmapCenter()
    const style = props.theme === 'dark' ? 'amap://styles/dark' : 'amap://styles/normal', features = props.theme === 'dark' ? ['bg', 'road', 'building'] : ['bg', 'road', 'building', 'point']
    if (!amapInstance) {
      amapInstance = new AMap.Map(amapContainer.value, { zoom: props.mapScope === 'province' ? 6 : 12.5, zooms: [4, 18], center, mapStyle: style, features, showLabel: true, buildingAnimation: false, viewMode: '2D', rotateEnable: true, touchZoom: true, touchZoomCenter: 0, dragEnable: true, doubleClickZoom: true, animateEnable: true })
      const onS = () => { amapLock = true; kickAmap(500) }, onM = () => { scheduleDraw(); kickAmap(220) }, onE = () => { amapLock = false; kickAmap(180) }
      ;['movestart', 'zoomstart'].forEach(e => amapInstance.on(e, onS))
      ;['mapmove', 'zoomchange', 'dragging', 'rotatechange', 'resize'].forEach(e => amapInstance.on(e, onM))
      ;['moveend', 'zoomend', 'dragend'].forEach(e => amapInstance.on(e, onE))
      amapInstance.on('complete', () => { amapReady.value = true; applyAmapLimit(true); fitRouteBounds(false) })
      amapReady.value = true
    } else { amapInstance.setMapStyle(style); amapInstance.setFeatures?.(features); amapInstance.resize?.(); amapReady.value = true; applyAmapLimit(true); fitRouteBounds(false) }
  } catch (err: any) {
    amapReady.value = false
    amapFailed.value = true
    amapError.value = err?.message || '高德底图加载失败，已自动降级为离线模拟地图'
    centerTacticalAt(geoBounds.value.fitScale)
  }
}

watch(() => [props.mapMode, props.amapKey, props.amapSecurityCode, props.cityName], () => { amapFailed.value = false; amapError.value = '' })
watch(() => [effectiveMapMode.value, props.theme, props.amapKey, props.amapSecurityCode], () => { effectiveMapMode.value === 'amap' ? initAmap() : centerTacticalAt(geoBounds.value.fitScale) }, { flush: 'post' })
watch(() => [props.cityName, props.mapScope, props.cityCenter?.lng, props.cityCenter?.lat], () => { effectiveMapMode.value === 'amap' && amapReady.value ? (applyAmapLimit(true), fitRouteBounds(true)) : effectiveMapMode.value === 'tactical' && centerTacticalAt(geoBounds.value.fitScale) })
watch(() => props.waypoints.map(w => `${w.id}:${w.lng}:${w.lat}`).join('|'), (n, p) => {
  const chg = !p || n.split('|')[0] !== p.split('|')[0]
  if (effectiveMapMode.value === 'amap' && amapReady.value) { applyAmapLimit(); scheduleDraw(); if (chg || props.waypoints.length === 1) fitRouteBounds(true) }
  else if (effectiveMapMode.value === 'tactical' && chg) centerTacticalAt(geoBounds.value.fitScale)
})

const clampScale = (s: number) => Math.max(.36, Math.min(4.8, s))
function zoomAt(ax: number, ay: number, factor: number) {
  const cx = stageW.value / 2, cy = stageH.value / 2, ns = clampScale(cam.s * factor), r = ns / cam.s
  cam.tx = (ax - cx) - (ax - cx - cam.tx) * r; cam.ty = (ay - cy) - (ay - cy - cam.ty) * r; cam.s = ns; clampPan(); scheduleDraw()
}
function stopInertia() { if (inertiaRafId) { cancelAnimationFrame(inertiaRafId); inertiaRafId = null } }
function startInertia(vx: number, vy: number) {
  stopInertia()
  const step = () => { vx *= .92; vy *= .92; if (Math.hypot(vx, vy) < .25) { inertiaRafId = null; return } cam.tx += vx; cam.ty += vy; clampPan(); drawFrame(); inertiaRafId = requestAnimationFrame(step) }
  inertiaRafId = requestAnimationFrame(step)
}

let lpTimer: number | null = null
const clearLP = () => { if (lpTimer !== null) { clearTimeout(lpTimer); lpTimer = null } }
const refreshRect = () => { if (stageRef.value) { const r = stageRef.value.getBoundingClientRect(); stageRect = { left: r.left, top: r.top } } }
async function triggerPoint(cx: number, cy: number, isPick: boolean) {
  if (!stageRef.value || (!isPick && props.pickingLabel)) return
  refreshRect()
  const sx = cx - stageRect.left, sy = cy - stageRect.top
  haptic(isPick ? [14, 24] : [16, 30, 12]); dropPinRipple.value = { x: sx, y: sy }; setTimeout(() => { dropPinRipple.value = null }, 680)
  const pt = effectiveMapMode.value === 'amap' && amapInstance && window.AMap
    ? (() => { try { const g = amapInstance.containerToLngLat(new window.AMap.Pixel(sx, sy)); return g && Number.isFinite(g.lng) && Number.isFinite(g.lat) ? { lng: +g.lng.toFixed(5), lat: +g.lat.toFixed(5) } : null } catch { return null } })()
    : unprojTac(sx, sy)
  if (!pt) return
  const { lng, lat } = pt
  const geo = effectiveMapMode.value === 'amap' && props.amapKey ? await (await import('@/core/services/amap')).reverseGeocodeAmap(lng, lat, props.amapKey, props.amapSecurityCode).catch(() => null) : null
  if (isPick) emit('pick-coord', { lng, lat, address: geo?.address || geo?.name })
  else emit('drop-pin', { lng, lat, name: geo?.name, address: geo?.address })
}

let bTimer: number | null = null, bFired = false, bStart = { x: 0, y: 0 }
const clearBlipLP = () => { if (bTimer !== null) { clearTimeout(bTimer); bTimer = null } }
function onBlipTouchStart(e: TouchEvent, id: string) { if (props.pickingLabel || e.touches.length !== 1) return clearBlipLP(); clearLP(); bFired = false; bStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }; bTimer = window.setTimeout(() => { bFired = true; haptic(18); emit('open-icon-picker', id) }, 460) }
const onBlipTouchMove = (e: TouchEvent) => { if (bTimer && e.touches.length === 1 && Math.hypot(e.touches[0].clientX - bStart.x, e.touches[0].clientY - bStart.y) > 10) clearBlipLP() }
const onBlipClick = (id: string) => { if (props.pickingLabel) return; if (bFired) { bFired = false; return } emit('select-waypoint', id) }

function onWheel(e: WheelEvent) {
  if (effectiveMapMode.value === 'amap') return kickAmap(320)
  stopInertia(); zoomAt(e.clientX - stageRect.left, e.clientY - stageRect.top, e.deltaY < 0 ? 1.14 : 1 / 1.14)
}
function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return
  refreshRect()
  const onBlip = !!(e.target as HTMLElement | null)?.closest('.blip-node')
  if (!onBlip && !props.pickingLabel) { clearLP(); lpTimer = window.setTimeout(() => triggerPoint(e.clientX, e.clientY, false), 560) }
  const tac = effectiveMapMode.value === 'tactical' && (!onBlip || !!props.pickingLabel)
  if (tac) stopInertia()
  let lx = e.clientX, ly = e.clientY, vx = 0, vy = 0
  const mv = (ev: MouseEvent) => {
    if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) clearLP()
    if (!tac) return
    const dx = ev.clientX - lx, dy = ev.clientY - ly
    cam.tx += dx; cam.ty += dy; clampPan(); scheduleDraw(); vx = dx; vy = dy; lx = ev.clientX; ly = ev.clientY
  }
  const up = (ev: MouseEvent) => {
    clearLP(); window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up)
    if (props.pickingLabel && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) <= 5) { triggerPoint(ev.clientX, ev.clientY, true); return }
    if (tac && Math.hypot(vx, vy) > 2) startInertia(vx, vy)
  }
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
}

let lastTap = { t: 0, x: 0, y: 0 }, dblArmed = false, ofZoom = false, ofY = 0, ofAnc = { x: 0, y: 0 }, ofZ = 12.5, ofS = 1
let twoTap = false, twoT0 = 0, twoPos: number[] | null = null, dragOn = false, dragL = { x: 0, y: 0 }, dragV = { vx: 0, vy: 0 }, tStart = { x: 0, y: 0 }
let pinch: { mx: number; my: number; d: number; a: number; a0: number; rot: boolean } | null = null
const tMetrics = (t0: Touch, t1: Touch) => {
  const x0 = t0.clientX - stageRect.left, y0 = t0.clientY - stageRect.top, x1 = t1.clientX - stageRect.left, y1 = t1.clientY - stageRect.top
  return { mx: (x0 + x1) / 2, my: (y0 + y1) / 2, d: Math.max(1, Math.hypot(x1 - x0, y1 - y0)), a: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI }
}

function onTouchStart(e: TouchEvent) {
  clearLP(); stopInertia(); refreshRect()
  const onBlip = !!(e.target as HTMLElement | null)?.closest('.blip-node'), now = performance.now()
  if (e.touches.length === 1) {
    const t = e.touches[0]
    tStart = { x: t.clientX, y: t.clientY }; dragL = { ...tStart }; dragV = { vx: 0, vy: 0 }; twoTap = false; pinch = null
    if (!props.pickingLabel && !onBlip && now - lastTap.t < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 38) {
      dblArmed = true; ofZoom = false; ofY = t.clientY; ofAnc = { x: t.clientX - stageRect.left, y: t.clientY - stageRect.top }
      ofZ = amapInstance ? amapInstance.getZoom() : 12.5; ofS = cam.s; return
    }
    dblArmed = false; ofZoom = false
    if (!onBlip && !props.pickingLabel) lpTimer = window.setTimeout(() => { dragOn = false; triggerPoint(t.clientX, t.clientY, false) }, 520)
    if (effectiveMapMode.value === 'tactical' && (!onBlip || props.pickingLabel)) dragOn = true
    else if (effectiveMapMode.value === 'amap') { amapLock = true; kickAmap(400) }
  } else if (e.touches.length === 2) {
    dblArmed = false; ofZoom = false; oneFingerZoomHud.value = null; dragOn = false
    const [t0, t1] = [e.touches[0], e.touches[1]]
    twoTap = true; twoT0 = now; twoPos = [t0.clientX, t0.clientY, t1.clientX, t1.clientY]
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
      if (!ofZoom && Math.abs(dy) > 8) { ofZoom = true; if (effectiveMapMode.value === 'amap' && amapInstance) amapInstance.setStatus({ dragEnable: false }) }
      if (ofZoom) {
        e.preventDefault(); e.stopPropagation(); oneFingerZoomHud.value = { x: ofAnc.x, y: Math.max(48, ofAnc.y - 44) }
        if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.setZoom(Math.max(minAmapZoom.value, Math.min(18, ofZ + dy * .016)), true); scheduleDraw() }
        else zoomAt(ofAnc.x, ofAnc.y, clampScale(ofS * Math.pow(1.0075, dy)) / cam.s)
      }
      return
    }
    if (effectiveMapMode.value === 'tactical' && dragOn) {
      e.preventDefault(); const dx = t.clientX - dragL.x, dy = t.clientY - dragL.y
      cam.tx += dx; cam.ty += dy; clampPan(); scheduleDraw(); dragV = { vx: dx, vy: dy }; dragL = { x: t.clientX, y: t.clientY }
    } else if (effectiveMapMode.value === 'amap') scheduleDraw()
  } else if (e.touches.length === 2) {
    const [t0, t1] = [e.touches[0], e.touches[1]]
    if (twoTap && twoPos && (Math.hypot(t0.clientX - twoPos[0], t0.clientY - twoPos[1]) > 14 || Math.hypot(t1.clientX - twoPos[2], t1.clientY - twoPos[3]) > 14)) twoTap = false
    if (effectiveMapMode.value === 'tactical' && pinch) {
      e.preventDefault(); const m = tMetrics(t0, t1)
      cam.tx += m.mx - pinch.mx; cam.ty += m.my - pinch.my; zoomAt(m.mx, m.my, m.d / pinch.d)
      const wrap = (v: number) => (v > 180 ? v - 360 : v < -180 ? v + 360 : v)
      if (!pinch.rot && Math.abs(wrap(m.a - pinch.a0)) > 8) pinch.rot = true
      if (pinch.rot) { cam.rot = +((cam.rot + wrap(m.a - pinch.a)) % 360).toFixed(1); scheduleDraw() }
      pinch.mx = m.mx; pinch.my = m.my; pinch.d = m.d; pinch.a = m.a
    } else if (effectiveMapMode.value === 'amap') scheduleDraw()
  }
}
function onTouchEnd(e: TouchEvent) {
  clearLP(); const now = performance.now()
  if (dblArmed && !e.touches.length) {
    if (ofZoom) { ofZoom = false; oneFingerZoomHud.value = null; if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.setStatus({ dragEnable: true }); kickAmap(240) } }
    else { haptic(10); if (effectiveMapMode.value === 'amap' && amapInstance && window.AMap) { amapInstance.setZoomAndCenter(Math.min(18, amapInstance.getZoom() + 1.2), amapInstance.containerToLngLat(new window.AMap.Pixel(ofAnc.x, ofAnc.y)), false); kickAmap(520) } else zoomAt(ofAnc.x, ofAnc.y, 1.45) }
    dblArmed = false; lastTap = { t: 0, x: 0, y: 0 }; return
  }
  if (twoTap && !e.touches.length) { twoTap = false; if (now - twoT0 < 260) { haptic(10); zoomOut() } }
  if (!e.touches.length) {
    if (props.pickingLabel && e.changedTouches.length === 1 && Math.hypot(e.changedTouches[0].clientX - tStart.x, e.changedTouches[0].clientY - tStart.y) <= 8) {
      pinch = null; amapLock = false; dragOn = false; triggerPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY, true); return
    }
    if (e.changedTouches.length === 1 && Math.hypot(e.changedTouches[0].clientX - tStart.x, e.changedTouches[0].clientY - tStart.y) < 12) lastTap = { t: now, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY }
    pinch = null; amapLock = false
    if (effectiveMapMode.value === 'tactical' && dragOn) { dragOn = false; if (Math.hypot(dragV.vx, dragV.vy) > 2.2) startInertia(dragV.vx, dragV.vy) }
    else if (effectiveMapMode.value === 'amap') kickAmap(260)
  }
}

onMounted(() => {
  if (stageRef.value) {
    const r = stageRef.value.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) { stageW.value = Math.round(r.width); stageH.value = Math.round(r.height); stageRect = { left: r.left, top: r.top } }
    resizeObserver = new ResizeObserver(([en]) => {
      if (!en) return
      const w = Math.round(en.contentRect.width), h = Math.round(en.contentRect.height)
      if (w > 0 && h > 0) { stageW.value = w; stageH.value = h; refreshRect(); if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.resize?.(); scheduleDraw() } }
    })
    resizeObserver.observe(stageRef.value)
  }
  if (effectiveMapMode.value === 'tactical') centerTacticalAt(geoBounds.value.fitScale)
  runLightUp(); scheduleDraw()
  if (effectiveMapMode.value === 'amap') initAmap()
})
onBeforeUnmount(() => {
  clearLP(); clearBlipLP(); stopInertia(); replayTimers.forEach(clearTimeout)
  if (drawRafId !== null) cancelAnimationFrame(drawRafId)
  if (amapRafId !== null) cancelAnimationFrame(amapRafId)
  lodCache.clear(); vigGrad = null; cachedCtx = null; resizeObserver?.disconnect(); amapInstance?.destroy()
})
</script>

<style scoped>
.map-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;touch-action:none;-webkit-user-select:none;background:#0C1118;contain:layout style paint}
.map-stage.picking{cursor:crosshair}
.map-stage.light{background:#E8EDF3}
.map-stage.dark.coastal{background:#071320}
.map-stage.light.coastal{background:#B8DCF2}
.picking-banner{position:absolute;top:86px;left:50%;transform:translateX(-50%);z-index:26;display:inline-flex;align-items:center;gap:10px;padding:8px 12px 8px 16px;border-radius:999px;font-size:12.5px;font-weight:700;color:var(--text-primary);border:1px solid rgba(168,85,247,.55);max-width:calc(100% - 28px)}
.sm-pick-cancel{padding:4px 10px;font-size:11.5px}
.amap-layer,.amap-tactical-veil,.tactical-canvas,.route-overlay-svg{position:absolute;inset:0;width:100%;height:100%}
.amap-layer,.tactical-canvas{z-index:1;display:block;pointer-events:none}
.amap-layer{pointer-events:auto}
.map-stage.dark .amap-layer{filter:grayscale(.42) contrast(1.24) brightness(.84) saturate(.78) hue-rotate(8deg)}
.map-stage.light .amap-layer{filter:saturate(.82) contrast(1.06)}
.amap-tactical-veil{z-index:1;pointer-events:none;background-image:linear-gradient(to right,rgba(148,163,184,.045) 1px,transparent 1px),linear-gradient(to bottom,rgba(148,163,184,.045) 1px,transparent 1px),radial-gradient(circle at 50% 50%,rgba(168,85,247,.06) 0%,rgba(7,12,20,.36) 100%);background-size:64px 64px,64px 64px,100% 100%}
.map-stage.light .amap-tactical-veil{background-image:linear-gradient(to right,rgba(15,23,42,.03) 1px,transparent 1px),linear-gradient(to bottom,rgba(15,23,42,.03) 1px,transparent 1px),radial-gradient(circle at 50% 50%,rgba(168,85,247,.03) 0%,rgba(15,23,42,.08) 100%)}
.route-overlay-svg{z-index:2;pointer-events:none}
.blip-node{pointer-events:auto;cursor:pointer;opacity:0;transition:opacity .48s cubic-bezier(.22,1,.36,1)}
.blip-node.visible{opacity:1}
.pulse-circle{transform-box:fill-box;transform-origin:center;animation:pulse-ring 1.9s cubic-bezier(.22,1,.36,1) infinite}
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
