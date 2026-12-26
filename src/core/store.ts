import { chime } from './sound'
import { computed, reactive, watch } from 'vue'
import { createDefaultAmapTrip, isAmapValidCoord, isFictionalCityName, isLosSantosCity, resolveAmapAuth, validateTripStaticForAmap } from './amapGuard'
import { findCityPreset, findProvincePreset, resolveRegionCenter } from './cityPresets'
import { createDemoTrip } from './demoData'
import { totalRouteDistanceKm } from './geo'
import {
  isValidGlobalCoord,
  isValidIsoDate,
  safeJsonParse,
  sanitizeField,
  sanitizeIconKey,
  sanitizeSettings,
  sanitizeTimeConstraint,
  sanitizeTrip,
  sliceChars,
  validateField,
  validateMarkdownPayload
} from './inputGuard'
import { SECURITY_CONFIG } from './securityConfig'
import type { ActiveAppMode, AppSettings, ChatMessage, GtaIconKey, MapScope, RegionStop, Trip, Waypoint } from './types'

export const ONBOARDING_STEP_COUNT = 5
const K_TAC = 'waypoint_gta_trip_v4', K_AMAP = 'waypoint_amap_trip_v2', K_SET = 'waypoint_gta_settings_v1', K_SEC = 'waypoint_gta_secrets_v1', K_ONB = 'roadbook_onboarding_v1'
const tripKey = (m: 'tactical' | 'amap') => (m === 'amap' ? K_AMAP : K_TAC)
const loadAmap = () => import('./services/amap')
const CONFLICT_PREFIX = 'roadbook_trip_conflict_v1:'
type MapMode = 'tactical' | 'amap'

function readTripRaw(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

function conflictDraftKeys(): string[] {
  try {
    return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .filter((key): key is string => !!key?.startsWith(CONFLICT_PREFIX)).sort().reverse()
  } catch { return [] }
}

function parseTrip(raw: string | null): Trip | null {
  const p = safeJsonParse<Trip>(raw, SECURITY_CONFIG.payload.maxStorageTripBytes)
  if (!Array.isArray(p?.stops) || !p.stops.length || !p.stops.every(s => Array.isArray(s?.days) && s.days.length > 0 && s.days.every(d => Array.isArray(d?.waypoints)))) {
    return null
  }
  return sanitizeTrip(p)
}

// Capture the target slot's raw value in the same read that supplies the trip.
function loadTrip(mode: MapMode): { trip: Trip; raw: string | null } {
  const raw = readTripRaw(tripKey(mode))
  const own = parseTrip(raw)
  if (mode === 'amap') {
    if (own && validateTripStaticForAmap(own).ok) return { trip: own, raw }
    const fallback = parseTrip(readTripRaw(K_TAC))
    return { trip: fallback && validateTripStaticForAmap(fallback).ok ? fallback : createDefaultAmapTrip('广州', 'city'), raw }
  }
  return { trip: own || createDemoTrip(), raw }
}

function loadSettings(): AppSettings {
  const def: AppSettings = { deepseekApiKey: '', deepseekBaseUrl: 'https://api.deepseek.com', deepseekModel: 'deepseek-chat', amapKey: '', amapSecurityCode: '', keyStorageMode: 'local', mapTheme: 'dark', mapMode: 'tactical' }
  try {
    const p = safeJsonParse<Record<string, unknown>>(localStorage.getItem(K_SET), 32_768) || {}
    const mode: 'local' | 'session' = p.keyStorageMode === 'session' ? 'session' : 'local'
    const s = safeJsonParse<Record<string, unknown>>((mode === 'session' ? sessionStorage : localStorage).getItem(K_SEC), 32_768) || {}
    return sanitizeSettings(p, s, def)
  } catch { return def }
}

function persistSettings(v: AppSettings) {
  try {
    const { deepseekApiKey, amapKey, amapSecurityCode, ...pub } = v
    localStorage.setItem(K_SET, JSON.stringify(pub))
    const [keep, drop] = v.keyStorageMode === 'session' ? [sessionStorage, localStorage] : [localStorage, sessionStorage]
    keep.setItem(K_SEC, JSON.stringify({ deepseekApiKey, amapKey, amapSecurityCode }))
    drop.removeItem(K_SEC)
  } catch {}
}

const initSet = loadSettings()
if (initSet.mapMode === 'amap' && resolveAmapAuth(initSet.amapKey, initSet.amapSecurityCode).mode === 'none') initSet.mapMode = 'tactical'
const initial = loadTrip(initSet.mapMode)
const initTrip = initial.trip

function loadOnboardingStatus(): 'pending' | 'done' | 'skipped' {
  try {
    const raw = localStorage.getItem(K_ONB)
    if (raw === 'done' || raw === 'skipped') return raw
  } catch {}
  return 'pending'
}

const state = reactive({
  trip: initTrip,
  settings: initSet,
  activeStopId: initTrip.stops[0]?.id || '',
  activeDayId: initTrip.stops[0]?.days[0]?.id || '',
  selectedWaypointId: '' as string | null,
  viewMode: 'auto' as ActiveAppMode,
  replayTick: 0,
  toast: '',
  tripSaveWarning: '',
  conflictDrafts: conflictDraftKeys(),
  routeWarning: null as { title: string; message: string } | null,
  routeDiff: null as null | {
    dayId: string
    beforeWaypoints: Waypoint[]
    beforeKm: number
    afterKm: number
    savedKm: number
    savedPct: number
    changed: boolean
    fixedCount: number
    showGhost: boolean
  },
  aiLoading: false,
  onboardingStatus: loadOnboardingStatus() as 'pending' | 'done' | 'skipped',
  onboardingStep: 0,
  guideOpen: false,
  chatMessages: [{ id: 'welcome_1', role: 'assistant', timestamp: '09:00', content: '你好！直接告诉我你想去的地点或时间安排，我会帮你规划更顺路的行程。' }] as ChatMessage[]
})

let toastTimer: number | undefined, persistTimer: number | undefined, diffGhostTimer: number | undefined, diffBannerTimer: number | undefined
function showToast(msg: string) { state.toast = msg; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { state.toast = '' }, 2800) }
function clearRouteDiff() {
  clearTimeout(diffGhostTimer); clearTimeout(diffBannerTimer)
  diffGhostTimer = diffBannerTimer = undefined
  state.routeDiff = null
}
function hideRouteDiffGhost() {
  clearTimeout(diffGhostTimer); diffGhostTimer = undefined
  if (state.routeDiff) state.routeDiff.showGhost = false
}
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDaysIso = (base: string, off: number) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date()
  d.setDate(d.getDate() + off); return fmtIso(d)
}


// Separate the raw storage baseline from the sanitized in-memory snapshot:
// normalization alone is not an edit. In particular an idle tab must never
// write its stale copy during unload, mode switching or another flush.
let tripBaseline = { raw: initial.raw, snapshot: JSON.stringify(initTrip) }
let draftKey: string | undefined

