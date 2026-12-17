<template>
  <div
    ref="stageRef"
    class="map-stage"
    :class="[theme, { coastal: effectiveMapMode === 'tactical' && cityMap.isCoastal }]"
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
        :key="m.wp.id"
        :ref="el => setBlipEl(m.wp.id, el as SVGGElement | null)"
        class="blip-node"
        :aria-label="m.wp.name" role="button" :tabindex="idx < visibleCount && blipsReady ? 0 : -1"
        @keydown.enter.prevent="onBlipClick(m.wp.id)" @keydown.space.prevent="onBlipClick(m.wp.id)"
        :class="{ checked: m.wp.checkedIn, selected: selectedWaypointId === m.wp.id, visible: idx < visibleCount && blipsReady }"
        @click.stop="onBlipClick(m.wp.id)"
        @dblclick.stop="$emit('toggle-checkin', m.wp.id)"
        @touchstart="onBlipTouchStart($event, m.wp.id)"
        @touchmove="onBlipTouchMove"
        @touchend="clearBlipLP"
        @touchcancel="clearBlipLP"
      >
        <title>{{ m.wp.name }}</title>
        <g class="marker">
          <circle v-if="idx === nextTargetIndex" r="30" fill="none" stroke="var(--pulse-color,var(--gta-next,#FBBF24))" stroke-opacity="0.38" stroke-width="1.5" class="pulse-circle pulse-outer" />
          <circle v-if="idx === nextTargetIndex" r="25" fill="none" stroke="var(--pulse-color,var(--gta-next,#FBBF24))" stroke-width="2.2" class="pulse-circle" />
          <circle r="22" fill="#111218" stroke="#111218" stroke-width="4" />
          <circle r="21" :fill="idx === nextTargetIndex ? 'var(--pin-color,#9266ef)' : '#15161b'" stroke-width="2.6" :stroke="m.wp.checkedIn ? '#51e6a6' : idx === nextTargetIndex ? 'var(--pulse-color,var(--gta-next,#FBBF24))' : '#fcfcff'" />
          <g transform="translate(-17,-17) scale(.775)" :style="{ color: m.wp.checkedIn ? '#51e6a6' : '#fff' }" v-html="m.icon.svgBody" />
          <g transform="translate(-17,-17)">
            <circle r="10" :fill="m.wp.checkedIn ? '#51e6a6' : idx === nextTargetIndex ? 'var(--pulse-color,var(--gta-next,#FBBF24))' : 'var(--pulse-color,#c4a4ff)'" stroke="#111218" stroke-width="2" />
            <text y="4" text-anchor="middle" font-size="11.5" font-weight="850" fill="#16141b">{{ idx+1 }}</text>
          </g>
          <path v-if="m.wp.checkedIn" d="M12 17l4 4 8-9" stroke="#51e6a6" stroke-width="3" fill="none" />
        </g>
        <g class="marker-label" transform="translate(0,38)">
          <rect :x="-m.labelW/2" y="-12" :width="m.labelW" height="24" rx="8" fill="#101116" fill-opacity=".92"/>
          <text text-anchor="middle" y="4" font-size="12" font-weight="600" fill="white">{{ m.label }}</text>
        </g>
      </g>
    </svg>

    <transition name="fade">
      <div v-if="oneFingerZoomHud" class="one-finger-zoom-hud liquid-glass-elevated mono" :style="{ left: `${oneFingerZoomHud.x}px`, top: `${oneFingerZoomHud.y}px` }">{{ zoomDisplayText }}</div>
    </transition>

    <div class="map-controls" :style="mapControlsStyle" @mousedown.stop @touchstart.stop @dblclick.stop>
      <button class="map-ctrl-btn liquid-glass compass" title="重置正北方向" @click="resetRotation">
        <svg width="30" height="38" viewBox="0 0 30 38" :style="{ transform: 'rotate(' + (-rotHud) + 'deg)' }">
          <text x="15" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">N</text>
          <path fill="#ff636d" d="M15 13 8 29l7-4 7 4z"/><path fill="currentColor" d="m8 31 7-4 7 4-7 4z"/>
        </svg>
      </button>
      <button class="map-ctrl-btn liquid-glass" title="切换深浅主题" @click="$emit('toggle-theme')"><Glyph name="layers" :size="20" /></button>
      <div class="ctrl-group liquid-glass">
        <button class="ctrl-item" title="放大" @click="zoomIn"><Glyph name="plus" :size="21" /></button>
        <div class="ctrl-divider" />
        <button class="ctrl-item" title="缩小" @click="zoomOut"><Glyph name="minus" :size="21" /></button>
      </div>
      <button class="map-ctrl-btn liquid-glass" title="全览路线" @click="fitRouteBounds(true)"><Glyph name="focus" :size="21" /></button>
    </div>

    <div class="map-hud-badge liquid-glass" :style="hudBadgeStyle" @mousedown.stop @touchstart.stop>
      <span class="status-dot" :class="{ online: effectiveMapMode === 'amap' && amapReady }" />
      <span class="mono"><template v-if="props.mapScope === 'province'"> (省级)</template> {{ effectiveMapMode === 'amap' ? (theme === 'dark' ? 'AMAP 深色地图' : 'AMAP 浅色地图') : '离线地图' }} · {{ zoomDisplayText }}</span>
      <span v-if="props.mapMode === 'amap' && amapError" class="err-hint">· {{ amapError }}</span>
    </div>

    <div v-if="!waypoints.length" class="empty-map-hint liquid-glass" :style="popoverStyle">
      <span>{{ cityMap.cityName }}空白画布 · 输入地点名回车快加，或导入 Markdown 路书</span>
    </div>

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
          <button class="close-x" title="删除地点" @click="$emit('remove-waypoint',selectedWaypoint)"><Glyph name="trash" :size="16" /></button>
          <button class="close-x" title="关闭地点详情" @click="$emit('select-waypoint', null)">✕</button>
        </div>
        <div class="pop-actions">
          <button class="liquid-pill" :class="selectedWaypoint.checkedIn ? 'success' : 'primary'" @click="$emit('toggle-checkin', selectedWaypoint.id)">
            {{ selectedWaypoint.checkedIn ? `✓ 已打卡 (${selectedWaypoint.checkedInAt || '刚刚'})` : '抵达打卡' }}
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
import Glyph from '@/components/Glyph.vue'
import { stamps, coast } from '@/core/support'
import { displayIcon } from '@/assets/gta-icons/icons'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { isAmapValidCoord, isLosSantosCity } from '@/core/amapGuard'
import type { CityVectorMap } from '@/core/cityMapData'
import { getProvinceBounds, resolveRegionCenter, type RegionBounds } from '@/core/cityPresets'
import { haversineKm } from '@/core/geo'
import type { MapScope, Waypoint } from '@/core/types'

