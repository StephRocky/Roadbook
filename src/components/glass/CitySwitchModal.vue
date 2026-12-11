<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <form class="modal-card liquid-glass-elevated city-modal" @submit.prevent="handleCreate">
      <div class="modal-head">
        <div>
          <h3>切换城市 · 日期与空白地图</h3>
          <p class="sub">可修改当前行程 Day 1 出发日期（后续日程自动顺延），或切换城市新建空白画布</p>
        </div>
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
      </div>

      <div class="form-scroll">
        <label class="field">
          <span>目标城市 *</span>
          <input v-model="city" required autofocus class="liquid-input" placeholder="输入任意城市名，如：厦门、成都、京都、大理…" />
        </label>

        <div class="field">
          <span>热门城市快捷切换</span>
          <div class="city-grid">
            <button v-for="c in CITY_PRESETS" :key="c.name" type="button" class="city-chip" :class="{ active: city.trim() === c.name }" @click="city = c.name">
              <span>{{ c.name }}</span><small>{{ c.tag }}</small>
            </button>
          </div>
        </div>

        <div class="field">
          <div class="date-label-row">
            <span>Day 1 出发日期（后续天数自动顺延）</span>
            <button v-if="startDate !== currentTripStartDate" type="button" class="apply-date-btn" @click="applyDateToCurrentTrip">✓ 仅更新当前行程日期</button>
          </div>

          <div class="glass-date-wrap">
            <button type="button" class="glass-date-trigger" :class="{ open: calOpen }" @click="toggleCalendar">
              <span class="cal-ico"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="4" /><path d="M16 2v4M8 2v4M3 10h18" /></svg></span>
              <span class="date-main mono">{{ startDate }}</span>
              <span class="weekday-chip">{{ startWeekday }}</span>
              <span v-if="previewSpan > 1" class="range-chip mono">~{{ endDateShort }} · {{ previewSpan }}天</span>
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
                  <button v-for="cell in calendarCells" :key="cell.iso" type="button" class="cal-cell mono" :class="{ muted: !cell.inMonth, today: cell.iso === todayIso, selected: cell.iso === startDate, inRange: cell.inRange, rangeEnd: cell.isRangeEnd }" @click="pickIso(cell.iso)">
                    <span>{{ cell.day }}</span><em v-if="cell.iso === startDate" class="d1-dot">D1</em>
                  </button>
                </div>
              </div>
            </transition>
          </div>
        </div>

        <label class="field">
          <span>行程标题（可选）</span>
          <input v-model="title" class="liquid-input" :placeholder="`${city.trim() || '城市'}自由探索行程`" />
        </label>

        <p class="tip-box">提示：若只想调整当前行程的日期，选好日期后直接点「✓ 仅更新当前行程日期」即可保留全部地点；点击下方主按钮会切换为空白地图并替换当前日程。</p>
      </div>

      <div class="footer-row between">
        <button type="button" class="liquid-btn" @click="restoreLosSantos">回洛圣都示例路线</button>
        <div class="footer-right">
          <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
          <button type="submit" class="liquid-pill primary" :disabled="loading || !city.trim()">
            {{ loading ? '正在定位城市…' : `🗺 进入「${city.trim() || '目标城市'}」空白地图` }}
          </button>
        </div>
      </div>
    </form>

    <ConfirmModal
      v-if="pendingAction"
      :title="pendingAction === 'losSantos' ? '确认切回洛圣都示例路线？' : `确认切换至「${city.trim()}」并清空当前行程？`"
      :message="confirmMessage"
      confirm-text="确认清空并切换"
      @confirm="confirmSwitch"
      @cancel="pendingAction = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import { CITY_PRESETS } from '@/core/cityPresets'
import { useTripStore } from '@/core/store'

const emit = defineEmits<{ (e: 'close'): void }>()
const store = useTripStore()
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'], CN_WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseIso = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date() }
const offsetIso = (base: string, delta: number) => { const d = parseIso(base); d.setDate(d.getDate() + delta); return fmtIso(d) }

const todayDate = new Date(), todayIso = fmtIso(todayDate)
const wd = todayDate.getDay()
const QUICK_DATES: [string, string][] = [['今天', todayIso], ['明天', offsetIso(todayIso, 1)], ['本周末', offsetIso(todayIso, wd === 6 ? 0 : wd === 0 ? 6 : 6 - wd)]]

const currentTripStartDate = computed(() => store.state.trip.days[0]?.date || todayIso)
const city = ref(store.state.trip.city || '广州'), startDate = ref(currentTripStartDate.value), title = ref('')
const loading = ref(false), pendingAction = ref<null | 'create' | 'losSantos'>(null), calOpen = ref(false)
const initD = parseIso(startDate.value), viewYear = ref(initD.getFullYear()), viewMonth = ref(initD.getMonth())

const previewSpan = computed(() => (city.value.trim() === store.state.trip.city ? Math.max(1, store.state.trip.days.length) : 1))
const endDateIso = computed(() => offsetIso(startDate.value, Math.max(0, previewSpan.value - 1)))
const endDateShort = computed(() => endDateIso.value.slice(5))
const startWeekday = computed(() => CN_WEEK[parseIso(startDate.value).getDay()])

