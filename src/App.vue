<template>
  <div class="app-root">
    <component
      :is="isMobile ? MobileView : DesktopView"
      :picking-label="pickingLabel"
      @open-settings="settingsOpen = true"
      @open-markdown="openMarkdown"
      @open-poster="posterOpen = true"
      @open-icon-picker="id => (iconPickerTargetId = id)"
      @open-add-waypoint="openForm(null)"
      @open-edit-waypoint="openForm"
      @open-city-switch="openCitySwitch"
      @pick-coord="onMapPicked"
      @cancel-pick="onCancelMapPick"
    />

    <OnboardingGuideBar
      v-if="store.showOnboarding.value"
      @open-city-switch="openCitySwitch('add')"
      @open-add-waypoint="openForm(null)"
      @open-markdown="openMarkdown"
      @enter-real-map="enterRealMap"
    />

    <SettingsModal v-if="settingsOpen" @close="settingsOpen = false" @open-icons="settingsOpen = false; iconsOpen = true" />
    <IconGalleryModal v-if="iconsOpen" @close="iconsOpen = false" />
    <MarkdownModal v-if="markdownOpen" @close="markdownOpen = false" />
    <PosterModal v-if="posterOpen" @close="posterOpen = false" />
    <CitySwitchModal v-if="citySwitchOpen" :mode="citySwitchMode" @close="citySwitchOpen = false" />
    <WaypointFormModal v-if="waypointFormOpen" :waypoint="editingWaypoint" :draft-state="formDraftState" @pick-on-map="onStartMapPick" @close="closeWaypointForm" />
    <IconPickerModal v-if="iconPickerTargetId" :current-key="iconPickerCurrentKey" @select="onSelectIcon" @close="iconPickerTargetId = null" />

    <div v-if="store.state.routeWarning" class="modal-backdrop" @click.self="store.dismissRouteWarning()">
      <div class="modal-card liquid-glass-elevated route-warn-modal">
        <div class="modal-head">
          <h3>⚠️ {{ store.state.routeWarning.title }}</h3>
        </div>
        <p class="warn-msg">{{ store.state.routeWarning.message }}</p>
        <div class="footer-row">
          <button type="button" class="liquid-pill primary" @click="store.dismissRouteWarning()">我知道了</button>
        </div>
      </div>
    </div>

    <transition name="toast">
      <div v-if="store.state.toast" class="toast-pill liquid-glass-elevated">{{ store.state.toast }}</div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import type { WaypointFormDraft } from '@/components/glass/WaypointFormModal.vue'
import { useTripStore } from '@/core/store'
import type { GtaIconKey } from '@/core/types'
import { useViewport } from '@/core/useViewport'

const DesktopView = defineAsyncComponent(() => import('@/views/desktop/DesktopView.vue'))
const MobileView = defineAsyncComponent(() => import('@/views/mobile/MobileView.vue'))
const IconGalleryModal = defineAsyncComponent(() => import('@/components/glass/IconGalleryModal.vue'))
const SettingsModal = defineAsyncComponent(() => import('@/components/glass/SettingsModal.vue'))
const MarkdownModal = defineAsyncComponent(() => import('@/components/glass/MarkdownModal.vue'))
const PosterModal = defineAsyncComponent(() => import('@/components/glass/PosterModal.vue'))
const IconPickerModal = defineAsyncComponent(() => import('@/components/glass/IconPickerModal.vue'))
const WaypointFormModal = defineAsyncComponent(() => import('@/components/glass/WaypointFormModal.vue'))
const CitySwitchModal = defineAsyncComponent(() => import('@/components/glass/CitySwitchModal.vue'))
const OnboardingGuideBar = defineAsyncComponent(() => import('@/components/glass/OnboardingGuideBar.vue'))

const store = useTripStore()
const { isMobile } = useViewport(860)