export interface SafeInsets { top?: number; right?: number; bottom?: number; left?: number }

const props = withDefaults(defineProps<{
  waypoints: Waypoint[]; ghostWaypoints?: Waypoint[]; selectedWaypointId: string | null; theme: 'dark' | 'light'; mapMode: 'tactical' | 'amap'
  amapKey: string; amapSecurityCode: string; amapServiceHost?: string; replayTick: number; cityName?: string; mapScope?: MapScope; routeDrawn?: boolean
  cityCenter?: { lng: number; lat: number }; safeInsets?: SafeInsets
}>(), { ghostWaypoints: () => [], amapServiceHost: '', cityName: '洛圣都', mapScope: 'city', routeDrawn: false, safeInsets: () => ({ top: 80, right: 24, bottom: 24, left: 24 }) })

const emit = defineEmits<{
  (e: 'toggle-theme'): void
  (e: 'dismiss-ghost'): void
  (e: 'remove-waypoint', wp: Waypoint): void
  (e: 'select-waypoint', id: string | null): void; (e: 'toggle-checkin', id: string): void
  (e: 'open-icon-picker', id: string): void; (e: 'edit-waypoint', id: string): void
}>()

const stageRef = ref<HTMLElement | null>(null), mapCanvas = ref<HTMLCanvasElement | null>(null), amapContainer = ref<HTMLElement | null>(null)
const stageW = ref(1000), stageH = ref(680)
let stageRect = { left: 0, top: 0 }, resizeObserver: ResizeObserver | null = null, cachedCtx: CanvasRenderingContext2D | null = null
const blips = new Map<string, {el:SVGGElement; transform:string}>()
function setBlipEl(id:string, el:SVGGElement | null) {
  if (!el) blips.delete(id)
  else if (blips.get(id)?.el !== el) blips.set(id, {el,transform:''})
}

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

const oneFingerZoomHud = ref<{ x: number; y: number } | null>(null)
const visibleCount = ref(props.waypoints.length), isReplaying = ref(false)
let replayTimers: number[] = []
const haptic = (p: number | number[] = 12) => { try { navigator?.vibrate?.(p) } catch {} }

function syncHud() {
  if (effectiveMapMode.value === 'amap' && amapInstance) {
    const z = amapInstance.getZoom?.(), r = amapInstance.getRotation?.()
    if (typeof z === 'number' && !Number.isNaN(z)) { const t = `Z${z.toFixed(1)}`; if (zoomDisplayText.value !== t) zoomDisplayText.value = t }
    if (typeof r === 'number' && !Number.isNaN(r) && Math.abs(rotHud.value - r) > .3) rotHud.value = +r.toFixed(1)
  } else {
    const t = `${(cam.s / geoBounds.value.fitScale).toFixed(1)}×`
    if (zoomDisplayText.value !== t) zoomDisplayText.value = t
    if (Math.abs(rotHud.value - cam.rot) > .3) rotHud.value = +cam.rot.toFixed(1)
  }
}

function runLightUp() {
  replayTimers.forEach(clearTimeout); replayTimers = []
  if (!props.waypoints.length) { visibleCount.value = 0; isReplaying.value = false; scheduleDraw(); return }
  visibleCount.value = 0; isReplaying.value = true; scheduleDraw()
  const stepMs = 450, startDelay = 100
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
watch(() => props.waypoints.map(w => w.id).join('|'), () => {
  replayTimers.forEach(clearTimeout)
  visibleCount.value = props.waypoints.length
  isReplaying.value = false
  scheduleDraw()
})
watch(() => props.replayTick, () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  runLightUp()
})

const geoBounds = computed(() => {
  const list = props.waypoints, cb = cityMap.value.bounds
  const xs = list.length ? list.map(w => w.lng) : [cb.centerLng], ys = list.length ? list.map(w => w.lat) : [cb.centerLat]
  const cLng = (Math.min(...xs) + Math.max(...xs)) / 2, cLat = (Math.min(...ys) + Math.max(...ys)) / 2, cosLat = Math.cos(cLat * 0.0174533)
  const spX = Math.max((Math.max(...xs) - Math.min(...xs)) * cosLat, .028), spY = Math.max(Math.max(...ys) - Math.min(...ys), .024)
  const sW = Math.max(90, stageW.value - insets.value.left - insets.value.right - (stageW.value < 860 || stageH.value <= 540 ? 82 : 152)), sH = Math.max(65, stageH.value - insets.value.top - insets.value.bottom - (stageW.value < 860 || stageH.value <= 540 ? 50 : 94))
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
    const key = ['block','block-tall','park','water'].includes(poly.kind) ? poly.kind + '_' + lod : poly.kind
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
  return { polyPaths, roadPaths, labelsByKind, frame, worldBox, paint:cm.paint }
})

