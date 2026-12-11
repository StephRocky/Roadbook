<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <form class="modal-card liquid-glass-elevated wp-form-modal" @submit.prevent="handleSubmit">
      <div class="modal-head">
        <div>
          <h3>{{ isEdit ? '编辑地点信息' : '新增行程地点' }}</h3>
          <p class="sub">当前城市：{{ store.state.trip.city }} · 填写后立即在地图点亮坐标</p>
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
              {{ geoLoading ? '检索中…' : '🔍 查坐标' }}
            </button>
          </div>
        </label>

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
            <span>经度 lng（可选，留空自动定位）</span>
            <input v-model="lngText" inputmode="decimal" class="liquid-input mono" placeholder="如 118.0894" />
          </label>
          <label class="field">
            <span>纬度 lat（可选，留空自动定位）</span>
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
import { searchAmapPoi } from '@/core/services/amap'
import { useTripStore } from '@/core/store'
import type { GtaIconKey, TimeConstraint, TimeSlot, Waypoint } from '@/core/types'

const props = defineProps<{ waypoint?: Waypoint | null }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'saved'): void }>()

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
const name = ref(wp?.name || '')
const iconKey = ref<GtaIconKey>(wp?.iconKey || 'landmark')
const iconTouched = ref(!!wp)
const timeType = ref<'none' | 'hard' | 'soft'>(wp?.timeConstraint.type || 'none')
const hardTime = ref(wp?.timeConstraint.time || '09:30')
const softSlot = ref<TimeSlot>(wp?.timeConstraint.slot || 'afternoon')
const anchor = ref<'none' | 'start' | 'end'>(wp?.isStart ? 'start' : wp?.isEnd ? 'end' : 'none')
const lngText = ref(wp ? String(wp.lng) : '')
const latText = ref(wp ? String(wp.lat) : '')
const address = ref(wp?.address || '')
const note = ref(wp?.note || '')
const checkedIn = ref(wp?.checkedIn ?? false)
const geoLoading = ref(false)
const submitting = ref(false)

function onNameInput() {
  if (!iconTouched.value && name.value.trim()) {
    iconKey.value = inferGtaIcon(name.value, note.value)
  }
}

function pickIcon(key: GtaIconKey) {
  iconKey.value = key
  iconTouched.value = true
}

async function lookupCoord() {
  if (!name.value.trim() || !hasAmapKey.value) return
  geoLoading.value = true
  try {
    const poi = await searchAmapPoi(name.value.trim(), store.state.trip.city, store.state.settings.amapKey, store.state.settings.amapSecurityCode)
    if (poi) {
      lngText.value = String(poi.lng)
      latText.value = String(poi.lat)
      if (!address.value.trim() && poi.address) address.value = poi.address
      store.showToast(`已定位「${poi.name}」坐标`)
    } else {
      store.showToast('未检索到精确 POI，可手动输入或直接保存')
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

    if (wp) {
      store.updateWaypoint(wp.id, {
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
      await store.addWaypoint(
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
    emit('saved')
    emit('close')
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.wp-form-modal{max-width:560px}
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.form-scroll{overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-right:4px}
.field{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--text-secondary)}
.name-row{display:flex;gap:8px}
.name-row .liquid-input{flex:1}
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
