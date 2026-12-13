<template>
  <DialogSurface @dismiss="$emit('close')">
    <form class="modal-card liquid-glass-elevated city-modal" @submit.prevent="handleSubmit">
      <div class="modal-head">
        <h3>{{ isEdit ? '编辑当前站点' : '新增站点' }}</h3>
      </div>

      <div class="form-scroll">
        <div class="field">
          <span>地图级别</span>
          <div class="scope-row">
            <button type="button" class="scope-btn" :class="{ active: mapScope === 'city' }" @click="setScope('city')">
              <strong>地级市</strong>
              <small>城市打卡 / 周边游</small>
            </button>
            <button type="button" class="scope-btn" :class="{ active: mapScope === 'province' }" @click="setScope('province')">
              <strong>省级大区</strong>
              <small>新疆 / 川西 / 青甘大环线</small>
            </button>
          </div>
        </div>

        <div class="field">
          <span>{{ mapScope === 'province' ? '目标省份 / 大区 *' : '目标城市 *' }}</span>
          <div class="city-search-row">
            <input
              v-model="city"
              required
              autofocus
              :maxlength="CITY_MAX"
              class="liquid-input"
              :placeholder="mapScope === 'province' ? '输入省/自治区名，如：新疆、四川、青海…' : '输入城市名搜索，如：厦门、广州、大理…'"
              @input="onCityInput"
            />
            <button type="button" class="liquid-btn accent" :disabled="searching || !city.trim()" @click="searchCities">
              {{ searching ? '搜索中…' : '搜索' }}
            </button>
          </div>
          <div v-if="candidates.length" class="city-cand-list">
            <button
              v-for="c in candidates"
              :key="`${c.name}_${c.fullPath}`"
              type="button"
              class="city-cand-item"
              :class="{ active: selectedCandidate?.fullPath === c.fullPath && selectedCandidate?.name === c.name }"
              @click="pickCandidate(c)"
            >
              <strong class="cand-name">{{ c.name }}</strong>
              <span class="cand-path">{{ c.fullPath }}</span>
            </button>
          </div>
          <div v-else-if="searchedEmpty" class="cand-empty">
            {{ mapScope === 'province' ? '未找到匹配的中国省级行政区，请调整关键词重试' : '未找到匹配的中国国内城市，请调整关键词重试' }}
          </div>
        </div>

        <div class="field">
          <div class="date-label-row">
            <span>本站开始日期 *</span>
            <span v-if="minAllowedDate" class="date-rule-hint mono">最早 {{ minAllowedDate }}（允许同日转场）</span>
          </div>

          <div class="glass-date-wrap">
            <button type="button" class="glass-date-trigger" :class="{ open: calOpen, invalid: !!dateOverlapError }" @click="toggleCalendar">
              <span class="cal-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="4" /><path d="M16 2v4M8 2v4M3 10h18" /></svg></span>
              <span class="date-main mono">{{ startDate }}</span>
              <span class="weekday-chip">{{ startWeekday }}</span>
              <span class="chev" :class="{ open: calOpen }">▾</span>
            </button>

            <div v-if="dateOverlapError" class="date-error">{{ dateOverlapError }}</div>

            <transition name="cal-pop">
              <div v-if="calOpen" class="cal-panel">
                <div class="cal-quick-row">
                  <button
                    v-for="[l, iso] in quickDates"
                    :key="l"
                    type="button"
                    class="cal-quick-btn"
                    :class="{ active: startDate === iso }"
                    :disabled="isDateDisabled(iso)"
                    @click="pickIso(iso)"
                  >{{ l }}</button>
                </div>
                <div class="cal-nav">
                  <button type="button" class="cal-nav-btn" aria-label="上个月" @click="shiftMonth(-1)">‹</button>
                  <span class="cal-month-title mono">{{ viewYear }} 年 {{ String(viewMonth + 1).padStart(2, '0') }} 月</span>
                  <button type="button" class="cal-nav-btn" aria-label="下个月" @click="shiftMonth(1)">›</button>
                </div>
                <div class="cal-weekdays"><span v-for="w in WEEKDAYS" :key="w">{{ w }}</span></div>
                <div class="cal-grid">
                  <button
                    v-for="cell in calendarCells"
                    :key="cell.iso"
                    type="button"
                    class="cal-cell mono"
                    :class="{ muted: !cell.inMonth, today: cell.iso === todayIso, selected: cell.iso === startDate, disabled: isDateDisabled(cell.iso) }"
                    :disabled="isDateDisabled(cell.iso)"
                    @click="pickIso(cell.iso)"
                  >{{ cell.day }}</button>
                </div>
              </div>
            </transition>
          </div>
        </div>

        <label class="field">
          <div class="field-label-row">
            <span>站点标题（可选）</span>
            <span class="char-count mono" :class="{ limit: titleLen >= TITLE_MAX }">{{ titleLen }}/{{ TITLE_MAX }}</span>
          </div>
          <input v-model="title" :maxlength="TITLE_MAX" class="liquid-input" :placeholder="`${city.trim() || '目的地'}行程`" />
        </label>
      </div>

      <div v-if="stopLimitReached" class="date-error">已达到单次行程站点数量上限（最多 {{ MAX_STOPS }} 个站点），请先移除部分站点再新增。</div>

      <div class="footer-row">
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
        <button type="submit" class="liquid-pill primary" :disabled="loading || !city.trim() || !!dateOverlapError || stopLimitReached">
          {{ loading ? '正在定位地区…' : isEdit ? '保存修改' : '＋ 添加站点' }}
        </button>
      </div>
    </form>

    <ConfirmModal
      v-if="confirmOpen"
      title="确认修改当前站点？"
      :message="editConfirmMessage"
      confirm-text="确认清空并保存"
      cancel-text="取消"
      @confirm="confirmEditSubmit"
      @cancel="confirmOpen = false"
    />
  </DialogSurface>
