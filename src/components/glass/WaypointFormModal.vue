<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <form class="modal-card liquid-glass-elevated wp-form-modal" @submit.prevent="handleSubmit">
      <div class="modal-head">
        <div>
          <h3>{{ isEdit ? '编辑地点信息' : '新增行程地点' }}</h3>
          <p class="sub">当前城市：{{ store.state.trip.city }} · 位置不准时可从候选列表选点或直接在地图点选</p>
        </div>
        <button type="button" class="liquid-btn" @click="$emit('close')">取消</button>
      </div>

      <div class="form-scroll">
        <label class="field">
          <span>地点名称 *</span>
          <div class="name-row">
            <input v-model="name" required autofocus class="liquid-input" placeholder="如：沙坡尾艺术西区 / 鼓浪屿三丘田码头" @input="onNameInput" />
            <button
              v-if="hasAmapKey && !isLosSantos"
              type="button"
              class="liquid-btn accent"
              :disabled="geoLoading || !name.trim()"
              @click="lookupCoord"
            >
              {{ geoLoading ? '检索中…' : '🔍 查候选' }}
            </button>
            <button type="button" class="liquid-btn" title="隐藏弹窗并在地图上直接点击选点" @click="requestMapPick">
              📍 地图选点
            </button>
          </div>
        </label>

        <div v-if="candidates.length" class="poi-candidates">
          <div class="cand-head">
            <span>匹配到 {{ candidates.length }} 个高德候选地点（点击采用坐标）：</span>
            <label class="sync-name-opt">
              <input v-model="syncCandidateName" type="checkbox" />
              <span>同时替换地点名</span>
            </label>
          </div>
          <button
            v-for="(c, idx) in candidates"
            :key="`${c.name}_${c.lng}_${c.lat}`"
            type="button"
            class="cand-item"
            :class="{ active: lngText === String(c.lng) && latText === String(c.lat) }"
            @click="applyCandidate(c)"
          >
            <div class="cand-title">
              <span class="mono cand-idx">{{ idx + 1 }}.</span>
              <strong>{{ c.name }}</strong>
              <span class="mono cand-coord">{{ c.lng.toFixed(4) }}, {{ c.lat.toFixed(4) }}</span>
            </div>
            <div class="cand-addr">{{ c.address || '暂无详细地址' }}</div>
          </button>
        </div>

        <div class="field">
          <span>选择图标</span>
          <div class="icon-strip">
            <button
              v-for="item in GTA_ICON_LIST"
              :key="item.key"
              type="button"
              class="icon-pill"
              :class="{ active: iconKey === item.key }"
              :title="item.name"
              @click="pickIcon(item.key)"
            >
              <GtaIcon :icon-key="item.key" :checked="true" :size="26" />
              <span>{{ item.name }}</span>
            </button>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <span>时间安排</span>
            <div class="seg-row">
              <button type="button" class="seg-btn" :class="{ active: timeType === 'none' }" @click="timeType = 'none'">不限</button>
              <button type="button" class="seg-btn" :class="{ active: timeType === 'hard' }" @click="timeType = 'hard'">固定点</button>
              <button type="button" class="seg-btn" :class="{ active: timeType === 'soft' }" @click="timeType = 'soft'">时段</button>
            </div>
            <input v-if="timeType === 'hard'" v-model="hardTime" type="time" class="liquid-input" />
            <select v-else-if="timeType === 'soft'" v-model="softSlot" class="liquid-select">
              <option value="morning">上午</option>
              <option value="noon">中午</option>
              <option value="afternoon">下午</option>
              <option value="evening">傍晚 / 日落</option>
              <option value="night">晚上 / 夜景</option>
            </select>
          </div>

          <div class="field">
            <span>行程锚点</span>
            <div class="seg-row">
              <button type="button" class="seg-btn" :class="{ active: anchor === 'none' }" @click="anchor = 'none'">途径点</button>
              <button type="button" class="seg-btn" :class="{ active: anchor === 'start' }" @click="anchor = 'start'">起点</button>
              <button type="button" class="seg-btn" :class="{ active: anchor === 'end' }" @click="anchor = 'end'">终点</button>
            </div>
            <label v-if="isEdit" class="check-toggle">
              <input v-model="checkedIn" type="checkbox" />
              <span>已抵达打卡</span>
            </label>
          </div>
        </div>

        <div class="grid-2">
          <label class="field">
            <span>经度 lng（支持粘贴「经度,纬度」）</span>
            <input v-model="lngText" inputmode="decimal" class="liquid-input mono" placeholder="如 118.0894" @input="onLngInput" />
          </label>
          <label class="field">
            <span>纬度 lat</span>
            <input v-model="latText" inputmode="decimal" class="liquid-input mono" placeholder="如 24.4798" />
          </label>
        </div>

        <label class="field">
          <span>详细地址（可选）</span>
          <input v-model="address" class="liquid-input" placeholder="如：思明区大学路沙坡尾" />
        </label>

        <label class="field">
          <span>游玩备注（可选）</span>
          <textarea v-model="note" rows="2" class="liquid-textarea" placeholder="记录必吃、机位、预约或交通贴士…" />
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
import { computed, ref } from 'vue'
import GtaIcon from '@/assets/gta-icons/GtaIcon.vue'
import { GTA_ICON_LIST, inferGtaIcon } from '@/assets/gta-icons/icons'
import { isLosSantosCity } from '@/core/cityMapData'
import { searchAmapPoiCandidates, type PoiResult } from '@/core/services/amap'
import { useTripStore } from '@/core/store'
import type { GtaIconKey, TimeConstraint, TimeSlot, Waypoint } from '@/core/types'