function beginTripPersistence(raw: string | null, trip: Trip, forceDirty = false) {
  tripBaseline = { raw, snapshot: forceDirty ? '' : JSON.stringify(trip) }
  draftKey = undefined
  state.tripSaveWarning = ''
}

function flushTrip(seedMissing = false): boolean {
  clearTimeout(persistTimer)
  persistTimer = undefined
  const key = tripKey(state.settings.mapMode)
  const next = JSON.stringify(state.trip)
  const dirty = next !== tripBaseline.snapshot
  if (!dirty && !(seedMissing && tripBaseline.raw === null)) {
    if (readTripRaw(key) !== tripBaseline.raw) state.tripSaveWarning = '其他标签页已更新行程，请重新加载后再编辑。'
    else state.tripSaveWarning = ''
    return true
  }
  try {
    const current = localStorage.getItem(key)
    if (current === next) {
      tripBaseline = { raw: current, snapshot: next }
      state.tripSaveWarning = ''
      return true
    }
    if (current !== tripBaseline.raw) {
      if (!dirty) return true // another tab has already seeded this slot
      // Do not replace the newer itinerary. Keep an independent, discoverable
      // recovery copy for this tab, including IDs and check-in timestamps.
      draftKey ??= CONFLICT_PREFIX + Date.now() + ':' + Math.random().toString(36).slice(2)
      try {
        localStorage.setItem(draftKey, next)
        state.conflictDrafts = conflictDraftKeys()
        state.tripSaveWarning = '其他标签页已修改行程；本页修改未覆盖原行程，已单独保存为冲突草稿。请导出草稿后重新加载。'
      } catch {
        state.tripSaveWarning = '其他标签页已修改行程，且草稿备份失败。请先导出本页行程，不要关闭或刷新。'
      }
      return false
    }
    localStorage.setItem(key, next)
    tripBaseline = { raw: next, snapshot: next }
    state.tripSaveWarning = ''
    return true
  } catch {
    state.tripSaveWarning = '行程保存失败，请先导出本页行程，避免丢失修改。'
    return false
  }
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (!flushTrip()) { event.preventDefault(); event.returnValue = '' }
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', onBeforeUnload)
  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage) return
    if (event.key === null || event.key.startsWith(CONFLICT_PREFIX)) state.conflictDrafts = conflictDraftKeys()
    if (event.key !== null && event.key !== tripKey(state.settings.mapMode)) return
    if (readTripRaw(tripKey(state.settings.mapMode)) !== tripBaseline.raw &&
        JSON.stringify(state.trip) === tripBaseline.snapshot) {
      state.tripSaveWarning = '其他标签页已更新行程，请重新加载后再编辑。'
    }
  })
}
watch(() => state.trip, () => { clearTimeout(persistTimer); persistTimer = window.setTimeout(() => flushTrip(), 250) }, { deep: true })
watch(() => state.settings, v => { persistSettings(v); document.documentElement.setAttribute('data-theme', v.mapTheme) }, { deep: true, immediate: true })

async function resolveRegionOnlineOrPreset(
  regionName: string,
  scope: MapScope,
  explicitCenter?: { lng: number; lat: number }
): Promise<{ ok: true; center: { lng: number; lat: number }; verified: boolean } | { ok: false; error: string }> {
  const isAmap = state.settings.mapMode === 'amap'
  if (isAmap && isFictionalCityName(regionName)) {
    return { ok: false, error: `高德底图仅支持真实地区，已拦截虚构地点「${regionName}」` }
  }
  if (isAmap && explicitCenter && !isAmapValidCoord(explicitCenter.lng, explicitCenter.lat)) {
    return { ok: false, error: '高德底图仅支持中国境内合法坐标，已拦截越界中心坐标' }
  }
  const preset = scope === 'province' ? findProvincePreset(regionName) : findCityPreset(regionName)
  if (explicitCenter && isAmapValidCoord(explicitCenter.lng, explicitCenter.lat)) {
    return { ok: true, center: explicitCenter, verified: !isFictionalCityName(regionName) }
  }
  if (preset) {
    return { ok: true, center: { lng: preset.lng, lat: preset.lat }, verified: true }
  }
  const auth = resolveAmapAuth(state.settings.amapKey, state.settings.amapSecurityCode)
  if (!isFictionalCityName(regionName) && !isLosSantosCity(regionName, []) && auth.mode !== 'none') {
    const amapSvc = await loadAmap()
    const cands = await amapSvc.searchAmapCityCandidates(regionName, auth.key, auth.securityCode, 1, auth.serviceHost).catch(() => [])
    if (cands[0] && isAmapValidCoord(cands[0].lng, cands[0].lat)) {
      return { ok: true, center: { lng: cands[0].lng, lat: cands[0].lat }, verified: true }
    }
    const poi = await amapSvc.searchAmapPoi(regionName, regionName, auth.key, auth.securityCode, scope, auth.serviceHost).catch(() => null)
    if (poi && isAmapValidCoord(poi.lng, poi.lat)) {
      return { ok: true, center: { lng: poi.lng, lat: poi.lat }, verified: true }
    }
  }
  if (isAmap) {
    return { ok: false, error: `高德底图未识别到真实地区「${regionName}」，请从搜索候选选择或切回离线模拟地图` }
  }
  return { ok: true, center: resolveRegionCenter(regionName, scope), verified: false }
}

