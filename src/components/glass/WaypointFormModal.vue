<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <form class="modal-card liquid-glass-elevated wp-form-modal" @submit.prevent="handleSubmit">
      <div class="modal-head">
        <div>
          <h3>{{ isEdit ? '编辑地点信息' : '新增行程地点' }}</h3>
          <p class="sub">当前站点：{{ store.activeCity.value }}（{{ store.activeScope.value === 'province' ? '省级大区' : '地级市' }}）· 候选列表已按当前范围筛选</p>
        </div>
      </div>

      <div class="form-scroll">
        <label class="field">
          <div class="field-label-row">
            <span>地点名称 *</span>
            <span class="char-count mono" :class="{ limit: nameLen >= NAME_MAX }">{{ nameLen }}/{{ NAME_MAX }}</span>
          </div>
          <div class="name-row">
            <input v-model="name" required autofocus :maxlength="NAME_MAX" class="liquid-input" placeholder="如：沙坡尾艺术西区 / 鼓浪屿三丘田码头" @input="onNameInput" />
            <button v-if="hasAmapKey && !isLosSantos" type="button" class="liquid-btn accent" :disabled="geoLoading || !name.trim()" @click="lookupCoord">
              {{ geoLoading ? '检索中…' : '🔍 查候选' }}
            </button>
          </div>
        </label>

        <div v-if="candidates.length" class="poi-candidates">
          <div class="cand-head">
            <span>匹配到 {{ candidates.length }} 个高德候选地点（点击采用坐标）：</span>
            <label class="sync-name-opt"><input v-model="syncCandidateName" type="checkbox" /><span>同时替换地点名</span></label>
          </div>
          <button v-for="(c, idx) in candidates" :key="`${c.name}_${c.lng}_${c.lat}`" type="button" class="cand-item" :class="{ active: lngText === String(c.lng) && latText === String(c.lat) }" @click="applyCandidate(c)">
            <div class="cand-title">
              <span class="mono cand-idx">{{ idx + 1 }}.</span><strong>{{ c.name }}</strong>
              <span class="mono cand-coord">{{ c.lng.toFixed(4) }}, {{ c.lat.toFixed(4) }}</span>
            </div>
            <div class="cand-addr">{{ c.address || '暂无详细地址' }}</div>
          </button>
        </div>

        <div class="grid-2">
          <div class="field">
            <span>时间安排</span>
            <button type="button" class="time-trigger" :class="{ open: timeOpen }" @click="toggleTimePanel">
              <span class="time-ico">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
                </svg>
              </span>
              <span class="time-type-text">{{ timeType === 'none' ? '不限时间' : timeType === 'hard' ? '固定点' : '时段' }}</span>
              <span v-if="timeType === 'hard'" class="time-val-chip mono">{{ hardTime }}</span>
              <span v-else-if="timeType === 'soft'" class="time-val-chip">{{ SLOT_LABELS[softSlot] }}</span>
              <span class="chev" :class="{ open: timeOpen }">▾</span>
            </button>
          </div>

          <div class="field">
            <span>行程锚点</span>
            <div class="seg-row">
              <button v-for="[k, l] in ANCHOR_OPTS" :key="k" type="button" class="seg-btn" :class="{ active: anchor === k }" @click="anchor = k">{{ l }}</button>
            </div>
          </div>
        </div>

        <transition name="casc-pop">
          <div v-if="timeOpen" class="time-cascader">
            <div class="casc-col-left">
              <button
                v-for="[k, l] in TIME_OPTS"
                :key="k"
                type="button"
                class="casc-type-item"
                :class="{ active: timeType === k }"
                @click="selectTimeType(k)"
              >
                <span>{{ l }}</span>
                <span v-if="k !== 'none'" class="casc-arrow">›</span>
                <span v-else-if="timeType === 'none'" class="casc-check">✓</span>
              </button>
            </div>

            <div class="casc-col-right">
              <div v-if="timeType === 'hard'" class="wheel-pane">
                <div class="wheel-stage">
                  <div class="wheel-band" />
                  <div ref="hourWheelRef" class="wheel-col mono" @scroll.passive="onWheelScroll('h')">
                    <button
                      v-for="h in HOURS"
                      :key="h"
                      type="button"
                      class="wheel-item"
                      :class="{ active: hardHour === h }"
                      @click="scrollWheelTo('h', h)"
                    >{{ pad2(h) }}</button>
                  </div>
                  <span class="wheel-colon mono">:</span>
                  <div ref="minWheelRef" class="wheel-col mono" @scroll.passive="onWheelScroll('m')">
                    <button
                      v-for="m in MINUTES"
                      :key="m"
                      type="button"
                      class="wheel-item"
                      :class="{ active: hardMin === m }"
                      @click="scrollWheelTo('m', m)"
                    >{{ pad2(m) }}</button>
                  </div>
                </div>
                <div class="wheel-foot">
                  <span class="wheel-preview mono">{{ hardTime }}</span>
                  <button type="button" class="wheel-done-btn" @click="timeOpen = false">完成</button>
                </div>
              </div>

              <div v-else-if="timeType === 'soft'" class="slot-pane">
                <button
                  v-for="s in SLOT_ITEMS"
                  :key="s.key"
                  type="button"
                  class="slot-item"
                  :class="{ active: softSlot === s.key }"
                  @click="pickSlot(s.key)"
                >
                  <span>{{ s.label }}</span>
                  <small class="mono">{{ s.hint }}</small>
                </button>
              </div>

              <div v-else class="none-pane">
                <span>不限定游玩时间，自动安排最顺路的位置</span>
              </div>
            </div>
          </div>
        </transition>

        <div class="grid-2">
          <label class="field">
            <span>经度 lng</span>
            <input :value="lngText" readonly tabindex="-1" class="liquid-input mono readonly-field" placeholder="由高德检索或 MD 导入自动带出" />
          </label>
          <label class="field">
            <span>纬度 lat</span>
            <input :value="latText" readonly tabindex="-1" class="liquid-input mono readonly-field" placeholder="由高德检索或 MD 导入自动带出" />
          </label>
        </div>

        <label class="field">
          <span>详细地址</span>
          <input :value="address" readonly tabindex="-1" class="liquid-input readonly-field" placeholder="由高德检索或 MD 导入自动带出" />
        </label>

        <label class="field">
          <div class="field-label-row">
            <span>游玩备注（可选）</span>
            <span class="char-count mono" :class="{ limit: noteLen >= NOTE_MAX }">{{ noteLen }}/{{ NOTE_MAX }}</span>
          </div>
          <textarea v-model="note" rows="2" :maxlength="NOTE_MAX" class="liquid-textarea" placeholder="记录必吃、机位、预约或交通贴士…" />
        </label>
      </div>

      <div class="footer-row">
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
        <button type="submit" class="liquid-pill primary" :disabled="submitting || !name.trim()">
          {{ submitting ? '保存中…' : isEdit ? '保存修改' : '✦ 添加并点亮地点' }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { isLosSantosCity } from '@/core/amapGuard'
import { countChars, sanitizeField, validateField } from '@/core/inputGuard'
import { SECURITY_CONFIG } from '@/core/securityConfig'
import type { PoiResult } from '@/core/services/amap'
import { useTripStore } from '@/core/store'
import type { GtaIconKey, TimeConstraint, TimeSlot, Waypoint } from '@/core/types'

export interface WaypointFormDraft {
  name: string; iconKey: GtaIconKey; timeType: 'none' | 'hard' | 'soft'; hardTime: string; softSlot: TimeSlot
  anchor: 'none' | 'start' | 'end'; lngText: string; latText: string; address: string; note: string; checkedIn: boolean
}

const props = defineProps<{ waypoint?: Waypoint | null; draftState?: WaypointFormDraft | null }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved'): void; (e: 'pick-on-map', draft: WaypointFormDraft): void }>()

const store = useTripStore()
const NAME_MAX = SECURITY_CONFIG.fields.waypointName.maxLength
const NOTE_MAX = SECURITY_CONFIG.fields.waypointNote.maxLength
const isEdit = computed(() => !!props.waypoint)
const hasAmapKey = computed(() => store.hasAmapAvailable.value)
const isLosSantos = computed(() => isLosSantosCity(store.activeCity.value, store.activeDay.value?.waypoints || []))
const TIME_OPTS = [['none', '不限'], ['hard', '固定点'], ['soft', '时段']] as const
const ANCHOR_OPTS = [['none', '途径点'], ['start', '起点'], ['end', '终点']] as const
const SLOT_LABELS: Record<TimeSlot, string> = { morning: '上午', noon: '中午', afternoon: '下午', evening: '傍晚', night: '夜景' }
const SLOT_ITEMS: { key: TimeSlot; label: string; hint: string }[] = [
  { key: 'morning', label: '上午', hint: '09:00' },
  { key: 'noon', label: '中午', hint: '12:30' },
  { key: 'afternoon', label: '下午', hint: '15:00' },
  { key: 'evening', label: '傍晚 / 日落', hint: '18:30' },
  { key: 'night', label: '晚上 / 夜景', hint: '20:30' }
]
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)
const ITEM_H = 36
const pad2 = (n: number) => String(n).padStart(2, '0')