function palette(dark: boolean) {
  const ink = dark ? '#11141b' : '#c4cad6'
  const text = dark ? '#b4bac7' : '#596574'
  const ocean = dark ? '#101f29' : '#adcede'
  const lbl: Record<string, [string,string]> = {
    district: ['600 13px system-ui',text], road:['500 11px system-ui',text],
    water:['italic 600 11px system-ui',dark ? '#86bed5' : '#03628e'],
    park:['600 11px system-ui',dark ? '#77c8a6' : '#056647'],
    poi:['600 11px system-ui',dark ? '#d6c1f9' : '#6042ac']
  }
  const fills: Record<string,string> = dark ? {
    land:'#24272f', beach:'#645c50', 'terrain-low':'#30353f', 'terrain-mid':'#373e49', 'terrain-high':'#434952',
    park:'#244037', water:ocean, block:'#343842', 'block-tall':'#424854'
  } : {
    land:'#f5f5f7', beach:'#fce1ba', 'terrain-low':'#e2e5ea', 'terrain-mid':'#d6dae2', 'terrain-high':'#c7ced6',
    park:'#cce7cf', water:ocean, block:'#e2e5eb', 'block-tall':'#ced6df'
  }
  return {ocean,ink,lbl,fills, bg:dark ? '#24272f' : '#f5f5f7', grid:dark ? '#ffffff0e' : '#0f172a10',
    halo:dark ? '#181920cc' : '#ffffffde', street:dark ? '#505461' : '#b4bfce', road:dark ? '#838896' : '#ffffff'}
}
const PAL = {dark:palette(true), light:palette(false)}

let cache: { key: unknown; theme: string; canvas: HTMLCanvasElement } | undefined

function getBakedLayer(cm: typeof compiledMap.value, theme: 'dark' | 'light'): HTMLCanvasElement | null {
  const key = cm.paint ?? cm
  if (cache?.key === key && cache.theme === theme) return cache.canvas
  cache = undefined
  if (cm.paint) {
    const off = document.createElement('canvas')
    off.width = 2700; off.height = 2250
    const ctx = off.getContext('2d')
    if (!ctx) return null
    ctx.scale(1.5,1.5)
    cm.paint(ctx, theme === 'dark')
    cache = {key,theme,canvas:off}
    return off
  }
  if (!cm.roadPaths.size && !cm.polyPaths.size) return null
  const box = cm.worldBox, bs = Math.min(2, 2048 / Math.max(box.w, box.h, 1))
  const off = document.createElement('canvas'); off.width = Math.max(1, Math.ceil(box.w * bs)); off.height = Math.max(1, Math.ceil(box.h * bs))
  const octx = off.getContext('2d'); if (!octx) return null
  const pal = PAL[theme]
  octx.setTransform(bs, 0, 0, bs, -box.x * bs, -box.y * bs)
  for (const [kind,fill] of Object.entries(pal.fills)) {
    octx.fillStyle = fill
    for (const key of [kind,kind+'_0',kind+'_1',kind+'_2']) {
      const path = cm.polyPaths.get(key)
      if (path) octx.fill(path)
    }
  }
  octx.lineCap = octx.lineJoin = 'round'
  function road(key:string, color:string, width:number) {
    const path = cm.roadPaths.get(key)
    if (!path || !octx) return
    octx.strokeStyle = color
    octx.lineWidth = width
    octx.stroke(path)
  }
  road('alley',pal.street,1.7)
  road('street',pal.street,2.6)
  road('arterial',pal.ink,6)
  road('arterial',pal.road,3)
  road('ring',pal.ink,9)
  road('ring',pal.road,4)
  cache = {key,theme,canvas:off}
  return off
}

