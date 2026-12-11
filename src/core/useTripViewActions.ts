import { computed, ref } from 'vue'
import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { useTripStore } from './store'
import type { DayPlan } from './types'

export function useTripViewActions() {
  const store = useTripStore()
  const pendingDeleteDay = ref<{ id: string; dayIndex: number; title: string; count: number } | null>(null)
  const activeWaypoints = computed(() => store.activeDay.value?.waypoints || [])

  function askDeleteDay(d: DayPlan) {
    pendingDeleteDay.value = { id: d.id, dayIndex: d.dayIndex, title: d.title, count: d.waypoints.length }
  }

  function confirmDeleteDay() {
    if (!pendingDeleteDay.value) return
    store.removeDay(pendingDeleteDay.value.id)
    pendingDeleteDay.value = null
  }

  async function handleDropPin(p: { lng: number; lat: number; name?: string; address?: string }) {
    const name = p.name || `地图标点 ${activeWaypoints.value.length + 1}`
    await store.addWaypoint({
      name, iconKey: inferGtaIcon(name), lng: p.lng, lat: p.lat,
      address: p.address || `${p.lng.toFixed(4)}, ${p.lat.toFixed(4)}`,
      note: '长按地图添加的坐标点', timeConstraint: { type: 'none' }, checkedIn: false
    }, false)
  }

  return { store, pendingDeleteDay, activeWaypoints, askDeleteDay, confirmDeleteDay, handleDropPin }
}