const wp = props.waypoint, d = props.draftState
const name = ref(d?.name ?? wp?.name ?? '')
const iconKey = ref<GtaIconKey>(d?.iconKey ?? wp?.iconKey ?? 'landmark')
const timeType = ref<'none' | 'hard' | 'soft'>(d?.timeType ?? wp?.timeConstraint.type ?? 'none')
const initHM = (d?.hardTime ?? wp?.timeConstraint.time ?? '09:30').match(/^(\d{1,2}):(\d{2})$/)
const hardHour = ref(initHM ? Math.min(23, Math.max(0, +initHM[1])) : 9)
const hardMin = ref(initHM ? Math.min(59, Math.max(0, +initHM[2])) : 30)
const hardTime = computed(() => `${pad2(hardHour.value)}:${pad2(hardMin.value)}`)
const softSlot = ref<TimeSlot>(d?.softSlot ?? wp?.timeConstraint.slot ?? 'afternoon')
const anchor = ref<'none' | 'start' | 'end'>(d?.anchor ?? (wp?.isStart ? 'start' : wp?.isEnd ? 'end' : 'none'))
const lngText = ref(d?.lngText ?? (wp ? String(wp.lng) : ''))
const latText = ref(d?.latText ?? (wp ? String(wp.lat) : ''))
const address = ref(d?.address ?? wp?.address ?? '')
const note = ref(d?.note ?? wp?.note ?? '')
const nameLen = computed(() => countChars(name.value))
const noteLen = computed(() => countChars(note.value))
const geoLoading = ref(false), submitting = ref(false), candidates = ref<PoiResult[]>([]), syncCandidateName = ref(false)