const waypointMeta = computed(() => props.waypoints.map(wp => {
  const name = wp.id.startsWith('wp_ls_') ? wp.name.split(/[（(]| & /)[0].trim() || wp.name : wp.name
  const label = name.length > 12 ? Array.from(name).slice(0,11).join('') + '…' : name
  return { wp, icon: displayIcon(wp.iconKey, stamps.value), label, labelW: label.length * 12 + 20 }
}))
const segmentKms = computed(() => props.waypoints.slice(1).map((wp,i) => haversineKm(props.waypoints[i],wp).toFixed(1)))
const checkedSig = computed(() => props.waypoints.map(w => +w.checkedIn).join(''))
const nextTargetIndex = computed(() => props.waypoints.findIndex(w => !w.checkedIn))
const selectedWaypoint = computed(() => props.waypoints.find(w => w.id === props.selectedWaypointId))
const mapControlsStyle = computed(() => {
  const compact = stageW.value < 860 || stageH.value <= 540
  return {
    right: compact ? '10px' : Math.max(22,insets.value.right - 34)+'px',
    bottom: insets.value.bottom + (stageW.value < 700 && selectedWaypoint.value ? 146 : compact ? 12 : -6) + 'px'
  }
})
const hudBadgeStyle = computed(() => ({ left: insets.value.left + 'px', top: stageW.value < 860 || stageH.value <= 540 ? '64px' : '92px' }))
const popoverStyle = computed(() => ({ left: geoBounds.value.ox+'px', width: Math.min(400,stageW.value-insets.value.left-insets.value.right-12)+'px', bottom: insets.value.bottom + 12 + 'px' }))

function segBezier(pts: { x: number; y: number }[], i: number) {
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
  const t = 0.18
  return {
    p1, p2,
    cp1x: p1.x + (p2.x - p0.x) * t, cp1y: p1.y + (p2.y - p0.y) * t,
    cp2x: p2.x - (p3.x - p1.x) * t, cp2y: p2.y - (p3.y - p1.y) * t
  }
}
function drawFrame() {
  drawRafId = null
  const cv = mapCanvas.value; if (!cv) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = stageW.value, h = stageH.value
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph }
  const ctx = cachedCtx || (cachedCtx = cv.getContext('2d')); if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const isTac = effectiveMapMode.value === 'tactical', cx = w / 2, cy = h / 2
  const pts: { x: number; y: number }[] = []

  if (isTac) {
    const pal = PAL[props.theme], cm = compiledMap.value, s = cam.s, tx = cam.tx, ty = cam.ty, rad = cam.rot * 0.0174533
    const lod = s >= 1.12 ? 2 : s >= .58 ? 1 : 0, cosR = Math.cos(rad), sinR = Math.sin(rad)
    ctx.fillStyle = cityMap.value.isCoastal ? pal.ocean : pal.bg; ctx.fillRect(0, 0, w, h)
    ctx.save(); ctx.translate(cx + tx, cy + ty); if (rad) ctx.rotate(rad); ctx.scale(s, s); ctx.translate(-cx, -cy)
    const baked = getBakedLayer(cm, props.theme)
    const box = cm.paint ? cm.frame : cm.worldBox
    if (baked) ctx.drawImage(baked, box.x, box.y, box.w, box.h)
    const invS = 1 / s, vr = Math.hypot(w, h) * .65 * invS
    const wx0 = Math.floor((cx - tx * invS - vr) / 140) * 140, wx1 = Math.ceil((cx - tx * invS + vr) / 140) * 140
    const wy0 = Math.floor((cy - ty * invS - vr) / 140) * 140, wy1 = Math.ceil((cy - ty * invS + vr) / 140) * 140
    ctx.beginPath()
    for (let x = wx0; x <= wx1; x += 140) { ctx.moveTo(x, wy0); ctx.lineTo(x, wy1) }
    for (let y = wy0; y <= wy1; y += 140) { ctx.moveTo(wx0, y); ctx.lineTo(wx1, y) }
    ctx.strokeStyle = pal.grid; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.stroke(); ctx.restore()

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    for (const wp of props.waypoints) pts.push(projTac(wp.lng,wp.lat))
    const labels: {x:number;y:number}[] = []
    if (props.routeDrawn) {
      for (let i=1; i<pts.length; i++) labels.push({x:(pts[i-1].x+pts[i].x)/2, y:(pts[i-1].y+pts[i].y)/2})
    }
    for (const kind in cm.labelsByKind) {
      const list = cm.labelsByKind[kind], [font, fill] = pal.lbl[kind]
      let styled = false
      for (let i = 0; i < list.length; i++) {
        const l = list[i]; if (l.lod > lod) continue
        const dx = (l.x - cx) * s, dy = (l.y - cy) * s, sx = cx + tx + dx * cosR - dy * sinR, sy = cy + ty + dx * sinR + dy * cosR
        if (sx < -90 || sx > w + 90 || sy < -30 || sy > h + 30) continue
        if (cm.paint && (sx < insets.value.left + 60 || sx > w-55 || (sy<140 && (sx < insets.value.left+208 || sx > w-200)))) continue
        if (pts.some(p=>Math.abs(p.x-sx)<95 && Math.abs(p.y-sy)<56) || labels.some(p=>Math.abs(p.x-sx)<108 && Math.abs(p.y-sy)<24)) continue
        labels.push({x:sx,y:sy})
        if (!styled) { ctx.font = font; ctx.strokeStyle = pal.halo; ctx.lineWidth = 3; ctx.fillStyle = fill; styled = true }
        if (cm.paint && !l.lod) {
          ctx.save()
          ctx.letterSpacing = '2px'
          ctx.font = '600 11px system-ui'
          ctx.fillStyle = props.theme === 'dark' ? '#d3d8e495' : '#495a78ba'
          ctx.strokeText(l.text,sx,sy); ctx.fillText(l.text,sx,sy)
          ctx.restore()
        } else {
          ctx.strokeText(l.text, sx, sy); ctx.fillText(l.text, sx, sy)
        }
      }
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

  // Ghost pre-optimization route overlay (temporary dashed coral-rose comparison trail)
  if (props.routeDrawn && props.ghostWaypoints.length > 1) {
    const ghostPts: { x: number; y: number }[] = []
    if (isTac) {
      for (const wp of props.ghostWaypoints) ghostPts.push(projTac(wp.lng, wp.lat))
    } else if (amapInstance && window.AMap && amapReady.value) {
      for (const wp of props.ghostWaypoints) {
        if (!isAmapValidCoord(wp.lng, wp.lat)) continue
        try {
          const px = amapInstance.lngLatToContainer(new window.AMap.LngLat(wp.lng, wp.lat))
          if (Number.isFinite(px?.x) && Number.isFinite(px?.y)) ghostPts.push({ x: px.x, y: px.y })
        } catch { /* ignore */ }
      }
    }
    if (ghostPts.length > 1) {
      const gSegs = Array.from({ length: ghostPts.length - 1 }, (_, i) => segBezier(ghostPts, i))
      ctx.save()
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.setLineDash([7, 6])
      ctx.beginPath()
      ctx.moveTo(ghostPts[0].x, ghostPts[0].y)
      for (const s of gSegs) ctx.bezierCurveTo(s.cp1x, s.cp1y, s.cp2x, s.cp2y, s.p2.x, s.p2.y)
      ctx.strokeStyle = props.theme === 'light' ? 'rgba(225,29,72,.45)' : 'rgba(251,113,133,.55)'
      ctx.lineWidth = 2.6
      ctx.stroke()
      ctx.restore()
    }
  }

  const drawCount = isReplaying.value ? Math.min(visibleCount.value, pts.length) : pts.length
  if (props.routeDrawn && drawCount > 1) {
    const segs = Array.from({ length: drawCount - 1 }, (_, i) => segBezier(pts, i))
    ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 0; i < segs.length; i++) { const s = segs[i]; ctx.bezierCurveTo(s.cp1x, s.cp1y, s.cp2x, s.cp2y, s.p2.x, s.p2.y) }
    ctx.strokeStyle = props.theme === 'light' ? 'rgba(255,255,255,.94)' : '#13121cc9'; ctx.lineWidth = 10; ctx.stroke()
    ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const compact = w < 860 || h <= 540
    for (const [i,s] of segs.entries()) {
      const done = props.waypoints[i].checkedIn && props.waypoints[i+1].checkedIn
      const color = done ? (props.theme === 'light' ? '#059669' : '#34d399') : coast.value ? (props.theme === 'light' ? '#c2410c' : '#ffab72') : (props.theme === 'light' ? '#6d4aff' : '#a78bfa')
      ctx.beginPath(); ctx.moveTo(s.p1.x, s.p1.y); ctx.bezierCurveTo(s.cp1x,s.cp1y,s.cp2x,s.cp2y,s.p2.x,s.p2.y)
      ctx.setLineDash(isReplaying.value ? [12,7] : [])
      ctx.strokeStyle = color + '36'; ctx.lineWidth = 14; ctx.stroke()
      ctx.strokeStyle = color; ctx.lineWidth = compact ? 4 : 5.5; ctx.stroke()
      const dx = s.p2.x - s.p1.x, dy = s.p2.y - s.p1.y
      if (Math.hypot(dx,dy) < (compact ? 68 : 110)) continue
      const mx = (s.p1.x + s.p2.x + 3*(s.cp1x+s.cp2x))/8
      const my = (s.p1.y + s.p2.y + 3*(s.cp1y+s.cp2y))/8
      ctx.save(); ctx.translate(mx,my); ctx.setLineDash([])
      const free = !pts.some((p,j) => Math.abs(p.x-mx)<waypointMeta.value[j].labelW/2+31 && Math.abs(p.y+38-my)<24)
      if ((!compact || cam.s > .65) && free) {
        ctx.fillStyle = '#14151bee'
        ctx.beginPath(); ctx.roundRect(-28,-10,56,20,8); ctx.fill()
        ctx.fillStyle = done ? '#7df4cc' : coast.value ? '#ffdeba' : '#e1d3ff'
        ctx.fillText(segmentKms.value[i]+' km',0,0)
      } else {
        ctx.rotate(Math.atan2(dy+s.cp2y-s.cp1y,dx+s.cp2x-s.cp1x))
        ctx.beginPath(); ctx.moveTo(-3,-4); ctx.lineTo(2,0); ctx.lineTo(-3,4)
        ctx.strokeStyle = 'white'; ctx.lineWidth=2; ctx.stroke()
      }
      ctx.restore()
    }
    ctx.restore()
  }

  const occupied: {x:number;y:number;half:number}[] = []
  for (const [i,pt] of pts.entries()) {
    const blip = blips.get(props.waypoints[i].id)
    if (!blip) continue
    const {el} = blip
    const tf = `translate(${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)})`
    if (blip.transform !== tf) { el.setAttribute('transform', tf); blip.transform = tf }
    if (w < 860 || h <= 540) continue
    const half = waypointMeta.value[i].labelW / 2
    const hide = pts.some((p,j) => i !== j && Math.abs(p.x-pt.x)<half+23 && Math.abs(p.y-pt.y-38)<40)
      || occupied.some(p=>Math.abs(p.y-pt.y)<26 && Math.abs(p.x-pt.x)<half+p.half+4)
    if (!hide) occupied.push({...pt,half})
    const label = el.lastElementChild as SVGGElement
    const visibility = hide ? 'hidden' : ''
    if (label.style.visibility !== visibility) label.style.visibility = visibility
  }
  syncHud()
}

const scheduleDraw = () => { if (drawRafId === null) drawRafId = requestAnimationFrame(drawFrame) }
watch([coast, compiledMap, () => props.theme, () => props.routeDrawn, () => props.ghostWaypoints.length, () => props.mapScope, effectiveMapMode, stageW, stageH, waypointMeta, checkedSig, amapReady], scheduleDraw, { flush: 'post' })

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

const mkBounds = (minLng: number, minLat: number, maxLng: number, maxLat: number) => new window.AMap.Bounds(new window.AMap.LngLat(minLng, minLat), new window.AMap.LngLat(maxLng, maxLat))
const amapPad = (t: number, r: number, b: number, l: number) => [Math.round(insets.value.top + t), Math.round(insets.value.right + r), Math.round(insets.value.bottom + b), Math.round(insets.value.left + l)]
function setAmapLimitBox(b: { minLng: number; maxLng: number; minLat: number; maxLat: number }) {
  if (!amapInstance || !window.AMap) return
  amapInstance.clearLimitBounds?.()
  amapInstance.setLimitBounds?.(mkBounds(b.minLng, b.minLat, b.maxLng, b.maxLat))
}

function applyAmapLimit(fitIfEmpty = false) {
  if (!amapInstance || !window.AMap || effectiveMapMode.value !== 'amap') return
  const seq = ++amapLimitSeq, regionName = props.cityName || '', scope = props.mapScope || 'city', key = `${scope}:${regionName}`
  try {
    const base = getBaseRegionBounds()
    if (base) {
      const hasExact = cachedDistrictBounds?.key === key
      setAmapLimitBox(expandBoundsWithWaypoints(base, hasExact ? 0 : scope === 'province' ? 0.15 : 0.25, hasExact ? 0 : scope === 'province' ? 0.15 : 0.22))
    }
  } catch { /* ignore */ }
  if (!regionName || !props.amapKey.trim() || cachedDistrictBounds?.key === key) return
  import('@/core/services/amap')
    .then(({ getAmapDistrictBounds }) => getAmapDistrictBounds(regionName, scope, props.amapKey, props.amapSecurityCode, props.amapServiceHost))
    .then((exact) => {
      if (!exact || seq !== amapLimitSeq || !amapInstance || !window.AMap || effectiveMapMode.value !== 'amap') return
      cachedDistrictBounds = { key, bounds: exact }
      try {
        setAmapLimitBox(expandBoundsWithWaypoints(exact, 0, 0))
        if (fitIfEmpty && !props.waypoints.some(w => isAmapValidCoord(w.lng, w.lat))) {
          amapInstance.setBounds(mkBounds(exact.minLng, exact.minLat, exact.maxLng, exact.maxLat), true, amapPad(28, 32, 36, 32))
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
        if (rb) amapInstance.setBounds(mkBounds(rb.minLng, rb.minLat, rb.maxLng, rb.maxLat), !animate, amapPad(28, 32, 36, 32))
        else amapInstance.setZoomAndCenter(props.mapScope === 'province' ? 6 : 12, safeAmapCenter(), !animate)
      } else if (l.length === 1) amapInstance.setZoomAndCenter(props.mapScope === 'province' ? 9 : 14, [l[0].lng, l[0].lat], !animate)
      else {
        const xs = l.map(w => w.lng), ys = l.map(w => w.lat)
        amapInstance.setBounds(mkBounds(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)), !animate, amapPad(36, 44, 52, 44))
      }
    } catch { /* ignore */ }
    kickAmap(animate ? 650 : 120); return
  }
  centerTacticalAt(geoBounds.value.fitScale)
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
  const sig = `${props.amapKey.trim()}|${props.amapSecurityCode.trim()}|${(props.amapServiceHost || '').trim()}`
  if (amapInstance && amapSig && amapSig !== sig) { amapInstance.destroy(); amapInstance = null; amapReady.value = false }
  try {
    const { loadAmapSdk } = await import('@/core/services/amap')
    const AMap = await loadAmapSdk(props.amapKey, props.amapSecurityCode, props.amapServiceHost)
    if (seq !== amapInitSeq || !amapContainer.value || effectiveMapMode.value !== 'amap') return
    amapSig = sig
    const center = safeAmapCenter()
    // 中和双主题信息密度：深色改用「雅士灰」并恢复地标标注，浅色改用克制的「远山黛」去除杂乱商业图标
    const style = props.theme === 'dark' ? 'amap://styles/grey' : 'amap://styles/whitesmoke'
    const features = ['bg', 'road', 'building', 'point']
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
    if (seq !== amapInitSeq || !amapContainer.value || effectiveMapMode.value !== 'amap') return
    amapReady.value = false
    amapFailed.value = true
    amapError.value = err?.message || '高德底图加载失败，已自动降级为离线地图'
    centerTacticalAt(geoBounds.value.fitScale)
  }
}

watch(() => [props.mapMode, props.amapKey, props.amapSecurityCode, props.amapServiceHost, props.cityName], () => { amapFailed.value = false; amapError.value = '' })
watch(() => [effectiveMapMode.value, props.theme, props.amapKey, props.amapSecurityCode, props.amapServiceHost], () => { effectiveMapMode.value === 'amap' ? initAmap() : centerTacticalAt(geoBounds.value.fitScale) }, { flush: 'post' })
watch(() => [props.cityName, props.mapScope, props.cityCenter?.lng, props.cityCenter?.lat], () => { effectiveMapMode.value === 'amap' && amapReady.value ? (applyAmapLimit(true), fitRouteBounds(true)) : effectiveMapMode.value === 'tactical' && centerTacticalAt(geoBounds.value.fitScale) })
watch(() => props.waypoints.map(w => `${w.id}:${w.lng}:${w.lat}`).join('|'), (n, p) => {
  if (n === p) return
  if (effectiveMapMode.value === 'amap' && amapReady.value) { applyAmapLimit(); fitRouteBounds(true) }
  else if (effectiveMapMode.value === 'tactical') centerTacticalAt(geoBounds.value.fitScale)
})

const clampScale = (s: number) => Math.max(.36, Math.min(4.8, s))
function zoomAt(ax: number, ay: number, factor: number) {
  const cx = stageW.value / 2, cy = stageH.value / 2, ns = clampScale(cam.s * factor), r = ns / cam.s
  cam.tx = (ax - cx) - (ax - cx - cam.tx) * r; cam.ty = (ay - cy) - (ay - cy - cam.ty) * r; cam.s = ns; clampPan(); scheduleDraw()
}
function stopInertia() { if (inertiaRafId) { cancelAnimationFrame(inertiaRafId); inertiaRafId = null } }
function startInertia(vx: number, vy: number) {
  stopInertia()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const step = () => { vx *= .92; vy *= .92; if (Math.hypot(vx, vy) < .25) { inertiaRafId = null; return } cam.tx += vx; cam.ty += vy; clampPan(); scheduleDraw(); inertiaRafId = requestAnimationFrame(step) }
  inertiaRafId = requestAnimationFrame(step)
}

const refreshRect = () => { if (stageRef.value) { const r = stageRef.value.getBoundingClientRect(); stageRect = { left: r.left, top: r.top } } }

let bTimer: number | null = null, bFired = false, bStart = { x: 0, y: 0 }
const clearBlipLP = () => { if (bTimer !== null) { clearTimeout(bTimer); bTimer = null } }
function onBlipTouchStart(e: TouchEvent, id: string) { if (e.touches.length !== 1) return clearBlipLP(); bFired = false; bStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }; bTimer = window.setTimeout(() => { bFired = true; haptic(18); emit('open-icon-picker', id) }, 460) }
const onBlipTouchMove = (e: TouchEvent) => { if (bTimer && e.touches.length === 1 && Math.hypot(e.touches[0].clientX - bStart.x, e.touches[0].clientY - bStart.y) > 10) clearBlipLP() }
const onBlipClick = (id: string) => { if (bFired) { bFired = false; return } emit('select-waypoint', id) }

