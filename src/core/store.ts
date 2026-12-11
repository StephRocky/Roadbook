import { computed, reactive, watch } from 'vue'
import { createDemoTrip } from './demoData'
import { exportTripToMarkdown, parseMarkdownToTrip } from './markdownParser'
import { optimizeDayWaypoints, totalRouteDistanceKm } from './routeOptimizer'
import { resetAmapLoader, searchAmapPoi } from './services/amap'
import type { ActiveAppMode, AppSettings, ChatMessage, GtaIconKey, Trip, Waypoint } from './types'

const K_TRIP = 'waypoint_gta_trip_v3'
const K_SET = 'waypoint_gta_settings_v1'
const K_SEC = 'waypoint_gta_secrets_v1'

function loadTrip(): Trip {
  try { const raw = localStorage.getItem(K_TRIP); if (raw) return JSON.parse(raw) } catch { /* ignore */ }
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
    if (autoGeocode && state.settings.amapKey) {
      const poi = await searchAmapPoi(partial.name, state.trip.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi) { lng = poi.lng; lat = poi.lat; address = poi.address }
    }
    const wp: Waypoint = { ...partial, id: `wp_${Math.random().toString(36).slice(2, 9)}`, lng, lat, address }
    day.waypoints.push(wp)
    state.selectedWaypointId = wp.id
    showToast(`坐标点「${wp.name}」已点亮`)
  }

  function optimizeCurrentDay(): string {
    const day = activeDay.value
    if (!day) return '无有效行程'
    const res = optimizeDayWaypoints(day.waypoints)
    day.waypoints = res.optimized
    state.replayTick++
    showToast(res.summary)
    return res.summary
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
    if (state.settings.amapKey.trim()) {
      const coordLines = md.split(/\r?\n/).filter((l) => /\(-?\d+\.\d+\s*,\s*-?\d+\.\d+\)/.test(l))
      const missing = parsed.days.flatMap((d) => d.waypoints).filter((w) => !coordLines.some((l) => l.includes(w.name)))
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
    addWaypoint, optimizeCurrentDay, triggerReplay, importMarkdown, exportMarkdown,
    resetDemoTrip, sendAiPrompt, showToast
  }
}
