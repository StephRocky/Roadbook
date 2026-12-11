import { computed, reactive, watch } from 'vue'
import { createDefaultAmapTrip, isAmapValidCoord, isFictionalCityName, isLosSantosCity, validateTripStaticForAmap } from './amapGuard'
import { findCityPreset, resolveCityCenter } from './cityPresets'
import { createDemoTrip } from './demoData'
import { totalRouteDistanceKm } from './geo'
import {
  isValidGlobalCoord,
  isValidIsoDate,
  safeJsonParse,
  sanitizeIconKey,
  sanitizeSettings,
  sanitizeTimeConstraint,
  sanitizeTrip,
  sliceChars,
  validateField,
  validateMarkdownPayload
} from './inputGuard'
import { SECURITY_CONFIG } from './securityConfig'
import type { ActiveAppMode, AppSettings, ChatMessage, GtaIconKey, Trip, Waypoint } from './types'

const K_TAC = 'waypoint_gta_trip_v3', K_AMAP = 'waypoint_amap_trip_v1', K_SET = 'waypoint_gta_settings_v1', K_SEC = 'waypoint_gta_secrets_v1'
const tripKey = (m: 'tactical' | 'amap') => (m === 'amap' ? K_AMAP : K_TAC)
const loadAmap = () => import('./services/amap')

function parseTrip(raw: string | null): Trip | null {
  const p = safeJsonParse<Trip>(raw, SECURITY_CONFIG.payload.maxStorageTripBytes)
  if (!p?.days?.length || !p.days.every(d => Array.isArray(d?.waypoints))) return null
  const wps = p.days.flatMap(d => d.waypoints)
  if ((p.city || '').includes('洛圣都') && wps.length) {
    const avg = wps.reduce((s, w) => s + Number(w.lng || 0), 0) / wps.length
    if (avg > 70 && avg < 140) p.city = p.title === '我的城市漫游计划' ? '成都' : '自定义城市'
  }
  return sanitizeTrip(p)
}

function loadTrip(mode: 'tactical' | 'amap'): Trip {
  if (mode === 'amap') {
    for (const k of [K_AMAP, K_TAC]) {
      const t = parseTrip(localStorage.getItem(k))
      if (t && t.id !== 'trip_amap_guangzhou_demo_v1' && validateTripStaticForAmap(t).ok) return t
    }
    return createDefaultAmapTrip('广州')
  }
  return parseTrip(localStorage.getItem(K_TAC)) || createDemoTrip()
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
if (initSet.mapMode === 'amap' && !initSet.amapKey.trim()) initSet.mapMode = 'tactical'

const state = reactive({
  trip: loadTrip(initSet.mapMode),
  settings: initSet,
  activeDayId: '',
  selectedWaypointId: '' as string | null,
  viewMode: 'auto' as ActiveAppMode,
  replayTick: 0,
  toast: '',
  aiLoading: false,
  chatMessages: [{ id: 'welcome_1', role: 'assistant', timestamp: '09:00', content: '你好！直接告诉我你想去的地点或时间安排，我会帮你规划更顺路的行程。' }] as ChatMessage[]
})
if (!state.activeDayId && state.trip.days.length) state.activeDayId = state.trip.days[0].id

let toastTimer: number | undefined, persistTimer: number | undefined
function showToast(msg: string) { state.toast = msg; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { state.toast = '' }, 2800) }
const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDaysIso = (base: string, off: number) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date()
  d.setDate(d.getDate() + off); return fmtIso(d)
}