function onWheel(e: WheelEvent) {
  if (effectiveMapMode.value === 'amap') return kickAmap(320)
  stopInertia(); zoomAt(e.clientX - stageRect.left, e.clientY - stageRect.top, e.deltaY < 0 ? 1.14 : 1 / 1.14)
}
function onMouseDown(e: MouseEvent) {
  if (e.button !== 0) return
  if (props.ghostWaypoints.length) emit('dismiss-ghost')
  refreshRect()
  const onBlip = !!(e.target as HTMLElement | null)?.closest('.blip-node')
  const tac = effectiveMapMode.value === 'tactical' && !onBlip
  if (tac) stopInertia()
  let lx = e.clientX, ly = e.clientY, vx = 0, vy = 0
  const mv = (ev: MouseEvent) => {
    if (!tac) return
    const dx = ev.clientX - lx, dy = ev.clientY - ly
    cam.tx += dx; cam.ty += dy; clampPan(); scheduleDraw(); vx = dx; vy = dy; lx = ev.clientX; ly = ev.clientY
  }
  const up = () => {
    window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up)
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
  if (props.ghostWaypoints.length) emit('dismiss-ghost')
  stopInertia(); refreshRect()
  const onBlip = !!(e.target as HTMLElement | null)?.closest('.blip-node'), now = performance.now()
  if (e.touches.length === 1) {
    const t = e.touches[0]
    tStart = { x: t.clientX, y: t.clientY }; dragL = { ...tStart }; dragV = { vx: 0, vy: 0 }; twoTap = false; pinch = null
    if (!onBlip && now - lastTap.t < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 38) {
      dblArmed = true; ofZoom = false; ofY = t.clientY; ofAnc = { x: t.clientX - stageRect.left, y: t.clientY - stageRect.top }
      ofZ = amapInstance ? amapInstance.getZoom() : 12.5; ofS = cam.s; return
    }
    dblArmed = false; ofZoom = false
    if (effectiveMapMode.value === 'tactical' && !onBlip) dragOn = true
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
  const now = performance.now()
  if (dblArmed && !e.touches.length) {
    if (ofZoom) { ofZoom = false; oneFingerZoomHud.value = null; if (effectiveMapMode.value === 'amap' && amapInstance) { amapInstance.setStatus({ dragEnable: true }); kickAmap(240) } }
    else { haptic(10); if (effectiveMapMode.value === 'amap' && amapInstance && window.AMap) { amapInstance.setZoomAndCenter(Math.min(18, amapInstance.getZoom() + 1.2), amapInstance.containerToLngLat(new window.AMap.Pixel(ofAnc.x, ofAnc.y)), false); kickAmap(520) } else zoomAt(ofAnc.x, ofAnc.y, 1.45) }
    dblArmed = false; lastTap = { t: 0, x: 0, y: 0 }; return
  }
  if (twoTap && !e.touches.length) { twoTap = false; if (now - twoT0 < 260) { haptic(10); zoomOut() } }
  if (!e.touches.length) {
    if (e.changedTouches.length === 1 && Math.hypot(e.changedTouches[0].clientX - tStart.x, e.changedTouches[0].clientY - tStart.y) < 12) lastTap = { t: now, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY }
    pinch = null; amapLock = false
    if (effectiveMapMode.value === 'tactical' && dragOn) { dragOn = false; if (Math.hypot(dragV.vx, dragV.vy) > 2.2) startInertia(dragV.vx, dragV.vy) }
    else if (effectiveMapMode.value === 'amap') kickAmap(260)
  }
}

watch([stageW,stageH,insets], () => {
  if (effectiveMapMode.value === 'tactical') centerTacticalAt(geoBounds.value.fitScale)
  else if (amapReady.value) fitRouteBounds(false)
}, {flush:'post'})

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
  scheduleDraw()
  if (effectiveMapMode.value === 'amap') initAmap()
})
onBeforeUnmount(() => {
  clearBlipLP(); stopInertia(); replayTimers.forEach(clearTimeout)
  if (drawRafId !== null) cancelAnimationFrame(drawRafId)
  if (amapRafId !== null) cancelAnimationFrame(amapRafId)
  cache = undefined; cachedCtx = null; resizeObserver?.disconnect(); amapInstance?.destroy()
})
</script>

