<template>
  <div class="app-root" :class="{ coast }">
    <TripView
      :inert="!!dialog || !!store.state.routeWarning || !!confirmDraftRemoval"
      @open-settings="dialog = 'settings'"
      @open-markdown="openMarkdown"
      @open-poster="dialog = 'poster'"
      @open-icon-picker="id => openForm(id, 'picker')"
      @open-add-waypoint="openForm(null)"
      @open-edit-waypoint="openForm"
      @open-city-switch="openCitySwitch"
    />

    <OnboardingGuideBar
      v-if="store.showOnboarding.value" :inert="!!dialog || !!store.state.routeWarning || !!confirmDraftRemoval"
      @enter-real-map="enterRealMap"
    />

    <SettingsModal v-if="dialog === 'settings'" @close="dialog = null" @open-icons="dialog = 'icons'" />
    <IconGalleryModal v-if="dialog === 'icons'" @close="dialog = null" />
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

    <aside v-if="store.state.tripSaveWarning || store.state.conflictDrafts.length" class="trip-save-notice liquid-glass-elevated" :inert="!!dialog || !!store.state.routeWarning || !!confirmDraftRemoval" aria-label="行程保存状态">
      <div v-if="store.state.tripSaveWarning" role="alert">{{ store.state.tripSaveWarning }}</div>
      <button v-if="store.state.tripSaveWarning" type="button" class="liquid-btn" @click="downloadDraft()">导出本页 .md</button>
      <details v-if="store.state.conflictDrafts.length">
        <summary>冲突草稿（{{ store.state.conflictDrafts.length }}）</summary>
        <div v-for="key in store.state.conflictDrafts" :key="key" class="draft-row">
          <span>{{ draftDate(key) }}</span>
          <button type="button" class="liquid-btn" @click="downloadDraft(key)">下载 .md</button>
          <button type="button" class="liquid-btn" @click="downloadDraft(key, true)">JSON 备份</button>
          <button type="button" class="liquid-btn" @click="confirmDraftRemoval = key">移除</button>
        </div>
      </details>
    </aside>
    <ConfirmModal v-if="confirmDraftRemoval" title="移除冲突草稿？" message="请先确认已导出需要的内容。此操作仅移除草稿，不会修改已保存的行程。"
      confirm-text="确认移除" @confirm="removeDraft" @cancel="confirmDraftRemoval = null" />

    <transition name="toast">
      <div v-if="store.state.toast" role="status" class="toast-pill liquid-glass-elevated">{{ store.state.toast }}</div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DialogSurface from '@/components/glass/DialogSurface.vue'
import ConfirmModal from '@/components/glass/ConfirmModal.vue'
import { lazyPanel } from '@/components/glass/lazyPanel'
import OnboardingGuideBar from '@/components/glass/OnboardingGuideBar.vue'
import { useTripStore } from '@/core/store'
import type { GtaIconKey } from '@/core/types'
import { coast } from '@/core/support'
import TripView from '@/views/TripView.vue'

const CitySwitchModal = lazyPanel(() => import('@/components/glass/CitySwitchModal.vue'), dismiss)
const IconGalleryModal = lazyPanel(() => import('@/components/glass/IconGalleryModal.vue'), dismiss)
const IconPickerModal = lazyPanel(() => import('@/components/glass/IconPickerModal.vue'), dismiss)
const MarkdownModal = lazyPanel(() => import('@/components/glass/MarkdownModal.vue'), dismiss)
const PosterModal = lazyPanel(() => import('@/components/glass/PosterModal.vue'), dismiss)
const SettingsModal = lazyPanel(() => import('@/components/glass/SettingsModal.vue'), dismiss)
const WaypointFormModal = lazyPanel(() => import('@/components/glass/WaypointFormModal.vue'), dismiss)

const store = useTripStore()
const confirmDraftRemoval = ref<string | null>(null)
function draftDate(key: string) {
  return new Date(Number(key.split(':')[1])).toLocaleString()
}
async function downloadDraft(key?: string, json = false) {
  const draft = key ? store.readConflictDraft(key) : { trip: store.state.trip, raw: JSON.stringify(store.state.trip) }
  if (!draft) { store.showToast('草稿不存在或无法读取'); return }
  const content = json ? draft.raw : (await import('@/core/markdownParser')).exportTripToMarkdown(draft.trip)
  const url = URL.createObjectURL(new Blob([content], { type: json ? 'application/json' : 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = `roadbook-draft-${key?.split(':')[1] || Date.now()}.${json ? 'json' : 'md'}`; a.click()
  URL.revokeObjectURL(url)
}
function removeDraft() {
  if (confirmDraftRemoval.value) store.removeConflictDraft(confirmDraftRemoval.value)
  confirmDraftRemoval.value = null
}

const dialog = ref<'settings' | 'icons' | 'markdown' | 'poster' | 'city' | 'form' | 'picker' | null>(null)
const citySwitchMode = ref<'add' | 'edit'>('add')
const editingWaypointId = ref<string | null>(null)
const editingWaypoint = computed(() => store.activeDay.value.waypoints.find(w => w.id === editingWaypointId.value) ?? null)

function dismiss() { dialog.value = null }

let opener: HTMLElement | null = null
watch(() => Boolean(dialog.value || store.state.routeWarning || confirmDraftRemoval.value), active => {
  if (active) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  else requestAnimationFrame(() => {
    if (!dialog.value && !store.state.routeWarning && !confirmDraftRemoval.value && document.activeElement === document.body) opener?.focus({preventScroll:true})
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
.trip-save-notice{position:fixed;top:112px;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 24px);max-height:40vh;overflow:auto;z-index:85;border-radius:16px;padding:12px;font-size:13px;color:var(--text-primary);display:flex;flex-direction:column;gap:8px}
.trip-save-notice summary{cursor:pointer}
.draft-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:8px}
.warn-msg{margin:0;font-size:13.5px;line-height:1.6;color:var(--text-secondary)}
.toast-pill{position:fixed;top:78px;width:max-content;max-width:90vw;text-align:center;left:50%;transform:translateX(-50%);z-index:120;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;color:var(--text-primary);pointer-events:none}
.toast-enter-active,.toast-leave-active{transition:all .24s cubic-bezier(.22,1,.36,1)}
.toast-enter-from,.toast-leave-to{opacity:0;transform:translate(-50%,-10px)}
</style>