const timeOpen = ref(false)
const hourWheelRef = ref<HTMLElement | null>(null)
const minWheelRef = ref<HTMLElement | null>(null)

function syncWheels() {
  if (hourWheelRef.value) hourWheelRef.value.scrollTop = hardHour.value * ITEM_H
  if (minWheelRef.value) minWheelRef.value.scrollTop = hardMin.value * ITEM_H
}
function toggleTimePanel() {
  timeOpen.value = !timeOpen.value
  if (timeOpen.value && timeType.value === 'hard') nextTick(syncWheels)
}
function selectTimeType(k: 'none' | 'hard' | 'soft') {
  timeType.value = k
  if (k === 'none') { timeOpen.value = false; return }
  if (k === 'hard') nextTick(syncWheels)
}
function onWheelScroll(kind: 'h' | 'm') {
  const el = kind === 'h' ? hourWheelRef.value : minWheelRef.value
  if (!el) return
  const idx = Math.round(el.scrollTop / ITEM_H)
  if (kind === 'h') hardHour.value = Math.max(0, Math.min(23, idx))
  else hardMin.value = Math.max(0, Math.min(59, idx))
}
function scrollWheelTo(kind: 'h' | 'm', val: number) {
  const el = kind === 'h' ? hourWheelRef.value : minWheelRef.value
  if (kind === 'h') hardHour.value = val
  else hardMin.value = val
  el?.scrollTo({ top: val * ITEM_H, behavior: 'smooth' })
}
function pickSlot(slot: TimeSlot) {
  softSlot.value = slot
  timeType.value = 'soft'
  timeOpen.value = false
}

const onNameInput = () => { if (!wp && name.value.trim()) iconKey.value = inferGtaIcon(name.value, note.value) }
function applyCandidate(c: PoiResult) {
  lngText.value = String(c.lng); latText.value = String(c.lat)
  if (c.address) address.value = sanitizeField(c.address, 'waypointAddress')
  if (syncCandidateName.value && c.name) name.value = sanitizeField(c.name, 'waypointName')
  store.showToast(`已选用「${c.name}」坐标`)
}