</template>

<script setup lang="ts">
import DialogSurface from './DialogSurface.vue'
import { computed, onBeforeUnmount, ref } from 'vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import { validateTripStaticForAmap } from '@/core/amapGuard'
import { searchCityPresets, searchProvincePresets } from '@/core/cityPresets'
import { countChars, isValidIsoDate, validateField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import type { CityCandidate } from '@/core/services/amap'
import { useLifetime } from '@/core/useLifetime'
import { useTripStore } from '@/core/store'
import type { MapScope } from '@/core/types'

const props = withDefaults(defineProps<{ mode?: 'add' | 'edit' }>(), { mode: 'add' })
const emit = defineEmits<{ (e: 'close'): void }>()

const signal = useLifetime()
const store = useTripStore()
const isEdit = computed(() => props.mode === 'edit')
const CITY_MAX = SECURITY_CONFIG.fields.cityName.maxLength
const TITLE_MAX = SECURITY_CONFIG.fields.tripTitle.maxLength
const MAX_STOPS = SECURITY_CONFIG.limits.maxStopsPerTrip
const willAutoReplaceDemoTrip = computed(() =>
  !isEdit.value
  && store.state.settings.mapMode === 'tactical'
  && store.hasAmapAvailable.value
  && !validateTripStaticForAmap(store.state.trip).ok
)
const stopLimitReached = computed(() => !isEdit.value && !willAutoReplaceDemoTrip.value && store.state.trip.stops.length >= MAX_STOPS)
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'], CN_WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseIso = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date() }
const offsetIso = (base: string, delta: number) => { const d = parseIso(base); d.setDate(d.getDate() + delta); return fmtIso(d) }

const todayDate = new Date(), todayIso = fmtIso(todayDate)
const wd = todayDate.getDay()

const activeStopIdx = computed(() => store.state.trip.stops.findIndex(s => s.id === store.activeStop.value?.id))
const prevStopForConstraint = computed(() => {
  if (!isEdit.value) {
    if (willAutoReplaceDemoTrip.value) return null
    return store.state.trip.stops[store.state.trip.stops.length - 1] || null
  }
  return activeStopIdx.value > 0 ? store.state.trip.stops[activeStopIdx.value - 1] : null
})
const minAllowedDate = computed(() => {
  const prev = prevStopForConstraint.value
  return prev?.days[prev.days.length - 1]?.date || ''
})

const mapScope = ref<MapScope>(isEdit.value ? store.activeScope.value : 'city')
const city = ref(isEdit.value ? store.activeCity.value : '')
const title = ref(isEdit.value ? store.activeTitle.value : '')
const startDate = ref(
  isEdit.value
    ? store.activeStopDays.value[0]?.date || todayIso
    : minAllowedDate.value ? offsetIso(minAllowedDate.value, 1) : todayIso
)

const titleLen = computed(() => countChars(title.value))
const loading = ref(false), calOpen = ref(false), confirmOpen = ref(false)
const willResetSchedule = computed(() => {
  if (!isEdit.value || !store.activeStop.value) return false
  const orig = store.activeStop.value
  return mapScope.value !== orig.scope || city.value.trim() !== orig.name
})
const editConfirmMessage = computed(() => {
  const stopName = store.activeStop.value?.name || '当前站点'
  const days = store.activeStopDays.value
  const wpCount = days.reduce((sum, d) => sum + d.waypoints.length, 0)
  return `修改站点地址或地图级别后，将清空「${stopName}」下现有的全部日程与行程地点（共 ${days.length} 天 / ${wpCount} 个地点），并重置为空白 Day 1，此操作无法撤销。`
})
const initD = parseIso(startDate.value), viewYear = ref(initD.getFullYear()), viewMonth = ref(initD.getMonth())

const searching = ref(false), searchedEmpty = ref(false)
const candidates = ref<CityCandidate[]>([]), selectedCandidate = ref<CityCandidate | null>(null)
let searchTimer: number | undefined, searchSeq = 0

const quickDates = computed<[string, string][]>(() =>
  minAllowedDate.value
    ? [
        ['同日转场', minAllowedDate.value],
        ['次日衔接', offsetIso(minAllowedDate.value, 1)],
        ['间隔一天', offsetIso(minAllowedDate.value, 2)]
      ]
    : [
        ['今天', todayIso],
        ['明天', offsetIso(todayIso, 1)],
        ['本周末', offsetIso(todayIso, wd === 6 ? 0 : wd === 0 ? 6 : 6 - wd)]
      ]
)

const isDateDisabled = (iso: string) => !!minAllowedDate.value && iso < minAllowedDate.value
const dateOverlapError = computed(() => {
  if (!minAllowedDate.value || startDate.value >= minAllowedDate.value) return ''
  return `不能早于上一站「${prevStopForConstraint.value?.name || ''}」的最后一天 (${minAllowedDate.value})`
})

function setScope(next: MapScope) {
  if (mapScope.value === next) return
  mapScope.value = next
  city.value = ''
  onCityInput()
}

function onCityInput() {
  searchSeq++
  searching.value = false
  candidates.value = []
  selectedCandidate.value = null
  searchedEmpty.value = false
  clearTimeout(searchTimer)
  const q = city.value.trim()
  if (!q) { candidates.value = []; return }
  searchTimer = window.setTimeout(searchCities, 300)
}

async function searchCities() {
  clearTimeout(searchTimer)
  const check = validateField(city.value, 'cityName', { required: true })
  if (!check.ok) { candidates.value = []; searchedEmpty.value = false; return }
  const q = check.value
  const seq = ++searchSeq
  searching.value = true
  searchedEmpty.value = false
  try {
    let list: CityCandidate[] = []
    if (mapScope.value === 'province') {
      list = searchProvincePresets(q, SECURITY_CONFIG.limits.maxCityCandidates)
        .map(p => ({ name: p.name, province: p.fullName, city: p.name, district: '', fullPath: `${p.fullName} · 省级大区`, lng: p.lng, lat: p.lat }))
    } else if (store.hasAmapAvailable.value) {
      const { isAmapQuotaError, searchAmapCityCandidates } = await import('@/core/services/amap')
      const auth = store.amapAuth.value
      try {
        list = await searchAmapCityCandidates(q, auth.key, auth.securityCode, SECURITY_CONFIG.limits.maxCityCandidates, auth.serviceHost)
      } catch (err) {
        if (isAmapQuotaError(err)) {
          store.showToast('当前体验检索额度已用完，已切换内置城市库；可在设置填入个人高德 Key')
          list = searchCityPresets(q, SECURITY_CONFIG.limits.maxCityCandidates)
            .map(c => ({ name: c.city, province: c.province, city: c.city, district: '', fullPath: c.province === c.city ? c.city : `${c.province} · ${c.city}`, lng: c.lng, lat: c.lat }))
        } else {
          throw err
        }
      }
    } else {
      list = searchCityPresets(q, SECURITY_CONFIG.limits.maxCityCandidates)
        .map(c => ({ name: c.city, province: c.province, city: c.city, district: '', fullPath: c.province === c.city ? c.city : `${c.province} · ${c.city}`, lng: c.lng, lat: c.lat }))
    }
    if (signal.aborted || seq !== searchSeq) return
    candidates.value = list
    searchedEmpty.value = !list.length
  } catch {
    if (seq === searchSeq) { candidates.value = []; searchedEmpty.value = true }
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

function pickCandidate(c: CityCandidate) {
  clearTimeout(searchTimer)
  searchSeq++
  searching.value = false
  selectedCandidate.value = c
  city.value = mapScope.value === 'province' ? c.name : (c.name.replace(/市$/, '') || c.name)
  candidates.value = []
  searchedEmpty.value = false
}

const startWeekday = computed(() => CN_WEEK[parseIso(startDate.value).getDay()])
const calendarCells = computed(() => {
  const first = new Date(viewYear.value, viewMonth.value, 1)
  const gridStart = new Date(viewYear.value, viewMonth.value, 1 - ((first.getDay() + 6) % 7))
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart); d.setDate(gridStart.getDate() + i)
    return { iso: fmtIso(d), day: d.getDate(), inMonth: d.getMonth() === viewMonth.value }
  })
})

