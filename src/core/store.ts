import { computed, reactive, watch } from 'vue'
import { createDefaultAmapTrip, isAmapValidCoord, isFictionalCityName, validateTripStaticForAmap } from './amapGuard'
import { isLosSantosCity } from './cityMapData'
import { CITY_PRESETS, resolveCityCenter } from './cityPresets'
import { createDemoTrip } from './demoData'
import { exportTripToMarkdown, parseMarkdownToTrip } from './markdownParser'
import { optimizeDayWaypoints, totalRouteDistanceKm } from './routeOptimizer'
import { resetAmapLoader, reverseGeocodeCity, searchAmapPoi } from './services/amap'
import type { ActiveAppMode, AppSettings, ChatMessage, GtaIconKey, Trip, Waypoint } from './types'

const K_TRIP_TACTICAL = 'waypoint_gta_trip_v3'
const K_TRIP_AMAP = 'waypoint_amap_trip_v1'
const K_SET = 'waypoint_gta_settings_v1'
const K_SEC = 'waypoint_gta_secrets_v1'
const tripStorageKey = (mode: 'tactical' | 'amap') => (mode === 'amap' ? K_TRIP_AMAP : K_TRIP_TACTICAL)

function parseStoredTrip(raw: string | null): Trip | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Trip
    if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0 && parsed.days.every((d) => d && Array.isArray(d.waypoints))) {
      const allWps = parsed.days.flatMap((d) => d.waypoints)
      if ((parsed.city || '').includes('洛圣都') && allWps.length > 0) {
        const avgLng = allWps.reduce((s, w) => s + w.lng, 0) / allWps.length
        if (avgLng > 70 && avgLng < 140) {
          parsed.city = parsed.title === '我的城市漫游计划' ? '成都' : '自定义城市'
        }
      }
      return parsed
    }
  } catch { /* ignore */ }
  return null
}

function loadTripForMode(mode: 'tactical' | 'amap'): Trip {
  if (mode === 'amap') {
    const amapTrip = parseStoredTrip(localStorage.getItem(K_TRIP_AMAP))
    if (amapTrip && amapTrip.id !== 'trip_amap_guangzhou_demo_v1' && validateTripStaticForAmap(amapTrip).ok) return amapTrip
    const legacy = parseStoredTrip(localStorage.getItem(K_TRIP_TACTICAL))
    if (legacy && legacy.id !== 'trip_amap_guangzhou_demo_v1' && validateTripStaticForAmap(legacy).ok) return legacy
    return createDefaultAmapTrip('广州')
  }
  return parseStoredTrip(localStorage.getItem(K_TRIP_TACTICAL)) || createDemoTrip()
}

function loadSettings(): AppSettings {
  const def: AppSettings = {
    deepseekApiKey: '', deepseekBaseUrl: 'https://api.deepseek.com', deepseekModel: 'deepseek-chat',
    amapKey: '', amapSecurityCode: '', amapStyleId: '', keyStorageMode: 'local', mapTheme: 'dark', mapMode: 'tactical'
  }
  try {
    const prefs = JSON.parse(localStorage.getItem(K_SET) || '{}')
    const mode: 'local' | 'session' = prefs.keyStorageMode === 'session' ? 'session' : 'local'
    const sec = JSON.parse((mode === 'session' ? sessionStorage : localStorage).getItem(K_SEC) || '{}')
    return {
      ...def, ...prefs, keyStorageMode: mode,
      deepseekApiKey: sec.deepseekApiKey ?? prefs.deepseekApiKey ?? '',
      amapKey: sec.amapKey ?? prefs.amapKey ?? '',
      amapSecurityCode: sec.amapSecurityCode ?? prefs.amapSecurityCode ?? ''
    }
  } catch { return def }
}

