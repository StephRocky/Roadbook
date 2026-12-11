<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <form class="modal-card liquid-glass-elevated city-modal" @submit.prevent="handleCreate">
      <div class="modal-head">
        <h3>切换城市与日期</h3>
      </div>

      <div class="form-scroll">
        <div class="field">
          <span>目标城市 *</span>
          <div class="city-search-row">
            <input
              v-model="city"
              required
              autofocus
              :maxlength="CITY_MAX"
              class="liquid-input"
              placeholder="输入城市名搜索，如：厦门、大理、朝阳…"
              @input="onCityInput"
            />
            <button type="button" class="liquid-btn accent" :disabled="searching || !city.trim()" @click="searchCities">
              {{ searching ? '搜索中…' : '🔍 搜索' }}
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
          <div v-else-if="searchedEmpty" class="cand-empty">未找到匹配的中国国内城市，请调整关键词重试</div>
        </div>

        <div class="field">
          <div class="date-label-row">
            <span>出发日期</span>
            <button v-if="startDate !== currentTripStartDate" type="button" class="apply-date-btn" @click="applyDateToCurrentTrip">✓ 仅更新当前行程日期</button>
          </div>

          <div class="glass-date-wrap">
            <button type="button" class="glass-date-trigger" :class="{ open: calOpen }" @click="toggleCalendar">
              <span class="cal-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="4" /><path d="M16 2v4M8 2v4M3 10h18" /></svg></span>
              <span class="date-main mono">{{ startDate }}</span>
              <span class="weekday-chip">{{ startWeekday }}</span>
              <span class="chev" :class="{ open: calOpen }">▾</span>
            </button>

            <transition name="cal-pop">
              <div v-if="calOpen" class="cal-panel">
                <div class="cal-quick-row">
                  <button v-for="[l, iso] in QUICK_DATES" :key="l" type="button" class="cal-quick-btn" :class="{ active: startDate === iso }" @click="pickIso(iso)">{{ l }}</button>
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
                    :class="{ muted: !cell.inMonth, today: cell.iso === todayIso, selected: cell.iso === startDate }"
                    @click="pickIso(cell.iso)"
                  >{{ cell.day }}</button>
                </div>
              </div>
            </transition>
          </div>
        </div>

        <label class="field">
          <div class="field-label-row">
            <span>行程标题（可选）</span>
            <span class="char-count mono" :class="{ limit: titleLen >= TITLE_MAX }">{{ titleLen }}/{{ TITLE_MAX }}</span>
          </div>
          <input v-model="title" :maxlength="TITLE_MAX" class="liquid-input" :placeholder="`${city.trim() || '城市'}行程`" />
        </label>
      </div>

      <div class="footer-row">
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
        <button type="submit" class="liquid-pill primary" :disabled="loading || !city.trim()">
          {{ loading ? '正在定位城市…' : '进入地图' }}
        </button>
      </div>
    </form>

    <ConfirmModal
      v-if="confirmOpen"
      :title="`确认切换至「${city.trim()}」并清空当前行程？`"
      :message="confirmMessage"
      confirm-text="确认清空并切换"
      @confirm="confirmSwitch"
      @cancel="confirmOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import { CITY_PRESETS } from '@/core/cityPresets'
