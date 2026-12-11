<template>
  <div class="modal-backdrop" @click.self="$emit('close')">
    <form class="modal-card liquid-glass-elevated city-modal" @submit.prevent="handleCreate">
      <div class="modal-head">
        <div>
          <h3>切换城市 · 新建空白地图</h3>
          <p class="sub">选择或输入任意城市，从空白画布开始逐个添加并点亮地点</p>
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
            <button
              v-for="c in CITY_PRESETS"
              :key="c.name"
              type="button"
              class="city-chip"
              :class="{ active: city.trim() === c.name }"
              @click="city = c.name"
            >
              <span>{{ c.name }}</span>
              <small>{{ c.tag }}</small>
            </button>
          </div>
        </div>

        <div class="grid-2">
          <label class="field">
            <span>初始天数 (1–7 天)</span>
            <select v-model.number="daysCount" class="liquid-select">
              <option v-for="n in 7" :key="n" :value="n">{{ n }} 天空白日程</option>
            </select>
          </label>
          <label class="field">
            <span>行程标题（可选）</span>
            <input v-model="title" class="liquid-input" :placeholder="`${city.trim() || '城市'}自由探索行程`" />
          </label>
        </div>

        <p class="tip-box">
          提示：切换为空白地图会替换当前日程（如需保留当前行程，可先在「MD 导入/导出」中导出备份）。创建后可点击「+ 新增地点」或长按地图任意位置不断点亮新坐标。
        </p>
      </div>

      <div class="footer-row">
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

const city = ref(store.state.trip.city || '广州')
const daysCount = ref(1)
const title = ref('')
const loading = ref(false)
const pendingAction = ref<null | 'create' | 'losSantos'>(null)

const totalWaypoints = computed(() => store.state.trip.days.reduce((sum, d) => sum + d.waypoints.length, 0))
const hasExistingTrip = computed(() => totalWaypoints.value > 0 || store.state.trip.days.length > 1)
const confirmMessage = computed(() => {
  const target = pendingAction.value === 'losSantos' ? '洛圣都示例路线' : `「${city.value.trim()}」空白地图`
  return `为避免不同城市的地址与坐标错乱，切换至${target}将会清空当前全部日程（共 ${store.state.trip.days.length} 天、${totalWaypoints.value} 个地点及路线）。如需保留请先在「MD 导入/导出」备份。`
})

function executeRestoreLosSantos() {
  store.resetDemoTrip()
  emit('close')
}

async function executeCreate() {
  if (!city.value.trim() || loading.value) return
  loading.value = true
  try {
    const ok = await store.createBlankCityTrip(city.value, daysCount.value, title.value)
    if (ok) emit('close')
  } finally {
    loading.value = false
  }
}

function restoreLosSantos() {
  if (hasExistingTrip.value) { pendingAction.value = 'losSantos'; return }
  executeRestoreLosSantos()
}

async function handleCreate() {
  if (!city.value.trim() || loading.value) return
  if (hasExistingTrip.value) { pendingAction.value = 'create'; return }
  await executeCreate()
}

async function confirmSwitch() {
  const act = pendingAction.value
  pendingAction.value = null
  if (act === 'losSantos') executeRestoreLosSantos()
  else if (act === 'create') await executeCreate()
}
</script>

<style scoped>
.city-modal{max-width:540px}
.modal-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.modal-head h3{font-size:17px;font-weight:700}
.sub{font-size:12px;color:var(--text-secondary);margin-top:3px}
.form-scroll{overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding-right:4px}
.field{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--text-secondary)}
.city-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.city-chip{display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border-radius:12px;border:1px solid var(--divider);background:var(--badge-bg);color:var(--text-primary);font-size:12px;font-weight:600;cursor:pointer;transition:all .15s ease}
.city-chip small{font-size:10px;color:var(--text-muted);font-weight:500}
.city-chip:hover,.city-chip.active{border-color:var(--gta-gps);background:rgba(168,85,247,.2)}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tip-box{font-size:11.5px;line-height:1.5;color:var(--text-secondary);background:var(--badge-bg);border:1px solid var(--divider);border-radius:12px;padding:8px 10px}
.footer-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:4px;flex-wrap:wrap}
.footer-right{display:flex;gap:8px}
@media (max-width:520px){.city-grid{grid-template-columns:repeat(3,1fr)}.grid-2{grid-template-columns:1fr}}
</style>