function persistSettings(v: AppSettings) {
  try {
    const { deepseekApiKey, amapKey, amapSecurityCode, ...pub } = v
    localStorage.setItem(K_SET, JSON.stringify(pub))
    const payload = JSON.stringify({ deepseekApiKey, amapKey, amapSecurityCode })
    const [keep, drop] = v.keyStorageMode === 'session' ? [sessionStorage, localStorage] : [localStorage, sessionStorage]
    keep.setItem(K_SEC, payload)
    drop.removeItem(K_SEC)
  } catch { /* ignore */ }
}

const initSettings = loadSettings()
if (initSettings.mapMode === 'amap' && !initSettings.amapKey.trim()) initSettings.mapMode = 'tactical'

const state = reactive({
  trip: loadTripForMode(initSettings.mapMode),
  settings: initSettings,
  activeDayId: '',
  selectedWaypointId: '' as string | null,
  viewMode: 'auto' as ActiveAppMode,
  replayTick: 0,
  toast: '',
  aiLoading: false,
  chatMessages: [{
    id: 'welcome_1', role: 'assistant', timestamp: '09:00',
    content: '雷达已上线。把你的零散攻略直接发给我，或告诉我“下午3点要看演出 / 晚上想看夜景”，我会结合高德坐标和时空平衡算法为你排好最优路线。'
  }] as ChatMessage[]
})

if (!state.activeDayId && state.trip.days.length) state.activeDayId = state.trip.days[0].id

function locateAndInitBlankAmapTrip(notifyFallback = false) {
  if (state.settings.mapMode !== 'amap') return
  const isBlank = state.trip.id.startsWith('trip_amap_blank_') && state.trip.days.length === 1 && state.trip.days[0].waypoints.length === 0
  if (!isBlank) return
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    if (notifyFallback) showToast('当前环境不支持定位，已使用「广州」空白行程模板')
    return
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      if (state.settings.mapMode !== 'amap') return
      if (state.trip.days.length !== 1 || state.trip.days[0].waypoints.length > 0) return
      const lng = +pos.coords.longitude.toFixed(5)
      const lat = +pos.coords.latitude.toFixed(5)
      if (!isAmapValidCoord(lng, lat)) {
        if (notifyFallback) showToast('当前位置不在高德合法区域，已使用「广州」空白行程模板')
        return
      }
      if (!state.settings.amapKey.trim()) return
      const detected = await reverseGeocodeCity(lng, lat, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (!detected || isFictionalCityName(detected)) return
      if (state.settings.mapMode !== 'amap' || state.trip.days.length !== 1 || state.trip.days[0].waypoints.length > 0) return
      const blank = createDefaultAmapTrip(detected)
      blank.center = { lng, lat }
      state.trip = blank
      state.activeDayId = blank.days[0].id
      state.selectedWaypointId = null
      state.replayTick++
      showToast(`已定位至「${detected}」，已生成当地空白行程模板`)
    },
    () => {
      if (notifyFallback) showToast('未获取位置授权，已使用「广州」空白行程模板')
    },
    { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 }
  )
}

if (initSettings.mapMode === 'amap' && state.trip.id.startsWith('trip_amap_blank_')) {
  locateAndInitBlankAmapTrip(false)
}

watch(() => state.trip, (v) => { try { localStorage.setItem(tripStorageKey(state.settings.mapMode), JSON.stringify(v)) } catch { /* ignore */ } }, { deep: true })
watch(() => state.settings, (v) => { persistSettings(v); document.documentElement.setAttribute('data-theme', v.mapTheme) }, { deep: true, immediate: true })

let toastTimer: number | undefined
function showToast(msg: string) {
  state.toast = msg
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { state.toast = '' }, 2800)
}

const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

