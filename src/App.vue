<template>
  <div class="app-root">
    <!-- Clean Architecture: Independent View Layers sharing one Headless Store -->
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

    <!-- Floating Dev/Preview Mode Switcher (Bottom-Left on Desktop, Hidden on narrow real phones unless needed) -->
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

    <!-- Shared Liquid Glass Modals -->
    <SettingsModal v-if="settingsOpen" @close="settingsOpen = false" />
    <MarkdownModal v-if="markdownOpen" @close="markdownOpen = false" />
    <PosterModal v-if="posterOpen" @close="posterOpen = false" />
    <IconPickerModal
      v-if="iconPickerTargetId"
      :current-key="iconPickerCurrentKey"
      @select="onSelectIcon"
      @close="iconPickerTargetId = null"
    />

    <!-- Global Toast -->
    <transition name="toast">
      <div v-if="store.state.toast" class="toast-pill liquid-glass-elevated">
        {{ store.state.toast }}
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import IconPickerModal from '@/components/glass/IconPickerModal.vue'
import MarkdownModal from '@/components/glass/MarkdownModal.vue'
import PosterModal from '@/components/glass/PosterModal.vue'
import SettingsModal from '@/components/glass/SettingsModal.vue'
import { useTripStore } from '@/core/store'
import { useViewport } from '@/core/useViewport'
import DesktopView from '@/views/desktop/DesktopView.vue'
import IconGalleryView from '@/views/icons/IconGalleryView.vue'
import MobileView from '@/views/mobile/MobileView.vue'
import type { ActiveAppMode, GtaIconKey } from '@/core/types'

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
  if (store.state.viewMode === 'icons') return 'icons'
  if (store.state.viewMode === 'desktop') return 'desktop'
  if (store.state.viewMode === 'mobile') return 'mobile'
  return isMobileWidth.value ? 'mobile' : 'desktop'
})

const iconPickerCurrentKey = computed(() => {
  if (!iconPickerTargetId.value) return undefined
  return store.activeDay.value?.waypoints.find((w) => w.id === iconPickerTargetId.value)?.iconKey
})

function openIconPicker(waypointId: string) {
  iconPickerTargetId.value = waypointId
}

function onSelectIcon(key: GtaIconKey) {
  if (iconPickerTargetId.value) {
    store.updateWaypointIcon(iconPickerTargetId.value, key)
  }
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
  .mode-switcher {
    display: none;
  }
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