const settingsOpen = ref(false), markdownOpen = ref(false), posterOpen = ref(false), iconsOpen = ref(false), citySwitchOpen = ref(false), waypointFormOpen = ref(false)
const citySwitchMode = ref<'add' | 'edit'>('add')
const editingWaypointId = ref<string | null>(null)
const formDraftState = ref<WaypointFormDraft | null>(null)
const pickingContext = ref<{ waypointId: string | null; draft: WaypointFormDraft } | null>(null)
const iconPickerTargetId = ref<string | null>(null)

const findWp = (id: string | null) => (id ? store.activeDay.value?.waypoints.find(w => w.id === id) || null : null)
const pickingLabel = computed(() => (pickingContext.value ? pickingContext.value.draft.name.trim() || '未命名地点' : null))
const editingWaypoint = computed(() => findWp(editingWaypointId.value))
const iconPickerCurrentKey = computed(() => findWp(iconPickerTargetId.value)?.iconKey)

function openCitySwitch(mode: 'add' | 'edit' = 'add') {
  citySwitchMode.value = mode
  citySwitchOpen.value = true
  if (store.showOnboarding.value && store.state.onboardingStep === 1) store.setOnboardingStep(2)
}
function openForm(id: string | null) {
  editingWaypointId.value = id
  formDraftState.value = null
  waypointFormOpen.value = true
  if (store.showOnboarding.value && store.state.onboardingStep === 1) store.setOnboardingStep(2)
}
function openMarkdown() {
  markdownOpen.value = true
  if (store.showOnboarding.value && store.state.onboardingStep === 2) store.setOnboardingStep(3)
}
function enterRealMap(target: 'city' | 'markdown' | 'skip') {
  store.finishOnboarding(target === 'skip' ? 'skipped' : 'done')
  if (!store.hasAmapAvailable.value) {
    settingsOpen.value = true
    store.showToast('请先在设置中填入高德 Key，保存后即可启用真实城市地图')
    return
  }
  if (!store.setMapMode('amap')) return
  if (target === 'city') openCitySwitch('add')
  else if (target === 'markdown') markdownOpen.value = true
}
function closeWaypointForm() { waypointFormOpen.value = false; editingWaypointId.value = null; formDraftState.value = null }
function onStartMapPick(draft: WaypointFormDraft) { pickingContext.value = { waypointId: editingWaypointId.value, draft }; waypointFormOpen.value = false }
function onMapPicked(p: { lng: number; lat: number; address?: string }) {
  const ctx = pickingContext.value; if (!ctx) return
  formDraftState.value = { ...ctx.draft, lngText: String(p.lng), latText: String(p.lat), address: p.address || ctx.draft.address }
  editingWaypointId.value = ctx.waypointId; pickingContext.value = null; waypointFormOpen.value = true
  store.showToast(`已拾取坐标 (${p.lng.toFixed(4)}, ${p.lat.toFixed(4)})`)
}
function onCancelMapPick() {
  const ctx = pickingContext.value; if (!ctx) return
  formDraftState.value = ctx.draft; editingWaypointId.value = ctx.waypointId; pickingContext.value = null; waypointFormOpen.value = true
}
function onSelectIcon(key: GtaIconKey) {
  if (iconPickerTargetId.value) store.updateWaypointIcon(iconPickerTargetId.value, key)
  iconPickerTargetId.value = null
}
</script>

<style scoped>
.app-root{position:relative;width:100%;height:100%;overflow:hidden}
.route-warn-modal{max-width:440px}
.warn-msg{margin:0;font-size:13.5px;line-height:1.6;color:var(--text-secondary)}
.toast-pill{position:fixed;top:84px;left:50%;transform:translateX(-50%);z-index:120;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;color:var(--text-primary);pointer-events:none}
.toast-enter-active,.toast-leave-active{transition:all .24s cubic-bezier(.22,1,.36,1)}
.toast-enter-from,.toast-leave-to{opacity:0;transform:translate(-50%,-10px)}
</style>