const syncView = (iso: string) => { const d = parseIso(iso); viewYear.value = d.getFullYear(); viewMonth.value = d.getMonth() }
const toggleCalendar = () => { if (!calOpen.value) syncView(startDate.value); calOpen.value = !calOpen.value }
const shiftMonth = (delta: number) => { const d = new Date(viewYear.value, viewMonth.value + delta, 1); viewYear.value = d.getFullYear(); viewMonth.value = d.getMonth() }
const pickIso = (iso: string) => { if (isDateDisabled(iso)) return; startDate.value = iso; syncView(iso); calOpen.value = false }

function validateForm(): boolean {
  if (stopLimitReached.value) { store.showToast(`单次行程最多添加 ${MAX_STOPS} 个城市/区域站点`); return false }
  const cityCheck = validateField(city.value, 'cityName', { required: true })
  if (!cityCheck.ok) { store.showToast(cityCheck.error); return false }
  if (!isValidIsoDate(startDate.value)) { store.showToast('请选择有效的开始日期'); return false }
  if (dateOverlapError.value) { store.showToast(dateOverlapError.value); return false }
  const titleCheck = validateField(title.value, 'tripTitle', { required: false })
  if (!titleCheck.ok) { store.showToast(titleCheck.error); return false }
  return true
}

async function executeSubmit() {
  if (loading.value) return
  loading.value = true
  try {
    const center = selectedCandidate.value ? { lng: selectedCandidate.value.lng, lat: selectedCandidate.value.lat } : undefined
    const ok = isEdit.value && store.activeStop.value
      ? await store.updateStop(store.activeStop.value.id, { name: city.value, scope: mapScope.value, startDate: startDate.value, title: title.value, center }, signal)
      : await store.addStop(city.value, mapScope.value, startDate.value, center, title.value, signal)
    if (ok) emit('close')
  } finally { loading.value = false }
}