<style scoped>
.map-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;touch-action:none;-webkit-user-select:none;background:#0C1118;contain:layout style paint}
.map-stage.light{background:#E8EDF3}
.map-stage.dark.coastal{background:#071320}
.map-stage.light.coastal{background:#B8DCF2}
.amap-layer,.amap-tactical-veil,.tactical-canvas,.route-overlay-svg{position:absolute;inset:0;width:100%;height:100%}
.amap-layer,.tactical-canvas{z-index:1;display:block;pointer-events:none}
.amap-layer{pointer-events:auto}
.map-stage.dark .amap-layer{filter:brightness(1.08) contrast(1.08) saturate(.94)}
.map-stage.light .amap-layer{filter:contrast(1.04) saturate(.92)}
.amap-tactical-veil{z-index:1;pointer-events:none;background-image:linear-gradient(to right,rgba(148,163,184,.035) 1px,transparent 1px),linear-gradient(to bottom,rgba(148,163,184,.035) 1px,transparent 1px),radial-gradient(circle at 50% 50%,rgba(168,85,247,.035) 0%,rgba(7,12,20,.08) 100%);background-size:64px 64px,64px 64px,100% 100%}
.map-stage.light .amap-tactical-veil{background-image:linear-gradient(to right,rgba(15,23,42,.025) 1px,transparent 1px),linear-gradient(to bottom,rgba(15,23,42,.025) 1px,transparent 1px),radial-gradient(circle at 50% 50%,rgba(168,85,247,.025) 0%,rgba(15,23,42,.06) 100%)}
.route-overlay-svg{z-index:2;pointer-events:none}
.blip-node{pointer-events:auto;cursor:pointer;opacity:0;transition:opacity .24s cubic-bezier(.22,1,.36,1)}
.blip-node.visible{opacity:1}
.blip-node:not(.visible){pointer-events:none}
.blip-node:focus-visible .marker circle{stroke:#ffda82}
.blip-node.selected .marker circle:nth-last-of-type(1){stroke:#ffda82;stroke-width:4}
.marker{transition:transform .2s}
.blip-node:hover .marker{transform:scale(1.1)}
.pulse-circle{transform-box:fill-box;transform-origin:center;animation:pulse-ring 1.9s cubic-bezier(.22,1,.36,1) infinite}
.pulse-outer{animation-delay:.38s}
.one-finger-zoom-hud{position:absolute;z-index:15;transform:translate(-50%,-50%);padding:5px 11px;border-radius:999px;font-size:12px;font-weight:800;color:#E9D5FF;pointer-events:none}
.map-controls{position:absolute;z-index:10;display:flex;flex-direction:column;align-items:center;gap:8px;transition:bottom .24s cubic-bezier(.22,1,.36,1)}
.ctrl-group{display:flex;flex-direction:column;border-radius:16px;overflow:hidden;width:44px}
.ctrl-item,.map-ctrl-btn{width:44px;border:none;color:var(--text-primary);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .15s ease,background .15s ease}
.ctrl-item{height:43px;background:transparent;font-size:18px;font-weight:600}
.map-ctrl-btn{height:44px;border-radius:14px;font-size:16px;font-weight:700}
.ctrl-item:hover,.map-ctrl-btn:hover{background:var(--card-bg)}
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
.tag-pill{flex:none;padding:1px 6px;border-radius:6px;background:rgba(168,85,247,.22);color:#D8B4FE;font-family:var(--font-mono);font-size:11px;font-weight:700}
.pop-sub span:last-child{overflow:hidden;text-overflow:ellipsis}
.close-x{background:transparent;border:none;color:var(--text-muted);cursor:pointer;font-size:14px;padding:4px}
.pop-actions{display:flex;align-items:center;gap:10px}
.pop-actions .liquid-pill{flex:1}
.pop-enter-active,.pop-leave-active{transition:all .24s cubic-bezier(.22,1,.36,1)}
.pop-enter-from,.pop-leave-to{opacity:0;transform:translate(-50%,16px) scale(.96)}
.pop-mini-enter-active,.pop-mini-leave-active,.fade-enter-active,.fade-leave-active{transition:opacity .18s ease,transform .18s ease}
.pop-mini-enter-from,.pop-mini-leave-to,.fade-enter-from,.fade-leave-to{opacity:0;transform:scale(.85)}
@media(max-width:859px),(max-height:540px){
  .map-controls{gap:6px}
  .map-ctrl-btn,.ctrl-item,.ctrl-group{width:36px}
  .map-ctrl-btn,.ctrl-item{height:36px}
  .marker{transform:scale(.74)}
  .marker-label{display:none}
  .map-hud-badge{font-size:10px;padding:7px 10px}
}
@media(max-height:680px){.map-controls{gap:3px}.map-ctrl-btn,.ctrl-item{height:33px}}
@media(max-height:540px){.map-controls{gap:2px}.map-ctrl-btn,.ctrl-item{height:30px}.compass{display:none}}

@media(max-width:699px) and (max-height:540px){.map-hud-badge,.compass{display:none}}
</style>
