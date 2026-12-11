import { onMounted, onUnmounted, ref } from 'vue'

function detectMobileUa(): boolean {
  if (typeof navigator === 'undefined') return false
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData
  if (uaData && typeof uaData.mobile === 'boolean') return uaData.mobile
  return /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent)
}

export function useViewport(breakpoint = 860) {
  const check = () => detectMobileUa() || (typeof window !== 'undefined' && window.innerWidth < breakpoint)
  const isMobile = ref(check())

  const update = () => {
    isMobile.value = check()
  }

  onMounted(() => {
    update()
    window.addEventListener('resize', update)
  })

  onUnmounted(() => {
    window.removeEventListener('resize', update)
  })

  return { isMobile }
}
