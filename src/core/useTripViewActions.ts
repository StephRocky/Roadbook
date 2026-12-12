import { computed, ref } from 'vue'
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

  return { store, pendingDeleteDay, activeWaypoints, askDeleteDay, confirmDeleteDay }
}
