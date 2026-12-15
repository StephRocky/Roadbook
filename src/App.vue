<template>
  <div class="app-root" :data-skin="theme.id">
    <TripView
      :inert="!!dialog || !!store.state.routeWarning"
      @open-appearance="dialog = 'appearance'"
      @open-settings="dialog = 'settings'"
      @open-markdown="openMarkdown"
      @open-poster="dialog = 'poster'"
      @open-icon-picker="id => openForm(id, 'picker')"
      @open-add-waypoint="openForm(null)"
      @open-edit-waypoint="openForm"
      @open-city-switch="openCitySwitch"
    />

    <OnboardingGuideBar
      v-if="store.showOnboarding.value" :inert="!!dialog || !!store.state.routeWarning"
      @enter-real-map="enterRealMap"
    />

    <PreviewStrip v-if="!dialog && !store.state.routeWarning" class="map-preview" />
    <SettingsModal v-if="dialog === 'settings'" v-show="!fromSettings" @close="dialog = null" @open-appearance="fromSettings = true" />
    <AppearancePanel v-if="dialog === 'appearance' || fromSettings" @close="closeAppearance" />
    <MarkdownModal v-if="dialog === 'markdown'" @close="dialog = null" />
    <PosterModal v-if="dialog === 'poster'" @close="dialog = null" />
    <CitySwitchModal v-if="dialog === 'city'" :mode="citySwitchMode" @close="dialog = null" />
    <WaypointFormModal v-if="dialog === 'form'" :waypoint="editingWaypoint" @close="dialog = null" />
    <IconPickerModal v-if="dialog === 'picker'" :current-key="editingWaypoint?.iconKey" @select="onSelectIcon" @close="dialog = null" />

    <DialogSurface v-if="store.state.routeWarning" @dismiss="store.dismissRouteWarning()">
      <div class="modal-card liquid-glass-elevated route-warn-modal">
        <div class="modal-head">
          <h3>{{ store.state.routeWarning.title }}</h3>
        </div>
        <p class="warn-msg">{{ store.state.routeWarning.message }}</p>
        <div class="footer-row">
          <button type="button" class="liquid-pill primary" @click="store.dismissRouteWarning()">我知道了</button>
        </div>
      </div>
    </DialogSurface>

    <transition name="toast">
      <div v-if="store.state.toast" role="status" class="toast-pill liquid-glass-elevated">{{ store.state.toast }}</div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import DialogSurface from '@/components/glass/DialogSurface.vue'
import { lazyPanel } from '@/components/glass/lazyPanel'
import OnboardingGuideBar from '@/components/glass/OnboardingGuideBar.vue'
import { useTripStore } from '@/core/store'
import type { GtaIconKey } from '@/core/types'
import { theme, unsaved } from '@/core/appearance'
import PreviewStrip from '@/components/glass/PreviewStrip.vue'
import TripView from '@/views/TripView.vue'

const CitySwitchModal = lazyPanel(() => import('@/components/glass/CitySwitchModal.vue'), dismiss)
const AppearancePanel = lazyPanel(() => import('@/components/glass/AppearancePanel.vue'), closeAppearance)
const IconPickerModal = lazyPanel(() => import('@/components/glass/IconPickerModal.vue'), dismiss)
const MarkdownModal = lazyPanel(() => import('@/components/glass/MarkdownModal.vue'), dismiss)
const PosterModal = lazyPanel(() => import('@/components/glass/PosterModal.vue'), dismiss)
const SettingsModal = lazyPanel(() => import('@/components/glass/SettingsModal.vue'), dismiss)
const WaypointFormModal = lazyPanel(() => import('@/components/glass/WaypointFormModal.vue'), dismiss)

const store = useTripStore()

const dialog = ref<'settings' | 'appearance' | 'markdown' | 'poster' | 'city' | 'form' | 'picker' | null>(null)
const citySwitchMode = ref<'add' | 'edit'>('add')
const editingWaypointId = ref<string | null>(null)
const editingWaypoint = computed(() => store.activeDay.value.waypoints.find(w => w.id === editingWaypointId.value) ?? null)

const fromSettings = ref(false)
// Settings stays mounted with its draft while a lazy panel temporarily hides it.
let settingsOpener: HTMLElement | null = null
watch(fromSettings, open => {
  if (open) settingsOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  else nextTick(() => settingsOpener?.focus({ preventScroll:true }))
})
function closeAppearance() {
  if (fromSettings.value) fromSettings.value = false
  else dismiss()
}
watch(unsaved, failed => { if (failed) store.showToast('外观未能保存，刷新后将丢失本次选择') })

function dismiss() { dialog.value = null }

let opener: HTMLElement | null = null
watch(() => Boolean(dialog.value || store.state.routeWarning), active => {
  if (active) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  else requestAnimationFrame(() => {
    if (!dialog.value && !store.state.routeWarning && document.activeElement === document.body) opener?.focus({preventScroll:true})
  })
})
function openCitySwitch(mode: 'add' | 'edit' = 'add') {
  citySwitchMode.value = mode
  dialog.value = 'city'
  if (store.showOnboarding.value && store.state.onboardingStep === 1) store.setOnboardingStep(2)
}
function openForm(id: string | null, mode: 'form' | 'picker' = 'form') {
  editingWaypointId.value = id
  dialog.value = mode
}
function openMarkdown() {
  dialog.value = 'markdown'
  if (store.showOnboarding.value && store.state.onboardingStep === 3) store.setOnboardingStep(4)
}
function enterRealMap(target: 'city' | 'skip') {
  store.finishOnboarding(target === 'skip' ? 'skipped' : 'done')
  if (target === 'skip') return
  if (!store.hasAmapAvailable.value) {
    dialog.value = 'settings'
    store.showToast('请先在设置中填入高德 Key，保存后即可启用真实城市地图')
    return
  }
  if (store.setMapMode('amap')) openCitySwitch('add')
}
function onSelectIcon(key: GtaIconKey) {
  if (editingWaypointId.value) store.updateWaypointIcon(editingWaypointId.value, key)
  dialog.value = null
}
</script>

<style scoped>
.app-root{position:relative;width:100%;height:100%;overflow:hidden}
.route-warn-modal{max-width:440px}
.warn-msg{margin:0;font-size:13.5px;line-height:1.6;color:var(--text-secondary)}
.toast-pill{position:fixed;top:78px;width:max-content;max-width:90vw;text-align:center;left:50%;transform:translateX(-50%);z-index:120;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;color:var(--text-primary);pointer-events:none}
.toast-enter-active,.toast-leave-active{transition:all .24s cubic-bezier(.22,1,.36,1)}
.toast-enter-from,.toast-leave-to{opacity:0;transform:translate(-50%,-10px)}
</style>