function createStore() {
  const amapAuth = computed(() => resolveAmapAuth(state.settings.amapKey, state.settings.amapSecurityCode))
  const hasAmapAvailable = computed(() => amapAuth.value.mode !== 'none')
  const isUsingPublicAmap = computed(() => amapAuth.value.mode === 'proxy')
  const showOnboarding = computed(() => state.onboardingStatus === 'pending' && state.settings.mapMode === 'tactical')
  const activeStop = computed<RegionStop>(() => state.trip.stops.find(s => s.id === state.activeStopId) || state.trip.stops[0])
  const activeStopDays = computed(() => activeStop.value?.days || [])
  const activeDay = computed(() => activeStop.value?.days.find(d => d.id === state.activeDayId) || activeStop.value?.days[0])
  const activeCity = computed(() => activeStop.value?.name || '广州')
  const activeTitle = computed(() => activeStop.value?.title || `${activeCity.value}行程`)
  const activeScope = computed<MapScope>(() => activeStop.value?.scope || 'city')
  const activeCenter = computed(() => activeStop.value?.center)
  const lastStopLastDate = computed(() => {
    const lastStop = state.trip.stops[state.trip.stops.length - 1]
    return lastStop?.days[lastStop.days.length - 1]?.date || fmtIso(new Date())
  })
  const activeDayDistanceKm = computed(() => (activeDay.value?.routeDrawn ? totalRouteDistanceKm(activeDay.value.waypoints) : 0))
  const checkedCount = computed(() => activeDay.value?.waypoints.filter(w => w.checkedIn).length ?? 0)
  const totalCount = computed(() => activeDay.value?.waypoints.length ?? 0)
  const lastCheckedIndex = computed(() => { let i = -1; activeDay.value?.waypoints.forEach((w, k) => { if (w.checkedIn) i = k }); return i })

  const makeDay = (name: string, idx: number, date: string, ts = Date.now()) => ({
    id: `day_${ts}_${idx}`, dayIndex: idx, date,
    title: sliceChars(`${name}探索 Day ${idx}`, SECURITY_CONFIG.fields.dayTitle.maxLength),
    waypoints: [] as Waypoint[], routeDrawn: false
  })
  const cascadeStops = (fromIdx: number) => {
    for (let i = fromIdx + 1; i < state.trip.stops.length; i++) {
      const prevLast = state.trip.stops[i - 1].days[state.trip.stops[i - 1].days.length - 1]?.date, curr = state.trip.stops[i]
      if (prevLast && curr.days[0]?.date && curr.days[0].date < prevLast) curr.days.forEach((d, di) => { d.date = addDaysIso(prevLast, di) })
    }
  }
  const selectStopDay = (stopId: string, dayId: string, replay = false) => {
    clearRouteDiff()
    state.activeStopId = stopId; state.activeDayId = dayId; state.selectedWaypointId = null
    if (replay) state.replayTick++
  }
  const setActiveStop = (stopId: string) => {
    const target = state.trip.stops.find(s => s.id === stopId)
    if (target) selectStopDay(target.id, target.days[0]?.id || '')
  }
  const setActiveDay = (id: string) => {
    if (!activeStop.value?.days.some(d => d.id === id)) return
    clearRouteDiff()
    state.activeDayId = id
    state.selectedWaypointId = null
  }
  const toggleTheme = () => { state.settings.mapTheme = state.settings.mapTheme === 'dark' ? 'light' : 'dark' }
  const dismissRouteWarning = () => { state.routeWarning = null }

  function finishOnboarding(status: 'done' | 'skipped' = 'done') {
    state.guideOpen = false
    state.onboardingStatus = status
    try { localStorage.setItem(K_ONB, status) } catch {}
  }
  function setOnboardingStep(step: number) {
    state.onboardingStep = Math.max(0, Math.min(ONBOARDING_STEP_COUNT - 1, step))
  }
  function restartOnboarding() {
    if (!resetDemoTrip()) return
    state.onboardingStatus = 'pending'
    state.onboardingStep = 0
    try { localStorage.removeItem(K_ONB) } catch {}
    state.guideOpen = true
  }

  function promoteToAmap(): boolean {
    if (state.settings.mapMode === 'amap') return true
    if (!flushTrip(true)) return false
    if (readTripRaw(K_TAC) !== tripBaseline.raw) {
      state.tripSaveWarning = '其他标签页已更新行程，请重新加载后再编辑。'
      return false
    }
    clearRouteDiff()
    state.settings.mapMode = 'amap'
    beginTripPersistence(readTripRaw(K_AMAP), state.trip, true)
    if (state.onboardingStatus === 'pending') finishOnboarding('done')
    return true
  }

  function setMapMode(mode: 'tactical' | 'amap'): boolean {
    if (mode === state.settings.mapMode) return true
    if (mode === 'amap' && !hasAmapAvailable.value) { showToast('请先在「设置」中填入高德地图 JS Key 启用真实底图'); return false }
    if (!flushTrip(true)) return false
    clearRouteDiff()
    const loaded = loadTrip(mode)
    state.settings.mapMode = mode
    state.trip = loaded.trip
    beginTripPersistence(loaded.raw, loaded.trip)
    state.activeStopId = state.trip.stops[0]?.id || ''
    state.activeDayId = state.trip.stops[0]?.days[0]?.id || ''
    state.selectedWaypointId = null
    state.replayTick++
    if (mode === 'amap') {
      showToast(amapAuth.value.mode === 'byok' ? '已切换至高德地图（个人 Key）' : '已切换至高德地图（公共体验代理）')
    } else {
      showToast('已切换至离线模拟地图')
    }
    return true
  }
  const toggleMapMode = () => setMapMode(state.settings.mapMode === 'tactical' ? 'amap' : 'tactical')
  const toggleKeyStorageMode = () => {
    state.settings.keyStorageMode = state.settings.keyStorageMode === 'local' ? 'session' : 'local'
    showToast(state.settings.keyStorageMode === 'session' ? '已切换为「仅本次会话」：关闭标签页后自动清除密钥' : '已切换为「本地持久」：下次打开免重复填写')
  }
  function clearSensitiveKeys() {
    state.settings.deepseekApiKey = state.settings.amapKey = state.settings.amapSecurityCode = ''
    void loadAmap().then(sdk => {
      if (!state.settings.amapKey) sdk.resetAmapLoader('byok')
    }).catch(() => {})
    try { localStorage.removeItem(K_SEC); sessionStorage.removeItem(K_SEC) } catch {}
    if (!hasAmapAvailable.value) {
      if (setMapMode('tactical')) showToast('已清空所有本地保存的密钥并切回离线模拟地图')
      else showToast('已清空密钥；请先处理行程保存提示')
    } else {
      showToast('已清空个人密钥，已自动切回公共体验代理')
    }
  }

  function toggleCheckIn(id: string) {
    const wp = activeDay.value?.waypoints.find(w => w.id === id); if (!wp) return
    wp.checkedIn = !wp.checkedIn; wp.checkedInAt = wp.checkedIn ? nowHHMM() : undefined; state.selectedWaypointId = wp.id
    chime(wp.checkedIn ? [523,659,784] : [523,392])
    if (showOnboarding.value && state.onboardingStep === 0 && wp.checkedIn) state.onboardingStep = 1
    showToast(wp.checkedIn ? `✓ 已打卡「${wp.name}」 (${wp.checkedInAt})` : `已取消「${wp.name}」打卡`)
  }
  function setAnchor(id: string, role: 'isStart' | 'isEnd') {
    const day = activeDay.value; if (!day) return
    clearRouteDiff()
    const other = role === 'isStart' ? 'isEnd' : 'isStart'
    day.waypoints.forEach(w => { if (w.id === id) { w[role] = !w[role]; if (w[role]) w[other] = false } else w[role] = false })
    day.routeDrawn = false
    showToast(role === 'isStart' ? '已更新当日出发起点，点击「优化路线」生成路线' : '已更新当日抵达终点，点击「优化路线」生成路线')
  }
  const setStartWaypoint = (id: string) => setAnchor(id, 'isStart')
  const setEndWaypoint = (id: string) => setAnchor(id, 'isEnd')
  const updateWaypointIcon = (id: string, key: GtaIconKey) => {
    const wp = activeDay.value?.waypoints.find(w => w.id === id)
    if (wp) { wp.iconKey = sanitizeIconKey(key, wp.iconKey); showToast(`已切换「${wp.name}」图标`) }
  }
  const removeWaypoint = (id: string) => {
    const day = activeDay.value; if (!day) return
    clearRouteDiff()
    day.waypoints = day.waypoints.filter(w => w.id !== id)
    day.routeDrawn = false
    if (state.selectedWaypointId === id) state.selectedWaypointId = null
  }

  async function addWaypoint(partial: Omit<Waypoint, 'id'>, autoGeocode = false, signal?: AbortSignal): Promise<boolean> {
    const stop = activeStop.value, day = activeDay.value; if (!stop || !day) return false
    if (day.waypoints.length >= SECURITY_CONFIG.limits.maxWaypointsPerDay) {
      showToast(`每天最多添加 ${SECURITY_CONFIG.limits.maxWaypointsPerDay} 个行程地点`)
      return false
    }
    const nameCheck = validateField(partial.name, 'waypointName', { required: true })
    if (!nameCheck.ok) { showToast(nameCheck.error); return false }
    const noteCheck = validateField(partial.note || '', 'waypointNote', { required: false })
    if (!noteCheck.ok) { showToast(noteCheck.error); return false }
    const addrCheck = validateField(partial.address || '', 'waypointAddress', { required: false })
    if (!addrCheck.ok) { showToast(addrCheck.error); return false }

    const isAmap = state.settings.mapMode === 'amap'
    const auth = amapAuth.value
    let { lng, lat } = partial
    let address = addrCheck.value
    if ((autoGeocode || !Number.isFinite(lng) || !Number.isFinite(lat)) && !isLosSantosCity(stop.name, day.waypoints) && auth.mode !== 'none') {
      const poi = await (await loadAmap()).searchAmapPoi(nameCheck.value, stop.name, auth.key, auth.securityCode, stop.scope, auth.serviceHost).catch(() => null)
      if (signal?.aborted || day !== activeDay.value || stop !== activeStop.value || auth !== amapAuth.value) return false
      if (day.waypoints.length >= SECURITY_CONFIG.limits.maxWaypointsPerDay) {
        showToast('今日地点已满')
        return false
      }
      if (poi) { lng = poi.lng; lat = poi.lat; if (!address) address = sanitizeField(poi.address, 'waypointAddress') }
    }
    if (isAmap) {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) { showToast(`高德底图未检索到「${nameCheck.value}」，请换个关键词重试或通过 Markdown 补充坐标`); return false }
      if (!isAmapValidCoord(lng, lat)) { showToast('高德底图仅支持中国境内合法坐标，已拦截虚拟/越界坐标'); return false }
    } else if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      const base = day.waypoints[day.waypoints.length - 1] || stop.center || resolveRegionCenter(stop.name, stop.scope)
      const spread = stop.scope === 'province' ? 0.35 : 0.024
      lng = +(base.lng + (Math.random() - .5) * spread).toFixed(5)
      lat = +(base.lat + (Math.random() - .5) * spread * 0.75).toFixed(5)
    } else if (!isValidGlobalCoord(lng, lat)) {
      showToast('坐标数值超出合法经纬度范围')
      return false
    }
    if (partial.isStart) day.waypoints.forEach(w => { w.isStart = false })
    if (partial.isEnd) day.waypoints.forEach(w => { w.isEnd = false })
    const wp: Waypoint = {
      ...partial,
      id: `wp_${Math.random().toString(36).slice(2, 9)}`,
      name: nameCheck.value,
      note: noteCheck.value,
      address,
      iconKey: sanitizeIconKey(partial.iconKey, 'landmark'),
      timeConstraint: sanitizeTimeConstraint(partial.timeConstraint),
      lng,
      lat,
      isStart: Boolean(partial.isStart),
      isEnd: Boolean(partial.isEnd && !partial.isStart)
    }
    day.waypoints.push(wp)
    day.routeDrawn = false
    clearRouteDiff()
    state.selectedWaypointId = wp.id
    if (showOnboarding.value && state.onboardingStep === 2) state.onboardingStep = 3
    showToast(`坐标点「${wp.name}」已添加`)
    return true
  }

  function updateWaypoint(id: string, patch: Partial<Omit<Waypoint, 'id'>>): boolean {
    const day = activeDay.value, wp = day?.waypoints.find(w => w.id === id); if (!day || !wp) return false
    const safePatch: Partial<Omit<Waypoint, 'id'>> = { ...patch }
    if (patch.name !== undefined) {
      const c = validateField(patch.name, 'waypointName', { required: true })
      if (!c.ok) { showToast(c.error); return false }
      safePatch.name = c.value
    }
    if (patch.note !== undefined) {
      const c = validateField(patch.note, 'waypointNote', { required: false })
      if (!c.ok) { showToast(c.error); return false }
      safePatch.note = c.value
    }
    if (patch.address !== undefined) {
      const c = validateField(patch.address, 'waypointAddress', { required: false })
      if (!c.ok) { showToast(c.error); return false }
      safePatch.address = c.value
    }
    if (patch.iconKey !== undefined) safePatch.iconKey = sanitizeIconKey(patch.iconKey, wp.iconKey)
    if (patch.timeConstraint !== undefined) safePatch.timeConstraint = sanitizeTimeConstraint(patch.timeConstraint)
    const next = {...wp,...safePatch}
    if (!isValidGlobalCoord(next.lng, next.lat)) { showToast('坐标数值超出合法经纬度范围'); return false }
    if (state.settings.mapMode === 'amap' && !isAmapValidCoord(next.lng, next.lat)) {
      showToast('高德底图仅支持中国境内合法坐标，已拦截虚拟/越界坐标')
      return false
    }
    if (next.isStart && next.isEnd) { showToast('请选择不同的起点和终点'); return false }
    const routeAffected = next.lng !== wp.lng || next.lat !== wp.lat ||
      !!next.isStart !== !!wp.isStart || !!next.isEnd !== !!wp.isEnd ||
      next.timeConstraint.type !== wp.timeConstraint.type ||
      next.timeConstraint.time !== wp.timeConstraint.time || next.timeConstraint.slot !== wp.timeConstraint.slot
    if (next.isStart) day.waypoints.forEach(w => { if (w.id !== id) w.isStart = false })
    if (next.isEnd) day.waypoints.forEach(w => { if (w.id !== id) w.isEnd = false })
    if (!wp.checkedIn && next.checkedIn && !next.checkedInAt) safePatch.checkedInAt = nowHHMM()
    if (!next.checkedIn) safePatch.checkedInAt = undefined
    Object.assign(wp, safePatch)
    if (routeAffected) { day.routeDrawn = false; clearRouteDiff() }
    state.selectedWaypointId = wp.id
    showToast(`已更新「${wp.name}」信息`)
    return true
  }

  async function addStop(
    regionName: string,
    scope: MapScope,
    startDate: string,
    explicitCenter?: { lng: number; lat: number },
    customTitle?: string,
    signal?: AbortSignal
  ): Promise<boolean> {
    const cityCheck = validateField(regionName, 'cityName', { required: true })
    if (!cityCheck.ok) { showToast(cityCheck.error); return false }
    const titleCheck = validateField(customTitle || '', 'tripTitle', { required: false })
    if (!titleCheck.ok) { showToast(titleCheck.error); return false }
    if (!isValidIsoDate(startDate)) { showToast('请选择有效的开始日期'); return false }

    const prevTrip = state.trip
    const prevMode = state.settings.mapMode
    const prevStop = state.trip.stops[state.trip.stops.length - 1]
    const prevLastDate = prevStop?.days[prevStop.days.length - 1]?.date

    const safeScope: MapScope = scope === 'province' ? 'province' : 'city'
    const name = cityCheck.value
    const resolved = await resolveRegionOnlineOrPreset(name, safeScope, explicitCenter)
    if (signal?.aborted || state.trip !== prevTrip || state.settings.mapMode !== prevMode ||
      state.trip.stops[state.trip.stops.length - 1] !== prevStop ||
      prevStop?.days[prevStop.days.length - 1]?.date !== prevLastDate) return false
    if (!resolved.ok) { showToast(resolved.error); return false }

    const autoSwitchToAmap = prevMode === 'tactical' && hasAmapAvailable.value &&
      resolved.verified && !isFictionalCityName(name) && isAmapValidCoord(resolved.center.lng, resolved.center.lat)
    const replaceTrip = autoSwitchToAmap && !validateTripStaticForAmap(state.trip).ok

    if (!replaceTrip) {
      if (state.trip.stops.length >= SECURITY_CONFIG.limits.maxStopsPerTrip) {
        showToast(`单次行程最多添加 ${SECURITY_CONFIG.limits.maxStopsPerTrip} 个城市/区域站点`)
        return false
      }
      if (prevLastDate && startDate < prevLastDate) {
        showToast(`开始日期 (${startDate}) 不能早于上一站「${prevStop.name}」的最后一天 (${prevLastDate})`)
        return false
      }
    }

    const ts = Date.now()
    const newStop: RegionStop = {
      id: `stop_${ts}_${replaceTrip ? 1 : state.trip.stops.length + 1}`, name,
      title: titleCheck.value || sliceChars(`${name}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength),
      scope: safeScope, center: resolved.center, days: [makeDay(name, 1, startDate, ts)]
    }
    if (autoSwitchToAmap && !promoteToAmap()) return false
    if (replaceTrip) {
      state.trip = { id: `trip_${ts}`, createdAt: startDate, stops: [newStop] }
    } else {
      state.trip.stops.push(newStop)
    }
    selectStopDay(newStop.id, newStop.days[0].id, true)
    showToast(
      autoSwitchToAmap
        ? `已自动切换至高德地图并新增${safeScope === 'province' ? '省级' : '城市'}站点「${name}」(${startDate})`
        : `已新增${safeScope === 'province' ? '省级' : '城市'}站点「${name}」(${startDate})`
    )
    return true
  }

  async function updateStop(
    stopId: string,
    patch: { name: string; scope: MapScope; startDate: string; title?: string; center?: { lng: number; lat: number } },
    signal?: AbortSignal
  ): Promise<boolean> {
    const stopIdx = state.trip.stops.findIndex(s => s.id === stopId)
    if (stopIdx < 0) return false
    const stop = state.trip.stops[stopIdx]
    const prevMode = state.settings.mapMode
    const cityCheck = validateField(patch.name, 'cityName', { required: true })
    if (!cityCheck.ok) { showToast(cityCheck.error); return false }
    const titleCheck = validateField(patch.title || '', 'tripTitle', { required: false })
    if (!titleCheck.ok) { showToast(titleCheck.error); return false }
    if (!isValidIsoDate(patch.startDate)) { showToast('请选择有效的开始日期'); return false }

    if (stopIdx > 0) {
      const prev = state.trip.stops[stopIdx - 1], prevLast = prev.days[prev.days.length - 1]?.date
      if (prevLast && patch.startDate < prevLast) {
        showToast(`开始日期 (${patch.startDate}) 不能早于上一站「${prev.name}」的最后一天 (${prevLast})`)
        return false
      }
    }

    const safeScope: MapScope = patch.scope === 'province' ? 'province' : 'city', name = cityCheck.value
    const regionChanged = name !== stop.name || safeScope !== stop.scope
    let nextCenter = stop.center
    let verifiedRealRegion = false
    if (regionChanged || patch.center) {
      const resolved = await resolveRegionOnlineOrPreset(name, safeScope, patch.center)
      if (signal?.aborted || state.settings.mapMode !== prevMode || state.trip.stops[stopIdx] !== stop) return false
      if (!resolved.ok) { showToast(resolved.error); return false }
      nextCenter = resolved.center
      verifiedRealRegion = resolved.verified
    }
    const otherStopsValid = state.trip.stops.every((s, i) => i === stopIdx || validateTripStaticForAmap({ ...state.trip, stops: [s] }).ok)
    const autoSwitchToAmap = prevMode === 'tactical' && hasAmapAvailable.value &&
      regionChanged && verifiedRealRegion && !isFictionalCityName(name) &&
      !!nextCenter && isAmapValidCoord(nextCenter.lng, nextCenter.lat) && otherStopsValid
    if (autoSwitchToAmap && !promoteToAmap()) return false
    if (nextCenter) stop.center = nextCenter
    stop.name = name; stop.scope = safeScope
    stop.title = titleCheck.value || sliceChars(`${name}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength)
    if (regionChanged) {
      stop.days = [makeDay(name, 1, patch.startDate)]
      if (state.activeStopId === stop.id) selectStopDay(stop.id, stop.days[0].id)
    } else {
      stop.days.forEach((d, i) => { d.date = addDaysIso(patch.startDate, i) })
    }
    cascadeStops(stopIdx)
    if (stopIdx === 0) state.trip.createdAt = patch.startDate
    state.replayTick++
    showToast(
      autoSwitchToAmap
        ? `已自动切换至高德地图并更新站点「${stop.name}」`
        : regionChanged ? `已更新站点「${stop.name}」并重置为空白日程` : `已更新站点「${stop.name}」`
    )
    return true
  }

  function removeStop(stopId: string) {
    if (state.trip.stops.length <= 1) { showToast('至少保留 1 个目的地站点'); return }
    const idx = state.trip.stops.findIndex(s => s.id === stopId)
    if (idx < 0) return
    const [rm] = state.trip.stops.splice(idx, 1)
    if (state.activeStopId === stopId || !state.trip.stops.some(s => s.id === state.activeStopId)) {
      clearRouteDiff()
      const next = state.trip.stops[Math.min(idx, state.trip.stops.length - 1)]
      state.activeStopId = next.id
      state.activeDayId = next.days[0]?.id || ''
      state.selectedWaypointId = null
    }
    state.replayTick++
    showToast(`已移除站点「${rm.name}」`)
  }

  async function createBlankCityTrip(
    cityName: string,
    daysCount = 1,
    customTitle?: string,
    startDate?: string,
    explicitCenter?: { lng: number; lat: number },
    scope: MapScope = 'city',
    signal?: AbortSignal
  ): Promise<boolean> {
    const cityCheck = validateField(cityName || '厦门', 'cityName', { required: true })
    if (!cityCheck.ok) { showToast(cityCheck.error); return false }
    const name = cityCheck.value

    const titleCheck = validateField(customTitle || '', 'tripTitle', { required: false })
    if (!titleCheck.ok) { showToast(titleCheck.error); return false }

    const previousTrip = state.trip
    const prevMode = state.settings.mapMode
    const resolved = await resolveRegionOnlineOrPreset(name, scope, explicitCenter)
    if (signal?.aborted || state.trip !== previousTrip || state.settings.mapMode !== prevMode) return false
    if (!resolved.ok) { showToast(resolved.error); return false }

    const autoSwitchToAmap = prevMode === 'tactical' && hasAmapAvailable.value &&
      resolved.verified && !isFictionalCityName(name) && isAmapValidCoord(resolved.center.lng, resolved.center.lat)
    if (autoSwitchToAmap && !promoteToAmap()) return false

    const baseIso = startDate && isValidIsoDate(startDate) ? startDate : fmtIso(new Date())
    const clampedDays = Math.max(
      SECURITY_CONFIG.limits.minInitialDays,
      Math.min(SECURITY_CONFIG.limits.maxInitialDays, Math.round(daysCount) || 1)
    )
    const ts = Date.now()
    const days = Array.from({ length: clampedDays }, (_, i) => makeDay(name, i + 1, addDaysIso(baseIso, i), ts))
    const finalTitle = titleCheck.value || sliceChars(`${name}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength)
    const stop: RegionStop = { id: `stop_${ts}_1`, name, title: finalTitle, scope, center: resolved.center, days }
    state.trip = { id: `trip_${ts}`, createdAt: days[0].date, stops: [stop] }
    selectStopDay(stop.id, days[0].id, true)
    showToast(
      autoSwitchToAmap
        ? `已自动切换至高德地图并新建「${name}」空白${scope === 'province' ? '省级' : '城市'}地图`
        : `已新建「${name}」空白${scope === 'province' ? '省级' : '城市'}地图`
    )
    return true
  }

  function setStopStartDate(iso: string): boolean {
    const stop = activeStop.value
    if (!stop || !isValidIsoDate(iso) || !stop.days.length) { showToast('请选择有效的出发日期'); return false }
    const stopIdx = state.trip.stops.findIndex(s => s.id === stop.id)
    if (stopIdx > 0) {
      const prev = state.trip.stops[stopIdx - 1], prevLast = prev.days[prev.days.length - 1]?.date
      if (prevLast && iso < prevLast) {
        showToast(`「${stop.name}」的开始日期 (${iso}) 不能早于上一站「${prev.name}」的最后一天 (${prevLast})`)
        return false
      }
    }
    stop.days.forEach((d, i) => { d.date = addDaysIso(iso, i) })
    cascadeStops(stopIdx)
    if (stopIdx === 0) state.trip.createdAt = iso
    showToast(`已更新「${stop.name}」开始日期为 ${iso}`)
    return true
  }

  function addDay() {
    const stop = activeStop.value; if (!stop) return
    if (stop.days.length >= SECURITY_CONFIG.limits.maxDaysPerTrip) { showToast(`单站最多支持 ${SECURITY_CONFIG.limits.maxDaysPerTrip} 天`); return }
    const idx = stop.days.length + 1, newDate = addDaysIso(stop.days[0]?.date || fmtIso(new Date()), stop.days.length)
    const day = makeDay(stop.name, idx, newDate)
    stop.days.push(day)
    cascadeStops(state.trip.stops.findIndex(s => s.id === stop.id))
    clearRouteDiff()
    state.activeDayId = day.id; state.selectedWaypointId = null
    showToast(`已为「${stop.name}」新增 Day ${idx} (${newDate})`)
  }

  function removeDay(dayId: string) {
    const stop = activeStop.value; if (!stop) return
    if (stop.days.length <= 1) { showToast('当前站点至少保留 1 天日程'); return }
    const idx = stop.days.findIndex(d => d.id === dayId); if (idx < 0) return
    const first = stop.days[0]?.date || fmtIso(new Date())
    const [rm] = stop.days.splice(idx, 1)
    stop.days.forEach((d, i) => { d.dayIndex = i + 1; d.date = addDaysIso(first, i) })
    if (state.routeDiff?.dayId === dayId) clearRouteDiff()
    if (state.activeDayId === dayId || !stop.days.some(d => d.id === state.activeDayId)) {
      clearRouteDiff()
      state.activeDayId = stop.days[Math.min(idx, stop.days.length - 1)].id
      state.selectedWaypointId = null
    }
    state.replayTick++
    showToast(`已删除「Day ${rm.dayIndex} · ${rm.title}」及其内部地点`)
  }

  async function optimizeCurrentDay(): Promise<string> {
    const day = activeDay.value; if (!day) return '暂无可优化的行程'
    if (day.waypoints.length < 2) {
      const msg = '当前日程至少需要 2 个地点（起点与终点），才能校验并绘制路线。'
      state.routeWarning = { title: '无法绘制路线', message: msg }
      return msg
    }
    const hasStart = day.waypoints.some(w => w.isStart)
    const hasEnd = day.waypoints.some(w => w.isEnd)
    if (!hasStart || !hasEnd) {
      const missing = !hasStart && !hasEnd ? '起点和终点' : !hasStart ? '起点' : '终点'
      const msg = `当前日程尚未设置${missing}。请点击任意地点 → 「编辑」，分别勾选「设为起点」和「设为终点」后，再点击「优化路线」生成路线。`
      state.routeWarning = { title: `请先设置${missing}`, message: msg }
      return msg
    }

    if (day.waypoints.length >= 3) {
      const beforeList = [...day.waypoints]
      const before = beforeList.map(w => w.id).join(',')
      const { optimizeDayWaypoints } = await import('./routeOptimizer')
      if (activeDay.value !== day || before !== day.waypoints.map(w => w.id).join(',') ||
          !day.waypoints.some(w => w.isStart) || !day.waypoints.some(w => w.isEnd)) return '日程已变更，请重新优化'
      const res = optimizeDayWaypoints(day.waypoints)
      day.waypoints = [...res.optimized]
      day.routeDrawn = true
      state.replayTick++
      if (showOnboarding.value && state.onboardingStep === 0) state.onboardingStep = 1
      const changed = before !== day.waypoints.map(w => w.id).join(',')
      const savedKm = Math.max(0, +(res.beforeKm - res.afterKm).toFixed(2))
      const savedPct = res.beforeKm > 0 && savedKm > 0 ? Math.round((savedKm / res.beforeKm) * 100) : 0
      const fixedCount = day.waypoints.filter(w => w.timeConstraint.type === 'hard').length
      clearRouteDiff()
      if (changed) {
        clearTimeout(toastTimer); state.toast = ''
        state.routeDiff = {
          dayId: day.id,
          beforeWaypoints: beforeList,
          beforeKm: res.beforeKm,
          afterKm: res.afterKm,
          savedKm,
          savedPct,
          changed: true,
          fixedCount,
          showGhost: true
        }
        diffGhostTimer = window.setTimeout(() => { if (state.routeDiff?.dayId === day.id) state.routeDiff.showGhost = false }, 3600)
        diffBannerTimer = window.setTimeout(() => { if (state.routeDiff?.dayId === day.id) state.routeDiff = null }, 7200)
      }
      const msg = changed
        ? (res.afterKm < res.beforeKm ? `已为你优化并绘制路线，总路程 ${res.beforeKm} km → ${res.afterKm} km` : `已为你重新安排顺路顺序并绘制路线，总路程 ${res.afterKm} km`)
        : `当前路线已经很顺路，已为你绘制路线（${res.afterKm} km）`
      if (!changed) showToast(msg)
      return msg
    }

    // 2 个地点（起点 + 终点）：按起点在前、终点在后排列并绘制路线
    clearRouteDiff()
    day.waypoints = [...day.waypoints].sort((a, b) => (a.isStart ? -1 : b.isStart ? 1 : a.isEnd ? 1 : -1))
    day.routeDrawn = true
    state.replayTick++
    const km = totalRouteDistanceKm(day.waypoints)
    const msg = `已连接起点与终点并绘制路线（${km} km）`
    showToast(msg)
    return msg
  }

  function undoLastOptimization() {
    const diff = state.routeDiff
    const day = activeDay.value
    if (!diff || !day || diff.dayId !== day.id) return
    const currentById = new Map(day.waypoints.map(w => [w.id, w]))
    const restored = diff.beforeWaypoints.map(w => currentById.get(w.id)).filter((w): w is Waypoint => !!w)
    if (restored.length === day.waypoints.length && diff.beforeWaypoints.length === day.waypoints.length) {
      day.waypoints = restored
      day.routeDrawn = true
      state.replayTick++
      showToast(`已撤销路线优化，恢复为 ${diff.beforeKm} km 原顺序`)
    }
    clearRouteDiff()
  }

  const triggerReplay = () => { clearRouteDiff(); chime([392,523]); state.replayTick++; showToast('正在重播坐标点亮动画') }

  let importSequence = 0
  async function importMarkdown(md: string, signal?: AbortSignal): Promise<{ ok: boolean; error?: string }> {
    const payloadCheck = validateMarkdownPayload(md)
    if (!payloadCheck.ok) { showToast(payloadCheck.error); return { ok: false, error: payloadCheck.error } }

    const seq = ++importSequence, previous = state.trip, mode = state.settings.mapMode
    const cancelled = () => signal?.aborted || seq !== importSequence || state.trip !== previous || mode !== state.settings.mapMode
    const stale = { ok:false, error:'导入已取消' }
    const { parseMarkdownToTripResult } = await import('./markdownParser')
    if (cancelled()) return stale
    const parseRes = parseMarkdownToTripResult(payloadCheck.value, activeCity.value, activeScope.value)
    if (!parseRes.ok) { showToast(parseRes.error); return { ok: false, error: parseRes.error } }
    const parsed = parseRes.trip
    if (!parsed.stops.length) { const error = '未能解析出有效站点与日程，请检查 Markdown 格式'; showToast(error); return { ok: false, error } }
    if (parsed.stops.length > SECURITY_CONFIG.limits.maxStopsPerTrip) {
      const error = `导入失败：单次行程最多支持 ${SECURITY_CONFIG.limits.maxStopsPerTrip} 个站点（当前包含 ${parsed.stops.length} 个）`
      showToast(error); return { ok: false, error }
    }
    for (const s of parsed.stops) {
      if (s.days.length > SECURITY_CONFIG.limits.maxDaysPerTrip) {
        const error = `导入失败：站点「${s.name}」包含 ${s.days.length} 天，超过单站上限（最多 ${SECURITY_CONFIG.limits.maxDaysPerTrip} 天）`
        showToast(error); return { ok: false, error }
      }
      const overDay = s.days.find(d => d.waypoints.length > SECURITY_CONFIG.limits.maxWaypointsPerDay)
      if (overDay) {
        const error = `导入失败：「${s.name}」Day ${overDay.dayIndex} 包含 ${overDay.waypoints.length} 个地点，超过每日上限（最多 ${SECURITY_CONFIG.limits.maxWaypointsPerDay} 个）`
        showToast(error); return { ok: false, error }
      }
    }

    const allWithStop = parsed.stops.flatMap(s => s.days.flatMap(d => d.waypoints.map(w => ({ stop: s, wp: w }))))
    const explicit = parseRes.explicitCoordWpIds
    const missing = allWithStop.filter(({ wp }) => !explicit.has(wp.id))

    const auth = amapAuth.value
    const staticCheck = validateTripStaticForAmap(parsed, explicit)
    const canAutoSwitchToAmap = mode === 'tactical' && auth.mode !== 'none' && staticCheck.ok
    let promotedToAmap = false
    let partialAmapFallback = false

    if (mode === 'amap' || canAutoSwitchToAmap) {
      if (!staticCheck.ok) { showToast(staticCheck.reason); return { ok: false, error: staticCheck.reason } }
      let bad: string[] = []
      if (missing.length) {
        const { searchAmapPoi } = await loadAmap()
        if (cancelled()) return stale
        await Promise.all(missing.map(async ({ stop, wp }) => {
          const poi = await searchAmapPoi(wp.name, stop.name, auth.key, auth.securityCode, stop.scope, auth.serviceHost).catch(() => null)
          if (poi && isAmapValidCoord(poi.lng, poi.lat)) { wp.lng = poi.lng; wp.lat = poi.lat; if (!wp.address) wp.address = sanitizeField(poi.address, 'waypointAddress') } else bad.push(wp.name)
        }))
        if (cancelled()) return stale
      }
      if (bad.length) {
        if (mode === 'amap') {
          const error = `高德底图已拦截导入：以下地点未匹配到当前站点范围内的合法真实坐标：${bad.join('、')}。请核对地名、补充经纬度，或切回「离线模拟地图」模式导入。`
          showToast(`已拦截 ${bad.length} 个未识别地点`); return { ok: false, error }
        }
        partialAmapFallback = true
      } else if (canAutoSwitchToAmap) {
        if (!promoteToAmap()) return { ok: false, error: state.tripSaveWarning }
        promotedToAmap = true
      }
    }

    const cleanTrip = sanitizeTrip(parsed)
    // 导入 MD 时默认不画路线，需由用户点击「优化路线」校验起终点后绘制
    cleanTrip.stops.forEach(s => s.days.forEach(d => { d.routeDrawn = false }))
    clearRouteDiff()
    state.trip = cleanTrip
    if (!promotedToAmap && !partialAmapFallback && mode === 'tactical' && auth.mode !== 'none' && missing.length) {
      void completeCoordinates(state.trip, explicit)
    }
    state.activeStopId = cleanTrip.stops[0]?.id || ''
    state.activeDayId = cleanTrip.stops[0]?.days[0]?.id || ''
    state.selectedWaypointId = null
    state.replayTick++
    const stopSummary = `${cleanTrip.stops.length} 个站点（${cleanTrip.stops.map(s => s.name).join(' → ')}）`
    showToast(
      promotedToAmap
        ? `已自动切换至高德地图并导入 ${stopSummary}，请设置起终点并点击「优化路线」绘制路线`
        : partialAmapFallback
          ? `已导入 ${stopSummary}（部分地点未匹配到高德坐标，暂保留在模拟地图）`
          : `已导入 ${stopSummary}，请设置起终点并点击「优化路线」绘制路线`
    )
    return { ok: true }
  }

  // Work on the sanitized, reactive trip. Ignore late results after a replacement or manual edit.
  async function completeCoordinates(trip:Trip, explicit:Set<string>) {
    const auth = amapAuth.value
    const current = () => state.trip === trip && auth === amapAuth.value
    const pending = trip.stops.flatMap(stop => {
      if (isLosSantosCity(stop.name, stop.days.flatMap(d => d.waypoints))) return []
      return stop.days.flatMap(day => day.waypoints.filter(w => !explicit.has(w.id)).map(wp =>
        ({stop,day,wp,name:wp.name,lng:wp.lng,lat:wp.lat})))
    })
    if (!pending.length) return
    const service = await loadAmap().catch(() => null)
    if (!service || !current()) return
    let count = 0
    await Promise.all(pending.map(async ({stop,day,wp,name,lng,lat}) => {
      const unchanged = () => current() && trip.stops.includes(stop) && stop.days.includes(day) &&
        day.waypoints.includes(wp) && wp.name === name && wp.lng === lng && wp.lat === lat
      if (!unchanged()) return
      const poi = await service.searchAmapPoi(name, stop.name, auth.key, auth.securityCode, stop.scope, auth.serviceHost).catch(() => null)
      if (!poi || !isAmapValidCoord(poi.lng,poi.lat) || !unchanged()) return
      wp.lng = poi.lng
      wp.lat = poi.lat
      if (!wp.address) wp.address = sanitizeField(poi.address, 'waypointAddress')
      day.routeDrawn = false
      if (state.routeDiff?.dayId === day.id) clearRouteDiff()
      count++
    }))
    if (current() && count) showToast(`已通过高德 POI 补全 ${count} 个地点坐标`)
  }

  function resetDemoTrip(): boolean {
    if (!flushTrip(true)) return false
    if (state.settings.mapMode === 'tactical' && readTripRaw(K_TAC) !== tripBaseline.raw) {
      state.tripSaveWarning = '其他标签页已更新行程，请重新加载后再编辑。'
      return false
    }
    clearRouteDiff()
    const demo = createDemoTrip()
    const raw = state.settings.mapMode === 'tactical' ? tripBaseline.raw : readTripRaw(K_TAC)
    state.settings.mapMode = 'tactical'
    state.trip = demo
    beginTripPersistence(raw, demo, true)
    flushTrip()
    state.activeStopId = demo.stops[0].id
    state.activeDayId = demo.stops[0].days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast('已切回离线模拟地图并重置为洛圣都 48H 示例行程')
    return true
  }

  function pushChatMessage(msg: ChatMessage) {
    state.chatMessages.push(msg)
    const max = SECURITY_CONFIG.limits.maxChatMessages
    if (state.chatMessages.length > max) {
      state.chatMessages.splice(1, state.chatMessages.length - max)
    }
  }

  async function sendAiPrompt(text: string) {
    if (state.aiLoading || !activeDay.value) return
    const check = validateField(text, 'aiPrompt', { required: true })
    if (!check.ok) { showToast(check.error); return }
    const q = check.value
    pushChatMessage({ id: `m${Date.now()}`, role: 'user', content: q, timestamp: nowHHMM() })
    const day = activeDay.value, stop = activeStop.value, trip = state.trip
    const assertCurrent = () => {
      if (trip !== state.trip || stop !== activeStop.value || day !== activeDay.value) {
        throw new Error('日程已切换，已停止执行原日程的操作')
      }
    }
    state.aiLoading = true
    try {
      const { runDeepSeekCopilot } = await import('./services/deepseek')
      assertCurrent()
      const res = await runDeepSeekCopilot(q, state.chatMessages.slice(0, -1).map(m => ({ role: m.role, content: m.content })), {
        city: stop.name, scope: stop.scope, currentDay: day, settings: state.settings,
        onAddOrUpdateWaypoint: wp => { assertCurrent(); return addWaypoint(wp, false) },
        onOptimizeCurrentDay: () => { assertCurrent(); return optimizeCurrentDay() }
      })
      pushChatMessage({ id: `m${Date.now() + 1}`, role: 'assistant', content: res.reply, timestamp: nowHHMM(), toolLogs: res.toolLogs })
    } catch (err: any) {
      const errMsg = err?.name === 'AbortError' ? '请求超时，请稍后重试' : (err?.message || '请检查 DeepSeek API Key 与网络连通性')
      pushChatMessage({ id: `m${Date.now() + 1}`, role: 'assistant', content: `规划异常：${errMsg}`, timestamp: nowHHMM() })
    } finally { state.aiLoading = false }
  }

  function readConflictDraft(key: string): { trip: Trip; raw: string } | null {
    if (!key.startsWith(CONFLICT_PREFIX)) return null
    const raw = readTripRaw(key), trip = parseTrip(raw)
    return raw && trip ? { trip, raw } : null
  }
  function removeConflictDraft(key: string) {
    if (!key.startsWith(CONFLICT_PREFIX)) return
    try { localStorage.removeItem(key); state.conflictDrafts = conflictDraftKeys() }
    catch { showToast('无法移除冲突草稿') }
  }

  return {
    state, readConflictDraft, removeConflictDraft, amapAuth, hasAmapAvailable, isUsingPublicAmap, showOnboarding,
    activeStop, activeStopDays, activeDay, activeCity, activeTitle, activeScope, activeCenter, lastStopLastDate,
    activeDayDistanceKm, checkedCount, totalCount, lastCheckedIndex,
    setActiveStop, setActiveDay, toggleTheme, setMapMode, toggleMapMode, toggleKeyStorageMode, clearSensitiveKeys,
    finishOnboarding, setOnboardingStep, restartOnboarding,
    dismissRouteWarning, clearRouteDiff, hideRouteDiffGhost, undoLastOptimization, toggleCheckIn, setStartWaypoint, setEndWaypoint, updateWaypointIcon, removeWaypoint,
    addWaypoint, updateWaypoint, addStop, updateStop, removeStop, createBlankCityTrip, setStopStartDate, addDay, removeDay,
    optimizeCurrentDay, triggerReplay, importMarkdown, resetDemoTrip, sendAiPrompt, showToast
  }
}

const store = createStore()
export const useTripStore = () => store
