import { computed, reactive, watch } from 'vue'
import { createDemoTrip } from './demoData'
import { exportTripToMarkdown, parseMarkdownToTrip } from './markdownParser'
import { optimizeDayWaypoints, totalRouteDistanceKm } from './routeOptimizer'
import { runDeepSeekCopilot } from './services/deepseek'
import { searchAmapPoi } from './services/amap'
import type {
  ActiveAppMode,
  AppSettings,
  ChatMessage,
  GtaIconKey,
  Trip,
  Waypoint
} from './types'

const STORAGE_TRIP_KEY = 'waypoint_gta_trip_v1'
const STORAGE_SETTINGS_KEY = 'waypoint_gta_settings_v1'

function loadTrip(): Trip {
  try {
    const raw = localStorage.getItem(STORAGE_TRIP_KEY)
    if (raw) return JSON.parse(raw) as Trip
  } catch {
    // ignore corrupted storage
  }
  return createDemoTrip()
}

function loadSettings(): AppSettings {
  const defaults: AppSettings = {
    deepseekApiKey: '',
    deepseekBaseUrl: 'https://api.deepseek.com',
    deepseekModel: 'deepseek-chat',
    amapKey: '',
    amapSecurityCode: '',
    mapTheme: 'dark',
    mapMode: 'tactical'
  }
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY)
    if (raw) return { ...defaults, ...JSON.parse(raw) }
  } catch {
    // ignore
  }
  return defaults
}

const state = reactive({
  trip: loadTrip(),
  settings: loadSettings(),
  activeDayId: '',
  selectedWaypointId: '' as string | null,
  viewMode: 'auto' as ActiveAppMode,
  replayTick: 0,
  toast: '' as string,
  aiLoading: false,
  chatMessages: [
    {
      id: 'welcome_1',
      role: 'assistant',
      content: '雷达已上线。把你的零散攻略直接发给我，或告诉我“下午3点要看演出 / 晚上想看夜景”，我会结合高德坐标和时空平衡算法为你排好最优路线。',
      timestamp: '09:00'
    }
  ] as ChatMessage[]
})

if (!state.activeDayId && state.trip.days.length > 0) {
  state.activeDayId = state.trip.days[0].id
}

watch(
  () => state.trip,
  (val) => {
    try {
      localStorage.setItem(STORAGE_TRIP_KEY, JSON.stringify(val))
    } catch {
      // storage full
    }
  },
  { deep: true }
)

watch(
  () => state.settings,
  (val) => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(val))
    } catch {
      // ignore
    }
    document.documentElement.setAttribute('data-theme', val.mapTheme)
  },
  { deep: true, immediate: true }
)

let toastTimer: number | undefined
function showToast(msg: string) {
  state.toast = msg
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    state.toast = ''
  }, 2800)
}