function locateBlankAmap(notify = false) {
  const blankOk = () => state.settings.mapMode === 'amap' && state.trip.days.length === 1 && !state.trip.days[0].waypoints.length
  if (!blankOk() || !state.trip.id.startsWith('trip_amap_blank_')) return
  if (typeof navigator === 'undefined' || !navigator.geolocation) { if (notify) showToast('当前环境不支持定位，已使用「广州」空白行程模板'); return }
  navigator.geolocation.getCurrentPosition(async pos => {
    if (!blankOk() || !state.settings.amapKey.trim()) return
    const lng = +pos.coords.longitude.toFixed(5), lat = +pos.coords.latitude.toFixed(5)
    if (!isAmapValidCoord(lng, lat)) { if (notify) showToast('当前位置不在高德合法区域，已使用「广州」空白行程模板'); return }
    const { reverseGeocodeCity } = await loadAmap()
    const detected = await reverseGeocodeCity(lng, lat, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
    if (!detected || isFictionalCityName(detected) || !blankOk()) return
    const blank = createDefaultAmapTrip(detected); blank.center = { lng, lat }
    state.trip = blank; state.activeDayId = blank.days[0].id; state.selectedWaypointId = null; state.replayTick++
    showToast(`已定位至「${detected}」，已生成当地空白行程模板`)
  }, () => { if (notify) showToast('未获取位置授权，已使用「广州」空白行程模板') }, { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 })
}
if (initSet.mapMode === 'amap' && state.trip.id.startsWith('trip_amap_blank_')) locateBlankAmap(false)

function flushTrip() { clearTimeout(persistTimer); persistTimer = undefined; try { localStorage.setItem(tripKey(state.settings.mapMode), JSON.stringify(state.trip)) } catch {} }
if (typeof window !== 'undefined') window.addEventListener('beforeunload', flushTrip)
watch(() => state.trip, () => { clearTimeout(persistTimer); persistTimer = window.setTimeout(flushTrip, 250) }, { deep: true })
watch(() => state.settings, v => { persistSettings(v); document.documentElement.setAttribute('data-theme', v.mapTheme) }, { deep: true, immediate: true })

export function useTripStore() {
  const activeDay = computed(() => state.trip.days.find(d => d.id === state.activeDayId) || state.trip.days[0])
  const activeDayDistanceKm = computed(() => (activeDay.value ? totalRouteDistanceKm(activeDay.value.waypoints) : 0))
  const checkedCount = computed(() => activeDay.value?.waypoints.filter(w => w.checkedIn).length ?? 0)
  const totalCount = computed(() => activeDay.value?.waypoints.length ?? 0)
  const lastCheckedIndex = computed(() => { let i = -1; activeDay.value?.waypoints.forEach((w, k) => { if (w.checkedIn) i = k }); return i })

  const setActiveDay = (id: string) => { state.activeDayId = id; state.selectedWaypointId = null }
  const toggleTheme = () => { state.settings.mapTheme = state.settings.mapTheme === 'dark' ? 'light' : 'dark' }

  function setMapMode(mode: 'tactical' | 'amap'): boolean {
    if (mode === state.settings.mapMode) return true
    if (mode === 'amap' && !state.settings.amapKey.trim()) { showToast('请先在「设置」中填入高德地图 JS Key 启用真实底图'); return false }
    flushTrip(); state.settings.mapMode = mode; state.trip = loadTrip(mode)
    state.activeDayId = state.trip.days[0]?.id || ''; state.selectedWaypointId = null; state.replayTick++
    if (mode === 'amap' && state.trip.id.startsWith('trip_amap_blank_')) locateBlankAmap(true)
    return true
  }
  const toggleMapMode = () => setMapMode(state.settings.mapMode === 'tactical' ? 'amap' : 'tactical')
  const toggleKeyStorageMode = () => {
    state.settings.keyStorageMode = state.settings.keyStorageMode === 'local' ? 'session' : 'local'
    showToast(state.settings.keyStorageMode === 'session' ? '已切换为「仅本次会话」：关闭标签页后自动清除密钥' : '已切换为「本地持久」：下次打开免重复填写')
  }
  async function clearSensitiveKeys() {
    state.settings.deepseekApiKey = state.settings.amapKey = state.settings.amapSecurityCode = ''
    setMapMode('tactical'); (await loadAmap()).resetAmapLoader()
    try { localStorage.removeItem(K_SEC); sessionStorage.removeItem(K_SEC) } catch {}
    showToast('已清空所有本地保存的密钥并切回离线模拟地图')
  }

  function toggleCheckIn(id: string) {
    const wp = activeDay.value?.waypoints.find(w => w.id === id); if (!wp) return
    wp.checkedIn = !wp.checkedIn; wp.checkedInAt = wp.checkedIn ? nowHHMM() : undefined; state.selectedWaypointId = wp.id
    showToast(wp.checkedIn ? `✓ 已打卡「${wp.name}」 (${wp.checkedInAt})` : `已取消「${wp.name}」打卡`)
  }
  function setAnchor(id: string, role: 'isStart' | 'isEnd') {
    const other = role === 'isStart' ? 'isEnd' : 'isStart'
    activeDay.value?.waypoints.forEach(w => { if (w.id === id) { w[role] = !w[role]; if (w[role]) w[other] = false } else w[role] = false })
    showToast(role === 'isStart' ? '已更新当日出发起点' : '已更新当日抵达终点')
  }
  const setStartWaypoint = (id: string) => setAnchor(id, 'isStart')
  const setEndWaypoint = (id: string) => setAnchor(id, 'isEnd')
  const updateWaypointIcon = (id: string, key: GtaIconKey) => {
    const wp = activeDay.value?.waypoints.find(w => w.id === id)
    if (wp) { wp.iconKey = sanitizeIconKey(key, wp.iconKey); showToast(`已切换「${wp.name}」图标`) }
  }
  const removeWaypoint = (id: string) => { if (!activeDay.value) return; activeDay.value.waypoints = activeDay.value.waypoints.filter(w => w.id !== id); if (state.selectedWaypointId === id) state.selectedWaypointId = null }

  async function addWaypoint(partial: Omit<Waypoint, 'id'>, autoGeocode = false): Promise<boolean> {
    const day = activeDay.value; if (!day) return false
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
    let { lng, lat } = partial
    let address = addrCheck.value
    if ((autoGeocode || !Number.isFinite(lng) || !Number.isFinite(lat)) && !isLosSantosCity(state.trip.city, day.waypoints) && state.settings.amapKey.trim()) {
      const poi = await (await loadAmap()).searchAmapPoi(nameCheck.value, state.trip.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi) { lng = poi.lng; lat = poi.lat; if (!address) address = poi.address.slice(0, SECURITY_CONFIG.fields.waypointAddress.maxLength) }
    }
    if (isAmap) {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) { showToast(`高德底图未检索到「${nameCheck.value}」，请换个关键词、长按地图标点或编辑选点兜底`); return false }
      if (!isAmapValidCoord(lng, lat)) { showToast('高德底图仅支持中国境内合法坐标，已拦截虚拟/越界坐标'); return false }
    } else if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      const base = day.waypoints[day.waypoints.length - 1] || state.trip.center || resolveCityCenter(state.trip.city)
      lng = +(base.lng + (Math.random() - .5) * .024).toFixed(5); lat = +(base.lat + (Math.random() - .5) * .018).toFixed(5)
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
    day.waypoints.push(wp); state.selectedWaypointId = wp.id; showToast(`坐标点「${wp.name}」已点亮`)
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
    if (patch.lng !== undefined && patch.lat !== undefined) {
      if (state.settings.mapMode === 'amap' && !isAmapValidCoord(patch.lng, patch.lat)) { showToast('高德底图仅支持中国境内合法坐标，已拦截虚拟/越界坐标'); return false }
      if (!isValidGlobalCoord(patch.lng, patch.lat)) { showToast('坐标数值超出合法经纬度范围'); return false }
    }
    if (safePatch.isStart) day.waypoints.forEach(w => { if (w.id !== id) w.isStart = false })
    if (safePatch.isEnd) day.waypoints.forEach(w => { if (w.id !== id) w.isEnd = false })
    Object.assign(wp, safePatch)
    if (wp.checkedIn && !wp.checkedInAt) wp.checkedInAt = nowHHMM()
    if (!wp.checkedIn) wp.checkedInAt = undefined
    state.selectedWaypointId = wp.id; showToast(`已更新「${wp.name}」信息`)
    return true
  }

  async function createBlankCityTrip(cityName: string, daysCount = 1, customTitle?: string, startDate?: string, explicitCenter?: { lng: number; lat: number }): Promise<boolean> {
    const cityCheck = validateField(cityName || '厦门', 'cityName', { required: true })
    if (!cityCheck.ok) { showToast(cityCheck.error); return false }
    const city = cityCheck.value

    const titleCheck = validateField(customTitle || '', 'tripTitle', { required: false })
    if (!titleCheck.ok) { showToast(titleCheck.error); return false }

    const isAmap = state.settings.mapMode === 'amap'
    if (isAmap && isFictionalCityName(city)) { showToast(`高德底图仅支持真实城市，已拦截虚构城市「${city}」`); return false }
    if (isAmap && explicitCenter && !isAmapValidCoord(explicitCenter.lng, explicitCenter.lat)) {
      showToast('高德底图仅支持中国境内合法坐标，已拦截越界城市中心')
      return false
    }
    const preset = findCityPreset(city)
    let center = explicitCenter && isAmapValidCoord(explicitCenter.lng, explicitCenter.lat) ? explicitCenter : (preset ? { lng: preset.lng, lat: preset.lat } : resolveCityCenter(city))
    if (!explicitCenter && !preset && !isLosSantosCity(city, [])) {
      let resolvedOnline = false
      if (state.settings.amapKey.trim()) {
        const amapSvc = await loadAmap()
        const cands = await amapSvc.searchAmapCityCandidates(city, state.settings.amapKey, state.settings.amapSecurityCode, 1).catch(() => [])
        if (cands[0] && isAmapValidCoord(cands[0].lng, cands[0].lat)) {
          center = { lng: cands[0].lng, lat: cands[0].lat }
          resolvedOnline = true
        } else {
          const poi = await amapSvc.searchAmapPoi(city, city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
          if (poi && isAmapValidCoord(poi.lng, poi.lat)) {
            center = { lng: poi.lng, lat: poi.lat }
            resolvedOnline = true
          }
        }
      }
      if (isAmap && !resolvedOnline) {
        showToast(`高德底图未识别到真实城市「${city}」，请从搜索候选选择或切回离线模拟地图`)
        return false
      }
    }
    const baseIso = startDate && isValidIsoDate(startDate) ? startDate : fmtIso(new Date())
    const clampedDays = Math.max(
      SECURITY_CONFIG.limits.minInitialDays,
      Math.min(SECURITY_CONFIG.limits.maxInitialDays, Math.round(daysCount) || 1)
    )
    const days = Array.from({ length: clampedDays }, (_, i) => ({
      id: `day_${Date.now()}_${i + 1}`,
      dayIndex: i + 1,
      date: addDaysIso(baseIso, i),
      title: sliceChars(`${city}探索 Day ${i + 1}`, SECURITY_CONFIG.fields.dayTitle.maxLength),
      waypoints: []
    }))
    const finalTitle = titleCheck.value || sliceChars(`${city}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength)
    state.trip = { id: `trip_${Date.now()}`, title: finalTitle, city, center, createdAt: days[0].date, days }
    state.activeDayId = days[0].id; state.selectedWaypointId = null; state.replayTick++
    showToast(`已切换至「${city}」空白地图，可自增点亮地点`)
    return true
  }

  function setTripStartDate(iso: string) {
    if (!isValidIsoDate(iso) || !state.trip.days.length) { showToast('请选择有效的出发日期'); return }
    state.trip.days.forEach((d, i) => { d.date = addDaysIso(iso, i) }); state.trip.createdAt = iso
    showToast(state.trip.days.length > 1 ? `已更新 Day 1 为 ${iso}，后续 ${state.trip.days.length - 1} 天已自动顺延` : `已更新 Day 1 日期为 ${iso}`)
  }

  function addDay() {
    if (state.trip.days.length >= SECURITY_CONFIG.limits.maxDaysPerTrip) {
      showToast(`单次行程最多支持 ${SECURITY_CONFIG.limits.maxDaysPerTrip} 天`)
      return
    }
    const idx = (state.trip.days[state.trip.days.length - 1]?.dayIndex ?? 0) + 1
    const first = state.trip.days[0]?.date || fmtIso(new Date())
    const day = {
      id: `day_${Date.now()}_${idx}`,
      dayIndex: idx,
      date: addDaysIso(first, state.trip.days.length),
      title: sliceChars(`${state.trip.city}探索 Day ${idx}`, SECURITY_CONFIG.fields.dayTitle.maxLength),
      waypoints: []
    }
    state.trip.days.push(day); state.activeDayId = day.id; state.selectedWaypointId = null; showToast(`已新增 Day ${idx}`)
  }

  function removeDay(dayId: string) {
    if (state.trip.days.length <= 1) { showToast('至少保留 1 天日程'); return }
    const idx = state.trip.days.findIndex(d => d.id === dayId); if (idx < 0) return
    const first = state.trip.days[0]?.date || fmtIso(new Date())
    const [rm] = state.trip.days.splice(idx, 1)
    state.trip.days.forEach((d, i) => { d.dayIndex = i + 1; d.date = addDaysIso(first, i) })
    if (state.activeDayId === dayId || !state.trip.days.some(d => d.id === state.activeDayId)) { state.activeDayId = state.trip.days[Math.min(idx, state.trip.days.length - 1)].id; state.selectedWaypointId = null }
    state.replayTick++; showToast(`已删除「Day ${rm.dayIndex} · ${rm.title}」及其内部地点`)
  }

  async function optimizeCurrentDay(): Promise<string> {
    const day = activeDay.value; if (!day) return '暂无可优化的行程'
    if (day.waypoints.length <= 2) {
      const msg = '至少需要 3 个地点才能优化路线'
      showToast(msg); return msg
    }
    const before = day.waypoints.map(w => w.id).join(',')
    const { optimizeDayWaypoints } = await import('./routeOptimizer')
    const res = optimizeDayWaypoints(day.waypoints)
    day.waypoints = [...res.optimized]; state.replayTick++
    const changed = before !== day.waypoints.map(w => w.id).join(',')
    const msg = changed
      ? (res.afterKm < res.beforeKm ? `已为你优化路线，总路程 ${res.beforeKm} km → ${res.afterKm} km` : `已为你重新安排顺路顺序，总路程 ${res.afterKm} km`)
      : '当前路线已经很顺路了'
    showToast(msg); return msg
  }

  const triggerReplay = () => { state.replayTick++; showToast('正在重播坐标点亮动画') }

  async function importMarkdown(md: string): Promise<{ ok: boolean; error?: string }> {
    const payloadCheck = validateMarkdownPayload(md)
    if (!payloadCheck.ok) { showToast(payloadCheck.error); return { ok: false, error: payloadCheck.error } }

    const { parseMarkdownToTrip } = await import('./markdownParser')
    const parsed = parseMarkdownToTrip(payloadCheck.value, state.trip.city)
    if (!parsed.days.length) { const error = '未能解析出有效日程，请检查 Markdown 格式'; showToast(error); return { ok: false, error } }
    if (parsed.days.length > SECURITY_CONFIG.limits.maxDaysPerTrip) {
      const error = `导入失败：单次行程最多支持 ${SECURITY_CONFIG.limits.maxDaysPerTrip} 天（当前包含 ${parsed.days.length} 天）`
      showToast(error); return { ok: false, error }
    }
    const overDay = parsed.days.find(d => d.waypoints.length > SECURITY_CONFIG.limits.maxWaypointsPerDay)
    if (overDay) {
      const error = `导入失败：Day ${overDay.dayIndex} 包含 ${overDay.waypoints.length} 个地点，超过每日上限（最多 ${SECURITY_CONFIG.limits.maxWaypointsPerDay} 个）`
      showToast(error); return { ok: false, error }
    }

    const all = parsed.days.flatMap(d => d.waypoints)
    const coordLines = payloadCheck.value.split(/\r?\n/).filter(l => /\(-?\d+\.\d+\s*,\s*-?\d+\.\d+\)/.test(l))
    const explicit = new Set(all.filter(w => coordLines.some(l => l.includes(w.name))).map(w => w.id))
    const missing = all.filter(w => !explicit.has(w.id))

    if (state.settings.mapMode === 'amap') {
      const chk = validateTripStaticForAmap(parsed, explicit)
      if (!chk.ok) { showToast(chk.reason); return { ok: false, error: chk.reason } }
      if (missing.length) {
        const { searchAmapPoi } = await loadAmap(), bad: string[] = []
        await Promise.all(missing.map(async w => {
          const poi = await searchAmapPoi(w.name, parsed.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
          if (poi && isAmapValidCoord(poi.lng, poi.lat)) { w.lng = poi.lng; w.lat = poi.lat; if (!w.address) w.address = poi.address } else bad.push(w.name)
        }))
        if (bad.length) {
          const error = `高德底图已拦截导入：以下地点未匹配到中国境内合法真实坐标：${bad.join('、')}。请核对地名、补充经纬度，或切回「离线模拟地图」模式导入。`
          showToast(`已拦截 ${bad.length} 个未识别地点`); return { ok: false, error }
        }
      }
    } else if (state.settings.amapKey.trim() && !isLosSantosCity(parsed.city, all) && missing.length) {
      loadAmap().then(({ searchAmapPoi }) =>
        Promise.all(missing.map(async w => {
          const poi = await searchAmapPoi(w.name, parsed.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
          if (poi) { w.lng = poi.lng; w.lat = poi.lat; if (!w.address) w.address = poi.address }
        })).then(() => { state.replayTick++; showToast(`已通过高德 POI 补全 ${missing.length} 个地点坐标`) })
      )
    }

    const cleanTrip = sanitizeTrip(parsed)
    state.trip = cleanTrip; state.activeDayId = cleanTrip.days[0].id; state.selectedWaypointId = null; state.replayTick++
    showToast(`已导入「${cleanTrip.title}」(${cleanTrip.days.length} 天)`)
    return { ok: true }
  }

  function resetDemoTrip() {
    const demo = createDemoTrip()
    try { localStorage.setItem(K_TAC, JSON.stringify(demo)) } catch {}
    state.settings.mapMode = 'tactical'; state.trip = demo; state.activeDayId = demo.days[0].id; state.selectedWaypointId = null; state.replayTick++
    showToast('已切回离线模拟地图并重置为洛圣都 48H 示例行程')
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
    state.aiLoading = true
    try {
      const { runDeepSeekCopilot } = await import('./services/deepseek')
      const res = await runDeepSeekCopilot(q, state.chatMessages.slice(0, -1).map(m => ({ role: m.role, content: m.content })), {
        city: state.trip.city, currentDay: activeDay.value, settings: state.settings,
        onAddOrUpdateWaypoint: wp => addWaypoint(wp, false), onOptimizeCurrentDay: optimizeCurrentDay
      })
      pushChatMessage({ id: `m${Date.now() + 1}`, role: 'assistant', content: res.reply, timestamp: nowHHMM(), toolLogs: res.toolLogs })
    } catch (err: any) {
      const errMsg = err?.name === 'AbortError' ? '请求超时，请稍后重试' : (err?.message || '请检查 DeepSeek API Key 与网络连通性')
      pushChatMessage({ id: `m${Date.now() + 1}`, role: 'assistant', content: `规划异常：${errMsg}`, timestamp: nowHHMM() })
    } finally { state.aiLoading = false }
  }

  return {
    state, activeDay, activeDayDistanceKm, checkedCount, totalCount, lastCheckedIndex,
    setActiveDay, toggleTheme, setMapMode, toggleMapMode, toggleKeyStorageMode, clearSensitiveKeys,
    toggleCheckIn, setStartWaypoint, setEndWaypoint, updateWaypointIcon, removeWaypoint,
    addWaypoint, updateWaypoint, createBlankCityTrip, setTripStartDate, addDay, removeDay,
    optimizeCurrentDay, triggerReplay, importMarkdown, resetDemoTrip, sendAiPrompt, showToast
  }
}