export function useTripStore() {
  const activeDay = computed(() => state.trip.days.find((d) => d.id === state.activeDayId) || state.trip.days[0])
  const activeDayDistanceKm = computed(() => (activeDay.value ? totalRouteDistanceKm(activeDay.value.waypoints) : 0))
  const checkedCount = computed(() => activeDay.value?.waypoints.filter((w) => w.checkedIn).length ?? 0)
  const totalCount = computed(() => activeDay.value?.waypoints.length ?? 0)
  const lastCheckedIndex = computed(() => {
    let idx = -1
    activeDay.value?.waypoints.forEach((w, i) => { if (w.checkedIn) idx = i })
    return idx
  })

  const setActiveDay = (id: string) => { state.activeDayId = id; state.selectedWaypointId = null }
  const toggleTheme = () => { state.settings.mapTheme = state.settings.mapTheme === 'dark' ? 'light' : 'dark' }

  function setMapMode(mode: 'tactical' | 'amap'): boolean {
    if (mode === state.settings.mapMode) return true
    if (mode === 'amap' && !state.settings.amapKey.trim()) {
      showToast('请先在「设置」中填入高德地图 JS Key 启用真实底图')
      return false
    }
    try { localStorage.setItem(tripStorageKey(state.settings.mapMode), JSON.stringify(state.trip)) } catch { /* ignore */ }
    state.settings.mapMode = mode
    state.trip = loadTripForMode(mode)
    state.activeDayId = state.trip.days[0]?.id || ''
    state.selectedWaypointId = null
    state.replayTick++
    if (mode === 'amap' && state.trip.id.startsWith('trip_amap_blank_')) {
      locateAndInitBlankAmapTrip(true)
    }
    return true
  }

  function toggleMapMode() {
    setMapMode(state.settings.mapMode === 'tactical' ? 'amap' : 'tactical')
  }

  function toggleKeyStorageMode() {
    state.settings.keyStorageMode = state.settings.keyStorageMode === 'local' ? 'session' : 'local'
    showToast(state.settings.keyStorageMode === 'session' ? '已切换为「仅本次会话」：关闭标签页后自动清除密钥' : '已切换为「本地持久」：下次打开免重复填写')
  }

  function clearSensitiveKeys() {
    state.settings.deepseekApiKey = state.settings.amapKey = state.settings.amapSecurityCode = ''
    setMapMode('tactical')
    resetAmapLoader()
    try { localStorage.removeItem(K_SEC); sessionStorage.removeItem(K_SEC) } catch { /* ignore */ }
    showToast('已清空所有本地保存的密钥并切回离线底图')
  }

  function toggleCheckIn(id: string) {
    const wp = activeDay.value?.waypoints.find((w) => w.id === id)
    if (!wp) return
    wp.checkedIn = !wp.checkedIn
    wp.checkedInAt = wp.checkedIn ? nowHHMM() : undefined
    state.selectedWaypointId = wp.id
    showToast(wp.checkedIn ? `✓ 已打卡「${wp.name}」 (${wp.checkedInAt})` : `已取消「${wp.name}」打卡`)
  }

  function setAnchor(id: string, role: 'isStart' | 'isEnd') {
    const other = role === 'isStart' ? 'isEnd' : 'isStart'
    activeDay.value?.waypoints.forEach((w) => {
      if (w.id === id) { w[role] = !w[role]; if (w[role]) w[other] = false }
      else w[role] = false
    })
    showToast(role === 'isStart' ? '已更新当日出发起点' : '已更新当日抵达终点')
  }

  const setStartWaypoint = (id: string) => setAnchor(id, 'isStart')
  const setEndWaypoint = (id: string) => setAnchor(id, 'isEnd')

  function updateWaypointIcon(id: string, key: GtaIconKey) {
    const wp = activeDay.value?.waypoints.find((w) => w.id === id)
    if (wp) { wp.iconKey = key; showToast(`已切换「${wp.name}」图标`) }
  }

  function removeWaypoint(id: string) {
    if (!activeDay.value) return
    activeDay.value.waypoints = activeDay.value.waypoints.filter((w) => w.id !== id)
    if (state.selectedWaypointId === id) state.selectedWaypointId = null
  }

  async function addWaypoint(partial: Omit<Waypoint, 'id'>, autoGeocode = false): Promise<boolean> {
    const day = activeDay.value
    if (!day) return false
    const isAmap = state.settings.mapMode === 'amap'
    let { lng, lat, address = '' } = partial
    const needGeo = autoGeocode || !Number.isFinite(lng) || !Number.isFinite(lat)
    const inLosSantos = isLosSantosCity(state.trip.city, day.waypoints)
    if (needGeo && !inLosSantos && state.settings.amapKey.trim()) {
      const poi = await searchAmapPoi(partial.name, state.trip.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi) { lng = poi.lng; lat = poi.lat; if (!address) address = poi.address }
    }
    if (isAmap) {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        showToast(`高德底图未检索到「${partial.name}」，请换个关键词、长按地图标点或编辑选点兜底`)
        return false
      }
      if (!isAmapValidCoord(lng, lat)) {
        showToast('高德底图仅支持中国境内合法坐标，已拦截虚拟/越界坐标')
        return false
      }
    } else if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      const base = day.waypoints[day.waypoints.length - 1] || state.trip.center || resolveCityCenter(state.trip.city)
      lng = +(base.lng + (Math.random() - 0.5) * 0.024).toFixed(5)
      lat = +(base.lat + (Math.random() - 0.5) * 0.018).toFixed(5)
    }
    if (partial.isStart) day.waypoints.forEach((w) => { w.isStart = false })
    if (partial.isEnd) day.waypoints.forEach((w) => { w.isEnd = false })
    const wp: Waypoint = { ...partial, id: `wp_${Math.random().toString(36).slice(2, 9)}`, lng, lat, address }
    day.waypoints.push(wp)
    state.selectedWaypointId = wp.id
    showToast(`坐标点「${wp.name}」已点亮`)
    return true
  }

  function updateWaypoint(id: string, patch: Partial<Omit<Waypoint, 'id'>>): boolean {
    const day = activeDay.value
    const wp = day?.waypoints.find((w) => w.id === id)
    if (!day || !wp) return false
    if (state.settings.mapMode === 'amap' && patch.lng !== undefined && patch.lat !== undefined && !isAmapValidCoord(patch.lng, patch.lat)) {
      showToast('高德底图仅支持中国境内合法坐标，已拦截虚拟/越界坐标')
      return false
    }
    if (patch.isStart) day.waypoints.forEach((w) => { if (w.id !== id) w.isStart = false })
    if (patch.isEnd) day.waypoints.forEach((w) => { if (w.id !== id) w.isEnd = false })
    Object.assign(wp, patch)
    if (wp.checkedIn && !wp.checkedInAt) wp.checkedInAt = nowHHMM()
    if (!wp.checkedIn) wp.checkedInAt = undefined
    state.selectedWaypointId = wp.id
    showToast(`已更新「${wp.name}」信息`)
    return true
  }

  async function createBlankCityTrip(cityName: string, daysCount = 1, customTitle?: string): Promise<boolean> {
    const city = cityName.trim() || '厦门'
    if (state.settings.mapMode === 'amap' && isFictionalCityName(city)) {
      showToast(`高德底图仅支持真实城市，已拦截虚构城市「${city}」`)
      return false
    }
    let center = resolveCityCenter(city)
    const clean = city.replace(/市$/, '')
    const isPreset = CITY_PRESETS.some((c) => c.name === clean || clean.includes(c.name) || c.name.includes(clean))
    if (!isPreset && !isLosSantosCity(city, []) && state.settings.amapKey.trim()) {
      const poi = await searchAmapPoi(city, city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi && isAmapValidCoord(poi.lng, poi.lat)) center = { lng: poi.lng, lat: poi.lat }
    }
    const count = Math.max(1, Math.min(7, Math.round(daysCount) || 1))
    const start = new Date()
    const days = Array.from({ length: count }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      return { id: `day_${Date.now()}_${i + 1}`, dayIndex: i + 1, date: iso, title: `${city}探索 Day ${i + 1}`, waypoints: [] }
    })
    state.trip = {
      id: `trip_${Date.now()}`,
      title: customTitle?.trim() || `${city}自由探索行程`,
      city,
      center,
      createdAt: days[0].date,
      days
    }
    state.activeDayId = days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast(`已切换至「${city}」空白地图，可自增点亮地点`)
    return true
  }

  function addDay() {
    const last = state.trip.days[state.trip.days.length - 1]
    const nextIdx = (last?.dayIndex ?? 0) + 1
    const baseDate = last?.date ? new Date(last.date) : new Date()
    if (!Number.isNaN(baseDate.getTime())) baseDate.setDate(baseDate.getDate() + 1)
    const iso = `${baseDate.getFullYear()}-${String(baseDate.getMonth() + 1).padStart(2, '0')}-${String(baseDate.getDate()).padStart(2, '0')}`
    const day = { id: `day_${Date.now()}_${nextIdx}`, dayIndex: nextIdx, date: iso, title: `${state.trip.city}探索 Day ${nextIdx}`, waypoints: [] }
    state.trip.days.push(day)
    state.activeDayId = day.id
    state.selectedWaypointId = null
    showToast(`已新增 Day ${nextIdx}`)
  }

  function removeDay(dayId: string) {
    if (state.trip.days.length <= 1) {
      showToast('至少保留 1 天日程')
      return
    }
    const idx = state.trip.days.findIndex((d) => d.id === dayId)
    if (idx < 0) return
    const [removed] = state.trip.days.splice(idx, 1)
    state.trip.days.forEach((d, i) => { d.dayIndex = i + 1 })
    if (state.activeDayId === dayId || !state.trip.days.some((d) => d.id === state.activeDayId)) {
      state.activeDayId = state.trip.days[Math.min(idx, state.trip.days.length - 1)].id
      state.selectedWaypointId = null
    }
    state.replayTick++
    showToast(`已删除「Day ${removed.dayIndex} · ${removed.title}」及其内部地点`)
  }

  function optimizeCurrentDay(): string {
    const day = activeDay.value
    if (!day) return '无有效行程'
    const beforeOrder = day.waypoints.map((w) => w.id).join(',')
    const res = optimizeDayWaypoints(day.waypoints)
    day.waypoints = [...res.optimized]
    const afterOrder = day.waypoints.map((w) => w.id).join(',')
    state.replayTick++
    const msg = beforeOrder !== afterOrder ? `行程顺序已重排 · ${res.summary}` : `当前已是较优顺序 · ${res.summary}`
    showToast(msg)
    return msg
  }

  const triggerReplay = () => { state.replayTick++; showToast('正在重播坐标点亮动画') }

  async function importMarkdown(md: string): Promise<{ ok: boolean; error?: string }> {
    const parsed = parseMarkdownToTrip(md, state.trip.city)
    if (!parsed.days.length) {
      const error = '未能解析出有效日程，请检查 Markdown 格式'
      showToast(error)
      return { ok: false, error }
    }
    const allParsedWps = parsed.days.flatMap((d) => d.waypoints)
    const coordLines = md.split(/\r?\n/).filter((l) => /\(-?\d+\.\d+\s*,\s*-?\d+\.\d+\)/.test(l))
    const explicitWpIds = new Set(allParsedWps.filter((w) => coordLines.some((l) => l.includes(w.name))).map((w) => w.id))

    if (state.settings.mapMode === 'amap') {
      const staticCheck = validateTripStaticForAmap(parsed, explicitWpIds)
      if (!staticCheck.ok) {
        showToast(staticCheck.reason)
        return { ok: false, error: staticCheck.reason }
      }
      const missing = allParsedWps.filter((w) => !explicitWpIds.has(w.id))
      if (missing.length) {
        const unresolved: string[] = []
        await Promise.all(
          missing.map(async (w) => {
            const poi = await searchAmapPoi(w.name, parsed.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
            if (poi && isAmapValidCoord(poi.lng, poi.lat)) {
              w.lng = poi.lng; w.lat = poi.lat; if (!w.address) w.address = poi.address
            } else {
              unresolved.push(w.name)
            }
          })
        )
        if (unresolved.length) {
          const error = `高德底图已拦截导入：以下地点未匹配到中国境内合法真实坐标（可能为虚拟地址或名称过泛）：${unresolved.join('、')}。请核对地名、补充经纬度，或切回「离线战术图」模式导入。`
          showToast(`已拦截 ${unresolved.length} 个未识别地点`)
          return { ok: false, error }
        }
      }
    } else if (state.settings.amapKey.trim() && !isLosSantosCity(parsed.city, allParsedWps)) {
      const missing = allParsedWps.filter((w) => !explicitWpIds.has(w.id))
      if (missing.length) {
        Promise.all(
          missing.map(async (w) => {
            const poi = await searchAmapPoi(w.name, parsed.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
            if (poi) { w.lng = poi.lng; w.lat = poi.lat; if (!w.address) w.address = poi.address }
          })
        ).then(() => { state.replayTick++; showToast(`已通过高德 POI 补全 ${missing.length} 个地点坐标`) })
      }
    }

    state.trip = parsed
    state.activeDayId = parsed.days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast(`已导入「${parsed.title}」(${parsed.days.length} 天)`)
    return { ok: true }
  }

  const exportMarkdown = () => exportTripToMarkdown(state.trip)

  function resetDemoTrip() {
    const demo = createDemoTrip()
    try { localStorage.setItem(K_TRIP_TACTICAL, JSON.stringify(demo)) } catch { /* ignore */ }
    state.settings.mapMode = 'tactical'
    state.trip = demo
    state.activeDayId = demo.days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast('已切回离线底图并重置为洛圣都 48H 示例行程')
  }

  async function sendAiPrompt(text: string) {
    const q = text.trim()
    if (!q || state.aiLoading || !activeDay.value) return
    state.chatMessages.push({ id: `m${Date.now()}`, role: 'user', content: q, timestamp: nowHHMM() })
    state.aiLoading = true
    try {
      const { runDeepSeekCopilot } = await import('./services/deepseek')
      const res = await runDeepSeekCopilot(
        q,
        state.chatMessages.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
        {
          city: state.trip.city, currentDay: activeDay.value, settings: state.settings,
          onAddOrUpdateWaypoint: (wp) => addWaypoint(wp, false),
          onOptimizeCurrentDay: optimizeCurrentDay
        }
      )
      state.chatMessages.push({ id: `m${Date.now() + 1}`, role: 'assistant', content: res.reply, timestamp: nowHHMM(), toolLogs: res.toolLogs })
    } catch (err: any) {
      state.chatMessages.push({ id: `m${Date.now() + 1}`, role: 'assistant', content: `调度异常：${err?.message || '请检查 DeepSeek API Key 与网络连通性'}`, timestamp: nowHHMM() })
    } finally {
      state.aiLoading = false
    }
  }

  return {
    state, activeDay, activeDayDistanceKm, checkedCount, totalCount, lastCheckedIndex,
    setActiveDay, toggleTheme, setMapMode, toggleMapMode, toggleKeyStorageMode, clearSensitiveKeys,
    toggleCheckIn, setStartWaypoint, setEndWaypoint, updateWaypointIcon, removeWaypoint,
    addWaypoint, updateWaypoint, createBlankCityTrip, addDay, removeDay,
    optimizeCurrentDay, triggerReplay, importMarkdown, exportMarkdown,
    resetDemoTrip, sendAiPrompt, showToast
  }
}