export interface WaypointFormDraft {
  name: string
  iconKey: GtaIconKey
  timeType: 'none' | 'hard' | 'soft'
  hardTime: string
  softSlot: TimeSlot
  anchor: 'none' | 'start' | 'end'
  lngText: string
  latText: string
  address: string
  note: string
  checkedIn: boolean
}

const props = defineProps<{ waypoint?: Waypoint | null; draftState?: WaypointFormDraft | null }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved'): void
  (e: 'pick-on-map', draft: WaypointFormDraft): void
}>()

const store = useTripStore()
const isEdit = computed(() => !!props.waypoint)
const hasAmapKey = computed(() => !!store.state.settings.amapKey.trim())
const isLosSantos = computed(() => isLosSantosCity(store.state.trip.city, store.activeDay.value?.waypoints || []))

const SLOT_LABELS: Record<TimeSlot, string> = {
  morning: '上午',
  noon: '中午',
  afternoon: '下午',
  evening: '傍晚',
  night: '夜景'
}

const wp = props.waypoint
const d = props.draftState
const name = ref(d?.name ?? wp?.name ?? '')
const iconKey = ref<GtaIconKey>(d?.iconKey ?? wp?.iconKey ?? 'landmark')
const iconTouched = ref(!!(d || wp))
const timeType = ref<'none' | 'hard' | 'soft'>(d?.timeType ?? wp?.timeConstraint.type ?? 'none')
const hardTime = ref(d?.hardTime ?? wp?.timeConstraint.time ?? '09:30')
const softSlot = ref<TimeSlot>(d?.softSlot ?? wp?.timeConstraint.slot ?? 'afternoon')
const anchor = ref<'none' | 'start' | 'end'>(d?.anchor ?? (wp?.isStart ? 'start' : wp?.isEnd ? 'end' : 'none'))
const lngText = ref(d?.lngText ?? (wp ? String(wp.lng) : ''))
const latText = ref(d?.latText ?? (wp ? String(wp.lat) : ''))
const address = ref(d?.address ?? wp?.address ?? '')
const note = ref(d?.note ?? wp?.note ?? '')
const checkedIn = ref(d?.checkedIn ?? wp?.checkedIn ?? false)
const geoLoading = ref(false)
const submitting = ref(false)
const candidates = ref<PoiResult[]>([])
const syncCandidateName = ref(false)

function onNameInput() {
  if (!iconTouched.value && name.value.trim()) {
    iconKey.value = inferGtaIcon(name.value, note.value)
  }
}

function onLngInput() {
  const pair = lngText.value.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)\s*$/)
  if (pair) {
    lngText.value = pair[1]
    latText.value = pair[2]
  }
}

function pickIcon(key: GtaIconKey) {
  iconKey.value = key
  iconTouched.value = true
}

function applyCandidate(c: PoiResult) {
  lngText.value = String(c.lng)
  latText.value = String(c.lat)
  if (c.address) address.value = c.address
  if (syncCandidateName.value && c.name) name.value = c.name
  store.showToast(`已选用「${c.name}」坐标`)
}

function requestMapPick() {
  emit('pick-on-map', {
    name: name.value,
    iconKey: iconKey.value,
    timeType: timeType.value,
    hardTime: hardTime.value,
    softSlot: softSlot.value,
    anchor: anchor.value,
    lngText: lngText.value,
    latText: latText.value,
    address: address.value,
    note: note.value,
    checkedIn: checkedIn.value
  })
}