function handleSubmit() {
  if (loading.value || !validateForm()) return
  if (willResetSchedule.value) {
    confirmOpen.value = true
    return
  }
  executeSubmit()
}

function confirmEditSubmit() {
  confirmOpen.value = false
  executeSubmit()
}
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<style scoped>
.city-modal{max-width:520px}
.scope-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.scope-btn{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:9px 12px;border-radius:12px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);cursor:pointer;transition:all .16s;text-align:left}
.scope-btn strong{font-size:13px}
.scope-btn small{font-size:11px;color:var(--text-secondary)}
.scope-btn.active{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.field-label-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.char-count{font-size:11px;color:var(--text-muted)}
.char-count.limit{color:#FB7185}
.city-search-row{display:flex;gap:8px}
.city-search-row .liquid-input{flex:1;min-width:0}
.city-cand-list{display:flex;flex-direction:column;gap:5px;padding:8px;border-radius:14px;border:1px solid var(--glass-border);background:var(--badge-bg);max-height:190px;overflow-y:auto}
.city-cand-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--divider);background:var(--card-sub-bg);color:var(--text-primary);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
.city-cand-item:hover,.city-cand-item.active{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.cand-name{font-size:13px;font-weight:700;white-space:nowrap}
.cand-path{font-size:11.5px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cand-empty{font-size:11.5px;color:var(--text-muted);padding:4px 2px}
.date-label-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.date-rule-hint{font-size:11px;color:var(--accent-text)}
.glass-date-wrap{display:flex;flex-direction:column;gap:8px}
.glass-date-trigger{width:100%;display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:14px;border:1px solid var(--divider);background:var(--input-bg);color:var(--text-primary);cursor:pointer;transition:border-color .18s,box-shadow .18s}
.glass-date-trigger:hover{border-color:var(--glass-border)}
.glass-date-trigger.open{border-color:var(--gta-gps);box-shadow:0 0 0 3px rgba(168,85,247,.2)}
.glass-date-trigger.invalid{border-color:#FB7185}
.date-error{font-size:11.5px;color:var(--danger-text);padding:6px 10px;border-radius:10px;background:rgba(244,63,94,.14);border:1px solid rgba(244,63,94,.38)}
.cal-ico{display:inline-flex;color:var(--accent-text);flex-shrink:0}
.date-main{font-size:13.5px;font-weight:700;letter-spacing:.2px;white-space:nowrap;flex-shrink:0}
.weekday-chip{padding:2px 7px;border-radius:999px;background:var(--accent-chip-bg);border:1px solid rgba(192,132,252,.32);color:var(--accent-chip-text);font-size:11px;font-weight:700;white-space:nowrap;flex-shrink:0}
.chev{margin-left:auto;font-size:12px;color:var(--text-muted);flex-shrink:0;transition:transform .2s cubic-bezier(.22,1,.36,1)}
.chev.open{transform:rotate(180deg);color:var(--gta-gps)}
.cal-panel{padding:12px;border-radius:18px;border:1px solid var(--glass-border);background:var(--glass-bg-elevated);box-shadow:0 14px 36px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.16);display:flex;flex-direction:column;gap:10px}
.cal-quick-row{display:flex;gap:6px}
.cal-quick-btn{flex:1;padding:5px 8px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:11.5px;font-weight:600;cursor:pointer;transition:all .15s}
.cal-quick-btn:hover:not(:disabled){border-color:var(--glass-border);color:var(--text-primary)}
.cal-quick-btn.active{border-color:rgba(192,132,252,.55);background:rgba(168,85,247,.22);color:var(--text-primary)}
.cal-quick-btn:disabled{opacity:.38;cursor:not-allowed}
.cal-nav{display:flex;align-items:center;justify-content:space-between;padding:0 2px}
.cal-nav-btn{width:28px;height:28px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:16px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.cal-nav-btn:hover{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.cal-month-title{font-size:13px;font-weight:700;letter-spacing:.4px}
.cal-weekdays{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:11px;font-weight:600;color:var(--text-muted)}
.cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.cal-cell{height:34px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--text-primary);font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .14s}
.cal-cell:hover:not(:disabled){background:var(--glass-bg-hover);border-color:var(--glass-border)}
.cal-cell.muted{color:var(--text-muted);opacity:.45}
.cal-cell.disabled{opacity:.25;cursor:not-allowed;text-decoration:line-through}
.cal-cell.today{border-color:rgba(56,189,248,.55);color:#38BDF8}
.cal-cell.selected{background:linear-gradient(135deg,#A855F7,#7C3AED);color:#fff;border-color:rgba(233,213,255,.55);box-shadow:0 4px 14px rgba(168,85,247,.45)}
.cal-pop-enter-active,.cal-pop-leave-active{transition:all .2s cubic-bezier(.22,1,.36,1)}
.cal-pop-enter-from,.cal-pop-leave-to{opacity:0;transform:translateY(-6px) scale(.98)}
</style>
