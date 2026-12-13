import { onMounted, onUnmounted, computed, ref } from 'vue'

export function useViewport(breakpoint = 860) {
  const width = ref(window.innerWidth), height = ref(window.innerHeight)
  function resize() {
    width.value = window.innerWidth
    height.value = window.innerHeight
  }
  onMounted(() => window.addEventListener('resize', resize))
  onUnmounted(() => window.removeEventListener('resize', resize))
  return { width, height, isMobile: computed(() => width.value < breakpoint && !(height.value <= 540 && width.value >= 700)) }
}