function nowHHMM(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function useTripStore() {
  const activeDay = computed(() => {
    return state.trip.days.find((d) => d.id === state.activeDayId) || state.trip.days[0]
  })

  const activeDayDistanceKm = computed(() => {
    return activeDay.value ? totalRouteDistanceKm(activeDay.value.waypoints) : 0
  })

  const checkedCount = computed(() => {
    return activeDay.value ? activeDay.value.waypoints.filter((w) => w.checkedIn).length : 0
  })

  const totalCount = computed(() => {
    return activeDay.value ? activeDay.value.waypoints.length : 0
  })

  const lastCheckedIndex = computed(() => {
    if (!activeDay.value) return -1
    let idx = -1
    activeDay.value.waypoints.forEach((w, i) => {
      if (w.checkedIn) idx = i
    })
    return idx
  })

  function setActiveDay(dayId: string) {
    state.activeDayId = dayId
    state.selectedWaypointId = null
  }

  function toggleTheme() {
    state.settings.mapTheme = state.settings.mapTheme === 'dark' ? 'light' : 'dark'
  }

  function toggleMapMode() {
    if (state.settings.mapMode === 'tactical') {
      if (!state.settings.amapKey) {
        showToast('请先在「设置」中填入高德地图 JS Key 启用真实底图')
        return
      }
      state.settings.mapMode = 'amap'
    } else {
      state.settings.mapMode = 'tactical'
    }
  }

  function toggleCheckIn(waypointId: string) {
    const day = activeDay.value
    if (!day) return
    const wp = day.waypoints.find((w) => w.id === waypointId)
    if (!wp) return
    wp.checkedIn = !wp.checkedIn
    wp.checkedInAt = wp.checkedIn ? nowHHMM() : undefined
    state.selectedWaypointId = wp.id
    showToast(wp.checkedIn ? `✓ 已打卡「${wp.name}」 (${wp.checkedInAt})` : `已取消「${wp.name}」打卡`)
  }

  function setStartWaypoint(waypointId: string) {
    const day = activeDay.value
    if (!day) return
    day.waypoints.forEach((w) => {
      if (w.id === waypointId) {
        w.isStart = !w.isStart
        if (w.isStart) w.isEnd = false
      } else {
        w.isStart = false
      }
    })
    showToast('已更新当日出发起点')
  }

  function setEndWaypoint(waypointId: string) {
    const day = activeDay.value
    if (!day) return
    day.waypoints.forEach((w) => {
      if (w.id === waypointId) {
        w.isEnd = !w.isEnd
        if (w.isEnd) w.isStart = false
      } else {
        w.isEnd = false
      }
    })
    showToast('已更新当日抵达终点')
  }

  function updateWaypointIcon(waypointId: string, iconKey: GtaIconKey) {
    const day = activeDay.value
    if (!day) return
    const wp = day.waypoints.find((w) => w.id === waypointId)
    if (wp) {
      wp.iconKey = iconKey
      showToast(`已切换「${wp.name}」图标`)
    }
  }

  function removeWaypoint(waypointId: string) {
    const day = activeDay.value
    if (!day) return
    day.waypoints = day.waypoints.filter((w) => w.id !== waypointId)
    if (state.selectedWaypointId === waypointId) state.selectedWaypointId = null
  }

  async function addWaypoint(partial: Omit<Waypoint, 'id'>, autoGeocode = false) {
    const day = activeDay.value
    if (!day) return
    let lng = partial.lng
    let lat = partial.lat
    let address = partial.address || ''

    if (autoGeocode && state.settings.amapKey) {
      const poi = await searchAmapPoi(partial.name, state.trip.city, state.settings.amapKey, state.settings.amapSecurityCode).catch(() => null)
      if (poi) {
        lng = poi.lng
        lat = poi.lat
        address = poi.address
      }
    }

    const wp: Waypoint = {
      ...partial,
      id: `wp_${Math.random().toString(36).slice(2, 9)}`,
      lng,
      lat,
      address
    }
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

  function triggerReplay() {
    state.replayTick++
    showToast('正在重播坐标点亮动画')
  }

  function importMarkdown(md: string) {
    const parsed = parseMarkdownToTrip(md, state.trip.city)
    if (parsed.days.length === 0) {
      showToast('未能解析出有效日程，请检查 Markdown 格式')
      return
    }
    state.trip = parsed
    state.activeDayId = parsed.days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast(`已导入「${parsed.title}」(${parsed.days.length} 天)`)
  }

  function exportMarkdown(): string {
    return exportTripToMarkdown(state.trip)
  }

  function resetDemoTrip() {
    state.trip = createDemoTrip()
    state.activeDayId = state.trip.days[0].id
    state.selectedWaypointId = null
    state.replayTick++
    showToast('已重置为成都 48H 示例行程')
  }

  async function sendAiPrompt(text: string) {
    const trimmed = text.trim()
    if (!trimmed || state.aiLoading || !activeDay.value) return

    state.chatMessages.push({
      id: `msg_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: nowHHMM()
    })

    state.aiLoading = true
    try {
      const history = state.chatMessages.slice(0, -1).map((m) => ({
        role: m.role,
        content: m.content
      }))
      const result = await runDeepSeekCopilot(trimmed, history, {
        city: state.trip.city,
        currentDay: activeDay.value,
        settings: state.settings,
        onAddOrUpdateWaypoint: (wp) => {
          addWaypoint(wp, false)
        },
        onOptimizeCurrentDay: () => optimizeCurrentDay()
      })
      state.chatMessages.push({
        id: `msg_${Date.now() + 1}`,
        role: 'assistant',
        content: result.reply,
        timestamp: nowHHMM(),
        toolLogs: result.toolLogs
      })
    } catch (err: any) {
      state.chatMessages.push({
        id: `msg_${Date.now() + 1}`,
        role: 'assistant',
        content: `调度异常：${err?.message || '请检查 DeepSeek API Key 与网络连通性'}`,
        timestamp: nowHHMM()
      })
    } finally {
      state.aiLoading = false
    }
  }

  return {
    state,
    activeDay,
    activeDayDistanceKm,
    checkedCount,
    totalCount,
    lastCheckedIndex,
    setActiveDay,
    toggleTheme,
    toggleMapMode,
    toggleCheckIn,
    setStartWaypoint,
    setEndWaypoint,
    updateWaypointIcon,
    removeWaypoint,
    addWaypoint,
    optimizeCurrentDay,
    triggerReplay,
    importMarkdown,
    exportMarkdown,
    resetDemoTrip,
    sendAiPrompt,
    showToast
  }
}
