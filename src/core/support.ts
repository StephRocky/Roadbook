import { computed, shallowRef } from 'vue'

// Preview never confers a payment status. A public build must ignore even a copied preview record.
export function canPreviewSupport(dev: boolean, hostname: string) {
  return dev && ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
}
export const supportPreview = typeof location !== 'undefined' && canPreviewSupport(import.meta.env.DEV, location.hostname)

type Gifts = { coast: boolean; stamps: boolean }
const storageKey = 'roadbook_support_demo_v1'

function readGifts(): Gifts | null {
  if (!supportPreview) return null
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (typeof saved?.coast === 'boolean' && typeof saved.stamps === 'boolean') {
      return { coast: saved.coast, stamps: saved.stamps }
    }
  } catch { /* Missing or unavailable storage keeps the default appearance. */ }
  return null
}

const gifts = shallowRef(readGifts())
export const hasGifts = computed(() => gifts.value !== null)
export const coast = computed(() => gifts.value?.coast === true)
export const stamps = computed(() => gifts.value?.stamps === true)

export function setDemoGifts(next: Gifts | null) {
  if (!supportPreview) return false
  gifts.value = next
  try {
    if (next) localStorage.setItem(storageKey, JSON.stringify(next))
    else localStorage.removeItem(storageKey)
    return true
  } catch { return false }
}
