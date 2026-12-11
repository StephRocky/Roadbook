<template>
  <div class="app-root">
    <IconGalleryView v-if="iconsOpen" @close="iconsOpen = false" />
    <DesktopView
      v-else-if="!isMobile"
      @open-settings="settingsOpen = true"
      @open-markdown="markdownOpen = true"
      @open-poster="posterOpen = true"
      @open-icon-picker="openIconPicker"
      @open-add-waypoint="openAddWaypoint"
      @open-edit-waypoint="openEditWaypoint"
      @open-city-switch="citySwitchOpen = true"
    />
    <MobileView
      v-else
      @open-settings="settingsOpen = true"
      @open-markdown="markdownOpen = true"
      @open-poster="posterOpen = true"
      @open-icon-picker="openIconPicker"
      @open-add-waypoint="openAddWaypoint"
      @open-edit-waypoint="openEditWaypoint"
      @open-city-switch="citySwitchOpen = true"
    />

    <SettingsModal
      v-if="settingsOpen"
      @close="settingsOpen = false"
      @open-icons="openIconGallery"
    />
    <MarkdownModal v-if="markdownOpen" @close="markdownOpen = false" />
    <PosterModal v-if="posterOpen" @close="posterOpen = false" />
    <CitySwitchModal v-if="citySwitchOpen" @close="citySwitchOpen = false" />
    <WaypointFormModal
      v-if="waypointFormOpen"
      :waypoint="editingWaypoint"
      @close="closeWaypointForm"
    />
    <IconPickerModal
      v-if="iconPickerTargetId"
      :current-key="iconPickerCurrentKey"
      @select="onSelectIcon"
      @close="iconPickerTargetId = null"
    />

    <transition name="toast">
      <div v-if="store.state.toast" class="toast-pill liquid-glass-elevated">
        {{ store.state.toast }}
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { useTripStore } from '@/core/store'
import { useViewport } from '@/core/useViewport'
import type { GtaIconKey } from '@/core/types'

const DesktopView = defineAsyncComponent(() => import('@/views/desktop/DesktopView.vue'))
const MobileView = defineAsyncComponent(() => import('@/views/mobile/MobileView.vue'))
const IconGalleryView = defineAsyncComponent(() => import('@/views/icons/IconGalleryView.vue'))
const SettingsModal = defineAsyncComponent(() => import('@/components/glass/SettingsModal.vue'))
const MarkdownModal = defineAsyncComponent(() => import('@/components/glass/MarkdownModal.vue'))
const PosterModal = defineAsyncComponent(() => import('@/components/glass/PosterModal.vue'))
const IconPickerModal = defineAsyncComponent(() => import('@/components/glass/IconPickerModal.vue'))
const WaypointFormModal = defineAsyncComponent(() => import('@/components/glass/WaypointFormModal.vue'))
const CitySwitchModal = defineAsyncComponent(() => import('@/components/glass/CitySwitchModal.vue'))

const store = useTripStore()
const { isMobile } = useViewport(860)

const settingsOpen = ref(false)
const markdownOpen = ref(false)
const posterOpen = ref(false)
const iconsOpen = ref(false)
const citySwitchOpen = ref(false)
const waypointFormOpen = ref(false)
const editingWaypointId = ref<string | null>(null)
const iconPickerTargetId = ref<string | null>(null)

const editingWaypoint = computed(() =>
  editingWaypointId.value
    ? store.activeDay.value?.waypoints.find((w) => w.id === editingWaypointId.value) || null
    : null
)

const iconPickerCurrentKey = computed(() =>
  iconPickerTargetId.value
    ? store.activeDay.value?.waypoints.find((w) => w.id === iconPickerTargetId.value)?.iconKey
    : undefined
)

const openIconPicker = (id: string) => {
  iconPickerTargetId.value = id
}

function openAddWaypoint() {
  editingWaypointId.value = null
  waypointFormOpen.value = true
}

function openEditWaypoint(id: string) {
  editingWaypointId.value = id
  waypointFormOpen.value = true
}

function closeWaypointForm() {
  waypointFormOpen.value = false
  editingWaypointId.value = null
}

function openIconGallery() {
  settingsOpen.value = false
  iconsOpen.value = true
}

function onSelectIcon(key: GtaIconKey) {
  if (iconPickerTargetId.value) store.updateWaypointIcon(iconPickerTargetId.value, key)
  iconPickerTargetId.value = null
}
</script>

<style scoped>
.app-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.toast-pill {
  position: fixed;
  top: 84px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 120;
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  pointer-events: none;
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px);
}
</style>
