<template>
  <div class="app-root">
    <IconGalleryView v-if="resolvedView === 'icons'" />
    <DesktopView
      v-else-if="resolvedView === 'desktop'"
      @open-settings="settingsOpen = true"
      @open-markdown="markdownOpen = true"
      @open-poster="posterOpen = true"
      @open-icon-picker="openIconPicker"
    />
    <MobileView
      v-else
      @open-settings="settingsOpen = true"
      @open-markdown="markdownOpen = true"
      @open-poster="posterOpen = true"
      @open-icon-picker="openIconPicker"
    />

    <div class="mode-switcher liquid-glass">
      <button
        v-for="m in modes"
        :key="m.key"
        class="mode-btn"
        :class="{ active: store.state.viewMode === m.key }"
        @click="store.state.viewMode = m.key"
      >
        {{ m.label }}
      </button>
    </div>

    <SettingsModal v-if="settingsOpen" @close="settingsOpen = false" />
    <MarkdownModal v-if="markdownOpen" @close="markdownOpen = false" />
    <PosterModal v-if="posterOpen" @close="posterOpen = false" />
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
import type { ActiveAppMode, GtaIconKey } from '@/core/types'

const DesktopView = defineAsyncComponent(() => import('@/views/desktop/DesktopView.vue'))
const MobileView = defineAsyncComponent(() => import('@/views/mobile/MobileView.vue'))
const IconGalleryView = defineAsyncComponent(() => import('@/views/icons/IconGalleryView.vue'))
const SettingsModal = defineAsyncComponent(() => import('@/components/glass/SettingsModal.vue'))
const MarkdownModal = defineAsyncComponent(() => import('@/components/glass/MarkdownModal.vue'))
const PosterModal = defineAsyncComponent(() => import('@/components/glass/PosterModal.vue'))
const IconPickerModal = defineAsyncComponent(() => import('@/components/glass/IconPickerModal.vue'))

const store = useTripStore()
const { isMobileWidth } = useViewport(860)

const settingsOpen = ref(false)
const markdownOpen = ref(false)
const posterOpen = ref(false)
const iconPickerTargetId = ref<string | null>(null)

const modes: { key: ActiveAppMode; label: string }[] = [
  { key: 'auto', label: '自适应' },
  { key: 'desktop', label: '桌面视图' },
  { key: 'mobile', label: '移动视图' },
  { key: 'icons', label: '图标库(20)' }
]

const resolvedView = computed<'desktop' | 'mobile' | 'icons'>(() => {
  const vm = store.state.viewMode
  return vm === 'auto' ? (isMobileWidth.value ? 'mobile' : 'desktop') : vm
})

const iconPickerCurrentKey = computed(() =>
  iconPickerTargetId.value
    ? store.activeDay.value?.waypoints.find((w) => w.id === iconPickerTargetId.value)?.iconKey
    : undefined
)

const openIconPicker = (id: string) => {
  iconPickerTargetId.value = id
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
.mode-switcher {
  position: fixed;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  z-index: 40;
  border-radius: 999px;
  padding: 4px;
  display: flex;
  gap: 3px;
}
.mode-btn {
  padding: 5px 11px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;
}
.mode-btn.active {
  background: var(--gta-gps);
  color: #fff;
}
@media (max-width: 640px) {
  .mode-switcher { display: none; }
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