const calendarCells = computed(() => {
  const first = new Date(viewYear.value, viewMonth.value, 1)
  const gridStart = new Date(viewYear.value, viewMonth.value, 1 - ((first.getDay() + 6) % 7))
  const sIso = startDate.value, eIso = endDateIso.value
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart); d.setDate(gridStart.getDate() + i); const iso = fmtIso(d)
    return { iso, day: d.getDate(), inMonth: d.getMonth() === viewMonth.value, inRange: previewSpan.value > 1 && iso > sIso && iso <= eIso, isRangeEnd: previewSpan.value > 1 && iso === eIso }
  })
})

const syncView = (iso: string) => { const d = parseIso(iso); viewYear.value = d.getFullYear(); viewMonth.value = d.getMonth() }
const toggleCalendar = () => { if (!calOpen.value) syncView(startDate.value); calOpen.value = !calOpen.value }
const shiftMonth = (delta: number) => { const d = new Date(viewYear.value, viewMonth.value + delta, 1); viewYear.value = d.getFullYear(); viewMonth.value = d.getMonth() }
const pickIso = (iso: string) => { startDate.value = iso; syncView(iso); calOpen.value = false }
const applyDateToCurrentTrip = () => { store.setTripStartDate(startDate.value); emit('close') }

const totalWaypoints = computed(() => store.state.trip.days.reduce((s, d) => s + d.waypoints.length, 0))
const hasExistingTrip = computed(() => totalWaypoints.value > 0 || store.state.trip.days.length > 1)
const confirmMessage = computed(() => `为避免不同城市的地址与坐标错乱，切换至${pendingAction.value === 'losSantos' ? '洛圣都示例路线' : `「${city.value.trim()}」空白地图`}将会清空当前全部日程（共 ${store.state.trip.days.length} 天、${totalWaypoints.value} 个地点及路线）。如需保留请先在「MD 导入/导出」备份。`)

const executeRestoreLosSantos = () => { store.resetDemoTrip(); emit('close') }
async function executeCreate() {
  if (!city.value.trim() || loading.value) return
  loading.value = true
  try { if (await store.createBlankCityTrip(city.value, 1, title.value, startDate.value)) emit('close') } finally { loading.value = false }
}
const restoreLosSantos = () => (hasExistingTrip.value ? (pendingAction.value = 'losSantos') : executeRestoreLosSantos())
const handleCreate = () => { if (!city.value.trim() || loading.value) return; hasExistingTrip.value ? (pendingAction.value = 'create') : executeCreate() }
async function confirmSwitch() { const a = pendingAction.value; pendingAction.value = null; if (a === 'losSantos') executeRestoreLosSantos(); else if (a === 'create') await executeCreate() }
</script>

<style scoped>
.city-modal{max-width:540px}
.city-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.city-chip{display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border-radius:12px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:12px;font-weight:600;cursor:pointer;transition:all .15s}
.city-chip small{font-size:10px;color:var(--text-muted);font-weight:500}
.city-chip:hover,.city-chip.active{border-color:var(--gta-gps);background:rgba(168,85,247,.2)}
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
.range-chip{font-size:11px;color:var(--text-secondary);padding:2px 7px;border-radius:999px;background:var(--badge-bg);white-space:nowrap;flex-shrink:0}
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
.cal-cell{position:relative;height:34px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--text-primary);font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all .14s}
.cal-cell:hover{background:var(--glass-bg-hover);border-color:var(--glass-border)}
.cal-cell.muted{color:var(--text-muted);opacity:.45}
.cal-cell.today{border-color:rgba(56,189,248,.55);color:#38BDF8}
.cal-cell.inRange{background:rgba(168,85,247,.16);border-color:rgba(168,85,247,.22)}
.cal-cell.rangeEnd{border-color:rgba(192,132,252,.5)}
.cal-cell.selected{background:linear-gradient(135deg,#A855F7,#7C3AED);color:#fff;border-color:rgba(233,213,255,.55);box-shadow:0 4px 14px rgba(168,85,247,.45)}
.d1-dot{position:absolute;bottom:1px;right:3px;font-style:normal;font-size:8px;font-weight:800;opacity:.9;line-height:1}
.cal-pop-enter-active,.cal-pop-leave-active{transition:all .2s cubic-bezier(.22,1,.36,1)}
.cal-pop-enter-from,.cal-pop-leave-to{opacity:0;transform:translateY(-6px) scale(.98)}
.tip-box{font-size:11.5px;line-height:1.5;color:var(--text-secondary);background:var(--badge-bg);border:1px solid var(--divider);border-radius:12px;padding:8px 10px}
.footer-row.between{justify-content:space-between}
.footer-right{display:flex;gap:8px}
@media (max-width:520px){.city-grid{grid-template-columns:repeat(3,1fr)}.glass-date-trigger{gap:6px;padding:9px 10px}.date-main{font-size:12.5px}.weekday-chip,.range-chip{font-size:10.5px;padding:2px 6px}}
</style>