async function lookupCoord() {
  if (!hasAmapKey.value) return
  const check = validateField(name.value, 'waypointName', { required: true })
  if (!check.ok) { store.showToast(check.error); return }
  geoLoading.value = true
  try {
    const { isAmapQuotaError, searchAmapPoiCandidates } = await import('@/core/services/amap')
    const auth = store.amapAuth.value
    const list = await searchAmapPoiCandidates(check.value, store.activeCity.value, auth.key, auth.securityCode, SECURITY_CONFIG.limits.maxPoiCandidates, store.activeScope.value, auth.serviceHost)
    candidates.value = list
    if (list.length === 1) applyCandidate(list[0])
    else store.showToast(list.length > 1 ? `在「${store.activeCity.value}」范围内找到 ${list.length} 个候选地点，请点选最匹配的一项` : `在「${store.activeCity.value}」范围内未检索到匹配地点，请调整关键词重试`)
  } catch (err) {
    const { isAmapQuotaError } = await import('@/core/services/amap')
    if (isAmapQuotaError(err)) store.showToast('当前体验检索额度已用完，可在「设置」填入个人高德 Key 继续使用')
    else store.showToast('地点检索失败，请稍后重试或检查高德配置')
  } finally { geoLoading.value = false }
}

async function handleSubmit() {
  if (submitting.value) return
  const nameCheck = validateField(name.value, 'waypointName', { required: true })
  if (!nameCheck.ok) { store.showToast(nameCheck.error); return }
  const noteCheck = validateField(note.value, 'waypointNote', { required: false })
  if (!noteCheck.ok) { store.showToast(noteCheck.error); return }
  const addrCheck = validateField(address.value, 'waypointAddress', { required: false })
  if (!addrCheck.ok) { store.showToast(addrCheck.error); return }
  const cleanName = nameCheck.value
  submitting.value = true
  try {
    const tc: TimeConstraint = timeType.value === 'hard'
      ? { type: 'hard', time: hardTime.value, label: hardTime.value }
      : timeType.value === 'soft' ? { type: 'soft', slot: softSlot.value, label: SLOT_LABELS[softSlot.value] } : { type: 'none' }
    const lng = lngText.value.trim() ? Number(lngText.value.trim()) : Number.NaN
    const lat = latText.value.trim() ? Number(latText.value.trim()) : Number.NaN
    const hasCoords = Number.isFinite(lng) && Number.isFinite(lat)
    const base = { name: cleanName, iconKey: iconKey.value, timeConstraint: tc, isStart: anchor.value === 'start', isEnd: anchor.value === 'end', address: addrCheck.value, note: noteCheck.value }
    const ok = wp
      ? store.updateWaypoint(wp.id, { ...base, lng: hasCoords ? lng : wp.lng, lat: hasCoords ? lat : wp.lat })
      : await store.addWaypoint({ ...base, lng: hasCoords ? lng : Number.NaN, lat: hasCoords ? lat : Number.NaN, checkedIn: false }, !hasCoords)
    if (ok) { emit('saved'); emit('close') }
  } finally { submitting.value = false }
}
</script>

