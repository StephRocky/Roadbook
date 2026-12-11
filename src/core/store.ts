import { computed, reactive, watch } from 'vue'
import { isLosSantosCity } from './cityMapData'
import { CITY_PRESETS, resolveCityCenter } from './cityPresets'
import { createDemoTrip } from './demoData'
import { exportTripToMarkdown, parseMarkdownToTrip } from './markdownParser'
import { optimizeDayWaypoints, totalRouteDistanceKm } from './routeOptimizer'
import { resetAmapLoader, searchAmapPoi } from './services/amap'
import type { ActiveAppMode, AppSettings, ChatMessage, GtaIconKey, Trip, Waypoint } from './types'

const K_TRIP = 'waypoint_gta_trip_v3'
const K_SET = 'waypoint_gta_settings_v1'
const K_SEC = 'waypoint_gta_secrets_v1'

function loadTrip(): Trip {
  try {
    const raw = localStorage.getItem(K_TRIP)
    if (raw) {
      const parsed = JSON.parse(raw) as Trip
      if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0 && parsed.days.every((d) => d && Array.isArray(d.waypoints))) {
        // Auto-repair legacy blank template trips that labeled Chengdu coords as 洛圣都
        const allWps = parsed.days.flatMap((d) => d.waypoints)
        if ((parsed.city || '').includes('洛圣都') && allWps.length > 0) {
          const avgLng = allWps.reduce((s, w) => s + w.lng, 0) / allWps.length
          if (avgLng > 70 && avgLng < 140) {
            parsed.city = parsed.title === '我的城市漫游计划' ? '成都' : '自定义城市'
          }
        }
        return parsed
      }
    }
  } catch { /* ignore */ }
  return createDemoTrip()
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

const state = reactive({
  trip: loadTrip(),
  settings: loadSettings(),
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

watch(() => state.trip, (v) => { try { localStorage.setItem(K_TRIP, JSON.stringify(v)) } catch { /* ignore */ } }, { deep: true })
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

  function toggleMapMode() {
    if (state.settings.mapMode === 'tactical') {
      if (!state.settings.amapKey.trim()) return showToast('请先在「设置」中填入高德地图 JS Key 启用真实底图')
      state.settings.mapMode = 'amap'
    } else state.settings.mapMode = 'tactical'
  }

  function toggleKeyStorageMode() {
    state.settings.keyStorageMode = state.settings.keyStorageMode === 'local' ? 'session' : 'local'
    showToast(state.settings.keyStorageMode === 'session' ? '已切换为「仅本次会话」：关闭标签页后自动清除密钥' : '已切换为「本地持久」：下次打开免重复填写')
  }

  function clearSensitiveKeys() {
    state.settings.deepseekApiKey = state.settings.amapKey = state.settings.amapSecurityCode = ''
    state.settings.mapMode = 'tactical'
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

  async function addWaypoint(partial: Omit<Waypoint, 'id'>, autoGeocode = false) {
    const day = activeDay.value
    if (!day) return
    let { lng, lat, address = '' } = partial
    const needGeo = autoGeocode || !Number.isFinite(lng) || !Number.isFinite(lat)
    const inLosSantos = isLosSantosCity(state.trip.city, day.waypoints)
    if (needGeo && !inLosSantos && state.settings.amapKey.trim()) {
      const poi = await searchAmapPoi(partial.name, state.trip.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi) { lng = poi.lng; lat = poi.lat; if (!address) address = poi.address }
    }
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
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
  }

  function updateWaypoint(id: string, patch: Partial<Omit<Waypoint, 'id'>>) {
    const day = activeDay.value
    const wp = day?.waypoints.find((w) => w.id === id)
    if (!day || !wp) return
    if (patch.isStart) day.waypoints.forEach((w) => { if (w.id !== id) w.isStart = false })
    if (patch.isEnd) day.waypoints.forEach((w) => { if (w.id !== id) w.isEnd = false })
    Object.assign(wp, patch)
    if (wp.checkedIn && !wp.checkedInAt) wp.checkedInAt = nowHHMM()
    if (!wp.checkedIn) wp.checkedInAt = undefined
    state.selectedWaypointId = wp.id
    showToast(`已更新「${wp.name}」信息`)
  }

  async function createBlankCityTrip(cityName: string, daysCount = 1, customTitle?: string) {
    const city = cityName.trim() || '厦门'
    let center = resolveCityCenter(city)
    const clean = city.replace(/市$/, '')
    const isPreset = CITY_PRESETS.some((c) => c.name === clean || clean.includes(c.name) || c.name.includes(clean))
    if (!isPreset && !isLosSantosCity(city, []) && state.settings.amapKey.trim()) {
      const poi = await searchAmapPoi(city, city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi) center = { lng: poi.lng, lat: poi.lat }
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

  function importMarkdown(md: string) {
    const parsed = parseMarkdownToTrip(md, state.trip.city)
    if (!parsed.days.length) return showToast('未能解析出有效日程，请检查 Markdown 格式')
    state.trip = parsed
    state.activeDayId = parsed.days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast(`已导入「${parsed.title}」(${parsed.days.length} 天)`)
    const allParsedWps = parsed.days.flatMap((d) => d.waypoints)
    if (state.settings.amapKey.trim() && !isLosSantosCity(parsed.city, allParsedWps)) {
      const coordLines = md.split(/\r?\n/).filter((l) => /\(-?\d+\.\d+\s*,\s*-?\d+\.\d+\)/.test(l))
      const missing = allParsedWps.filter((w) => !coordLines.some((l) => l.includes(w.name)))
      if (missing.length) {
        Promise.all(
          missing.map(async (w) => {
            const poi = await searchAmapPoi(w.name, parsed.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
            if (poi) { w.lng = poi.lng; w.lat = poi.lat; if (!w.address) w.address = poi.address }
          })
        ).then(() => { state.replayTick++; showToast(`已通过高德 POI 补全 ${missing.length} 个地点坐标`) })
      }
    }
  }

  const exportMarkdown = () => exportTripToMarkdown(state.trip)

  function resetDemoTrip() {
    state.trip = createDemoTrip()
    state.activeDayId = state.trip.days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast('已重置为洛圣都 48H 示例行程')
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
    setActiveDay, toggleTheme, toggleMapMode, toggleKeyStorageMode, clearSensitiveKeys,
    toggleCheckIn, setStartWaypoint, setEndWaypoint, updateWaypointIcon, removeWaypoint,
    addWaypoint, updateWaypoint, createBlankCityTrip, addDay,
    optimizeCurrentDay, triggerReplay, importMarkdown, exportMarkdown,
    resetDemoTrip, sendAiPrompt, showToast
  }
}
