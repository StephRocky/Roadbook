import { onMounted, onUnmounted, ref } from 'vue'

export function useViewport(breakpoint = 860) {
  const isMobileWidth = ref(typeof window !== 'undefined' ? window.innerWidth < breakpoint : false)

  const update = () => {
    isMobileWidth.value = window.innerWidth < breakpoint
  }

  onMounted(() => {
    update()
    window.addEventListener('resize', update)
  })

  onUnmounted(() => {
    window.removeEventListener('resize', update)
  })

  return { isMobileWidth }
}