async function lookupCoord() {
  if (!name.value.trim() || !hasAmapKey.value) return
  geoLoading.value = true
  try {
    const list = await searchAmapPoiCandidates(
      name.value.trim(),
      store.state.trip.city,
      store.state.settings.amapKey,
      store.state.settings.amapSecurityCode,
      5
    )
    candidates.value = list
    if (list.length === 1) {
      applyCandidate(list[0])
    } else if (list.length > 1) {
      store.showToast(`找到 ${list.length} 个候选地点，请点选最匹配的一项`)
    } else {
      store.showToast('未检索到精确 POI，可用「📍 地图选点」直接点选位置')
    }
  } finally {
    geoLoading.value = false
  }
}

async function handleSubmit() {
  const cleanName = name.value.trim()
  if (!cleanName || submitting.value) return
  submitting.value = true
  try {
    const tc: TimeConstraint =
      timeType.value === 'hard'
        ? { type: 'hard', time: hardTime.value || '09:30', label: hardTime.value || '09:30' }
        : timeType.value === 'soft'
          ? { type: 'soft', slot: softSlot.value, label: SLOT_LABELS[softSlot.value] }
          : { type: 'none' }

    const parsedLng = lngText.value.trim() ? Number(lngText.value.trim()) : Number.NaN
    const parsedLat = latText.value.trim() ? Number(latText.value.trim()) : Number.NaN
    const hasCoords = Number.isFinite(parsedLng) && Number.isFinite(parsedLat)

    let ok = true
    if (wp) {
      ok = store.updateWaypoint(wp.id, {
        name: cleanName,
        iconKey: iconKey.value,
        timeConstraint: tc,
        isStart: anchor.value === 'start',
        isEnd: anchor.value === 'end',
        lng: hasCoords ? parsedLng : wp.lng,
        lat: hasCoords ? parsedLat : wp.lat,
        address: address.value.trim(),
        note: note.value.trim(),
        checkedIn: checkedIn.value
      })
    } else {
      ok = await store.addWaypoint(
        {
          name: cleanName,
          iconKey: iconKey.value,
          lng: hasCoords ? parsedLng : Number.NaN,
          lat: hasCoords ? parsedLat : Number.NaN,
          address: address.value.trim(),
          note: note.value.trim(),
          timeConstraint: tc,
          checkedIn: false,
          isStart: anchor.value === 'start',
          isEnd: anchor.value === 'end'
        },
        !hasCoords
      )
    }
    if (ok) {
      emit('saved')
      emit('close')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.wp-form-modal{max-width:580px}
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.form-scroll{overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-right:4px}
.field{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--text-secondary)}
.name-row{display:flex;gap:8px;flex-wrap:wrap}
.name-row .liquid-input{flex:1;min-width:180px}
.poi-candidates{display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:14px;background:var(--badge-bg);border:1px solid var(--glass-border)}
.cand-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--text-secondary)}
.sync-name-opt{display:inline-flex;align-items:center;gap:5px;color:var(--text-primary);cursor:pointer}
.cand-item{display:flex;flex-direction:column;gap:2px;text-align:left;padding:7px 9px;border-radius:10px;border:1px solid var(--divider);background:rgba(15,23,42,.35);color:var(--text-primary);cursor:pointer;transition:border-color .15s ease,background .15s ease}
.cand-item:hover,.cand-item.active{border-color:var(--gta-gps);background:rgba(168,85,247,.18)}
.cand-title{display:flex;align-items:center;gap:6px;font-size:12px}
.cand-idx{color:#C084FC;font-weight:700}
.cand-coord{margin-left:auto;font-size:10.5px;color:var(--text-muted)}
.cand-addr{font-size:11px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.icon-strip{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;max-height:132px;overflow-y:auto;padding:2px}
.icon-pill{display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 4px;border-radius:12px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:10.5px;cursor:pointer;transition:all .15s ease}
.icon-pill:hover,.icon-pill.active{border-color:var(--gta-gps);background:rgba(168,85,247,.18);color:var(--text-primary)}
.seg-row{display:flex;gap:4px}
.seg-btn{flex:1;padding:6px 6px;border-radius:10px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-secondary);font-size:11.5px;font-weight:600;cursor:pointer}
.seg-btn.active{border-color:var(--gta-gps);background:rgba(168,85,247,.22);color:var(--text-primary)}
.check-toggle{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--text-primary);margin-top:4px;cursor:pointer}
.footer-row{display:flex;justify-content:flex-end;gap:8px;padding-top:4px}
@media (max-width:520px){.grid-2{grid-template-columns:1fr}.icon-strip{grid-template-columns:repeat(4,1fr)}}
</style>