<style scoped>
.wp-form-modal{max-width:580px}
.field-label-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.char-count{font-size:11px;color:var(--text-muted)}
.char-count.limit{color:#FB7185}
.name-row{display:flex;gap:8px;flex-wrap:wrap}
.name-row .liquid-input{flex:1;min-width:180px}
.poi-candidates{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:14px;background:var(--badge-bg);border:1px solid var(--glass-border)}
.cand-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--text-secondary)}
.sync-name-opt{display:inline-flex;align-items:center;gap:5px;color:var(--text-primary);cursor:pointer}
.cand-item{display:flex;flex-direction:column;gap:2px;text-align:left;padding:7px 9px;border-radius:10px;border:1px solid var(--divider);background:rgba(15,23,42,.35);color:var(--text-primary);cursor:pointer;transition:border-color .15s,background .15s}
.cand-item:hover,.cand-item.active{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.cand-title{display:flex;align-items:center;gap:6px;font-size:12px}
.cand-idx{color:#C084FC;font-weight:700}
.cand-coord{margin-left:auto;font-size:10.5px;color:var(--text-muted)}
.cand-addr{font-size:11px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

.time-trigger{width:100%;height:38px;display:flex;align-items:center;gap:7px;padding:0 11px;border-radius:12px;border:1px solid var(--divider);background:var(--input-bg);color:var(--text-primary);font-size:12.5px;font-weight:600;cursor:pointer;transition:border-color .18s,box-shadow .18s}
.time-trigger:hover{border-color:var(--glass-border)}
.time-trigger.open{border-color:var(--gta-gps);box-shadow:0 0 0 3px rgba(168,85,247,.2)}
.time-ico{display:inline-flex;color:#C084FC;flex-shrink:0}
.time-type-text{white-space:nowrap}
.time-val-chip{padding:2px 8px;border-radius:999px;background:rgba(168,85,247,.2);border:1px solid rgba(192,132,252,.35);color:#E9D5FF;font-size:11.5px;font-weight:700;white-space:nowrap}
:global([data-theme="light"]) .time-val-chip{color:#6B21A8;background:rgba(168,85,247,.14)}
.chev{margin-left:auto;font-size:12px;color:var(--text-muted);transition:transform .2s cubic-bezier(.22,1,.36,1)}
.chev.open{transform:rotate(180deg);color:var(--gta-gps)}

.time-cascader{display:grid;grid-template-columns:118px 1fr;border-radius:16px;border:1px solid var(--glass-border);background:var(--glass-bg-elevated);box-shadow:0 14px 34px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.14);overflow:hidden}
.casc-col-left{display:flex;flex-direction:column;gap:4px;padding:10px;border-right:1px solid var(--divider);background:rgba(255,255,255,.02)}
.casc-type-item{display:flex;align-items:center;justify-content:space-between;padding:9px 10px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--text-secondary);font-size:12.5px;font-weight:600;cursor:pointer;transition:all .15s}
.casc-type-item:hover{background:var(--glass-bg-hover);color:var(--text-primary)}
.casc-type-item.active{background:rgba(168,85,247,.2);border-color:rgba(192,132,252,.42);color:var(--text-primary)}
.casc-arrow{font-size:15px;line-height:1;opacity:.65}
.casc-check{font-size:12px;color:#34D399}
.casc-col-right{padding:10px 12px;display:flex;align-items:center;justify-content:center;min-height:190px}

.wheel-pane{width:100%;display:flex;flex-direction:column;gap:8px}
.wheel-stage{position:relative;height:180px;display:flex;align-items:center;justify-content:center;gap:6px;-webkit-mask-image:linear-gradient(to bottom,transparent 0%,#000 28%,#000 72%,transparent 100%);mask-image:linear-gradient(to bottom,transparent 0%,#000 28%,#000 72%,transparent 100%)}
.wheel-band{position:absolute;left:12px;right:12px;top:50%;height:36px;transform:translateY(-50%);border-radius:10px;background:rgba(168,85,247,.16);border:1px solid rgba(192,132,252,.32);pointer-events:none}
.wheel-col{position:relative;z-index:2;width:72px;height:180px;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;padding:72px 0;overscroll-behavior:contain}
.wheel-col::-webkit-scrollbar{display:none}
.wheel-item{width:100%;height:36px;scroll-snap-align:center;border:none;background:transparent;color:var(--text-muted);font-size:15px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:color .14s,transform .14s}
.wheel-item.active{color:var(--text-primary);font-size:19px;font-weight:800;transform:scale(1.04)}
.wheel-colon{position:relative;z-index:2;font-size:18px;font-weight:800;color:#C084FC;padding-bottom:2px}
.wheel-foot{display:flex;align-items:center;justify-content:space-between;padding-top:6px;border-top:1px solid var(--divider)}
.wheel-preview{font-size:12px;font-weight:700;color:var(--text-secondary)}
.wheel-done-btn{padding:4px 12px;border-radius:999px;border:1px solid rgba(192,132,252,.45);background:rgba(168,85,247,.24);color:var(--text-primary);font-size:11.5px;font-weight:700;cursor:pointer;transition:background .15s}
.wheel-done-btn:hover{background:rgba(168,85,247,.38)}

.slot-pane{width:100%;display:flex;flex-direction:column;gap:5px}
.slot-item{width:100%;display:flex;align-items:center;justify-content:space-between;padding:8px 11px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:12.5px;font-weight:600;cursor:pointer;transition:all .15s}
.slot-item small{font-size:11px;color:var(--text-muted)}
.slot-item:hover,.slot-item.active{border-color:var(--gta-gps);background:rgba(168,85,247,.2)}
.none-pane{font-size:12px;color:var(--text-muted);text-align:center;padding:12px;line-height:1.5}

.casc-pop-enter-active,.casc-pop-leave-active{transition:opacity .18s,transform .18s cubic-bezier(.22,1,.36,1)}
.casc-pop-enter-from,.casc-pop-leave-to{opacity:0;transform:translateY(-6px) scale(.98)}

.seg-row{display:flex;gap:4px;height:38px}
.seg-btn{flex:1;padding:6px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:11.5px;font-weight:600;cursor:pointer}
.seg-btn.active{border-color:var(--gta-gps);background:rgba(168,85,247,.22);color:var(--text-primary)}
.readonly-field{opacity:.72;cursor:not-allowed;user-select:text}
.readonly-field:focus{border-color:var(--divider);box-shadow:none}
@media (max-width:460px){.time-cascader{grid-template-columns:96px 1fr}.wheel-col{width:60px}}
</style>