import { countChars, validateField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import type { CityCandidate } from '@/core/services/amap'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
const CITY_MAX = SECURITY_CONFIG.fields.cityName.maxLength
const TITLE_MAX = SECURITY_CONFIG.fields.tripTitle.maxLength
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'], CN_WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseIso = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date() }
const offsetIso = (base: string, delta: number) => { const d = parseIso(base); d.setDate(d.getDate() + delta); return fmtIso(d) }

const todayDate = new Date(), todayIso = fmtIso(todayDate)
const wd = todayDate.getDay()
const QUICK_DATES: [string, string][] = [['今天', todayIso], ['明天', offsetIso(todayIso, 1)], ['本周末', offsetIso(todayIso, wd === 6 ? 0 : wd === 0 ? 6 : 6 - wd)]]

const currentTripStartDate = computed(() => store.state.trip.days[0]?.date || todayIso)
const city = ref(store.state.trip.city || '广州'), startDate = ref(currentTripStartDate.value), title = ref('')
const titleLen = computed(() => countChars(title.value))
const loading = ref(false), confirmOpen = ref(false), calOpen = ref(false)
const initD = parseIso(startDate.value), viewYear = ref(initD.getFullYear()), viewMonth = ref(initD.getMonth())

const searching = ref(false), searchedEmpty = ref(false)
const candidates = ref<CityCandidate[]>([]), selectedCandidate = ref<CityCandidate | null>(null)
let searchTimer: number | undefined, searchSeq = 0

function onCityInput() {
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
    if (store.state.settings.amapKey.trim()) {
      const { searchAmapCityCandidates } = await import('@/core/services/amap')
      list = await searchAmapCityCandidates(q, store.state.settings.amapKey, store.state.settings.amapSecurityCode, SECURITY_CONFIG.limits.maxCityCandidates)
    } else {
      list = CITY_PRESETS
        .filter(c => c.name.includes(q) || c.city.includes(q) || c.province.includes(q))
        .map(c => ({ name: c.city, province: c.province, city: c.city, district: '', fullPath: c.province === c.city ? c.city : `${c.province} · ${c.city}`, lng: c.lng, lat: c.lat }))
    }
    if (seq !== searchSeq) return
    candidates.value = list
    searchedEmpty.value = !list.length
  } catch {
    if (seq === searchSeq) { candidates.value = []; searchedEmpty.value = true }
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

function pickCandidate(c: CityCandidate) {
  selectedCandidate.value = c
  city.value = c.name.replace(/市$/, '') || c.name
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
const pickIso = (iso: string) => { startDate.value = iso; syncView(iso); calOpen.value = false }
const applyDateToCurrentTrip = () => { store.setTripStartDate(startDate.value); emit('close') }

const totalWaypoints = computed(() => store.state.trip.days.reduce((s, d) => s + d.waypoints.length, 0))
const hasExistingTrip = computed(() => totalWaypoints.value > 0 || store.state.trip.days.length > 1)
const confirmMessage = computed(() => `为避免不同城市的地址与坐标错乱，切换至「${city.value.trim()}」将会清空当前全部日程（共 ${store.state.trip.days.length} 天、${totalWaypoints.value} 个地点及路线）。如需保留请先在「行程导入/导出」备份。`)

function validateForm(): boolean {
  const cityCheck = validateField(city.value, 'cityName', { required: true })
  if (!cityCheck.ok) { store.showToast(cityCheck.error); return false }
  const titleCheck = validateField(title.value, 'tripTitle', { required: false })
  if (!titleCheck.ok) { store.showToast(titleCheck.error); return false }
  return true
}
async function executeCreate() {
  if (!validateForm() || loading.value) return
  loading.value = true
  try {
    const center = selectedCandidate.value ? { lng: selectedCandidate.value.lng, lat: selectedCandidate.value.lat } : undefined
    if (await store.createBlankCityTrip(city.value, 1, title.value, startDate.value, center)) emit('close')
  } finally { loading.value = false }
}
const handleCreate = () => { if (loading.value || !validateForm()) return; hasExistingTrip.value ? (confirmOpen.value = true) : executeCreate() }
async function confirmSwitch() { confirmOpen.value = false; await executeCreate() }
onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<style scoped>
.city-modal{max-width:520px}
.field-label-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.char-count{font-size:11px;color:var(--text-muted)}
.char-count.limit{color:#FB7185}
.city-search-row{display:flex;gap:8px}
.city-search-row .liquid-input{flex:1;min-width:0}
.city-cand-list{display:flex;flex-direction:column;gap:5px;padding:8px;border-radius:14px;border:1px solid var(--glass-border);background:var(--badge-bg);max-height:210px;overflow-y:auto}
.city-cand-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid var(--divider);background:rgba(15,23,42,.35);color:var(--text-primary);text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
:global([data-theme="light"]) .city-cand-item{background:rgba(255,255,255,.72)}
.city-cand-item:hover,.city-cand-item.active{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.cand-name{font-size:13px;font-weight:700;white-space:nowrap}
.cand-path{font-size:11.5px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cand-empty{font-size:11.5px;color:var(--text-muted);padding:4px 2px}
.date-label-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.apply-date-btn{padding:3px 10px;border-radius:999px;border:1px solid rgba(52,211,153,.45);background:rgba(16,185,129,.18);color:#34D399;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;transition:all .16s}
.apply-date-btn:hover{background:rgba(16,185,129,.3);transform:translateY(-1px)}
.glass-date-wrap{display:flex;flex-direction:column;gap:8px}
.glass-date-trigger{width:100%;display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:14px;border:1px solid var(--divider);background:var(--input-bg);color:var(--text-primary);cursor:pointer;transition:border-color .18s,box-shadow .18s}
.glass-date-trigger:hover{border-color:var(--glass-border)}
.glass-date-trigger.open{border-color:var(--gta-gps);box-shadow:0 0 0 3px rgba(168,85,247,.2)}
.cal-ico{display:inline-flex;color:#C084FC;flex-shrink:0}
.date-main{font-size:13.5px;font-weight:700;letter-spacing:.2px;white-space:nowrap;flex-shrink:0}
.weekday-chip{padding:2px 7px;border-radius:999px;background:rgba(168,85,247,.18);border:1px solid rgba(192,132,252,.32);color:#E9D5FF;font-size:11px;font-weight:700;white-space:nowrap;flex-shrink:0}
:global([data-theme="light"]) .weekday-chip{color:#6B21A8;background:rgba(168,85,247,.14)}
.chev{margin-left:auto;font-size:12px;color:var(--text-muted);flex-shrink:0;transition:transform .2s cubic-bezier(.22,1,.36,1)}
.chev.open{transform:rotate(180deg);color:var(--gta-gps)}
.cal-panel{padding:12px;border-radius:18px;border:1px solid var(--glass-border);background:var(--glass-bg-elevated);box-shadow:0 14px 36px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.16);display:flex;flex-direction:column;gap:10px}
.cal-quick-row{display:flex;gap:6px}
.cal-quick-btn{flex:1;padding:5px 8px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:11.5px;font-weight:600;cursor:pointer;transition:all .15s}
.cal-quick-btn:hover{border-color:var(--glass-border);color:var(--text-primary)}
.cal-quick-btn.active{border-color:rgba(192,132,252,.55);background:rgba(168,85,247,.22);color:var(--text-primary)}
.cal-nav{display:flex;align-items:center;justify-content:space-between;padding:0 2px}
.cal-nav-btn{width:28px;height:28px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:16px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.cal-nav-btn:hover{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.cal-month-title{font-size:13px;font-weight:700;letter-spacing:.4px}
.cal-weekdays{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:11px;font-weight:600;color:var(--text-muted)}
.cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.cal-cell{height:34px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--text-primary);font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .14s}
.cal-cell:hover{background:var(--glass-bg-hover);border-color:var(--glass-border)}
.cal-cell.muted{color:var(--text-muted);opacity:.45}
.cal-cell.today{border-color:rgba(56,189,248,.55);color:#38BDF8}
.cal-cell.selected{background:linear-gradient(135deg,#A855F7,#7C3AED);color:#fff;border-color:rgba(233,213,255,.55);box-shadow:0 4px 14px rgba(168,85,247,.45)}
.cal-pop-enter-active,.cal-pop-leave-active{transition:all .2s cubic-bezier(.22,1,.36,1)}
.cal-pop-enter-from,.cal-pop-leave-to{opacity:0;transform:translateY(-6px) scale(.98)}
</style>
