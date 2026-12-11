import { isLosSantosCity } from './cityMapData'
import { resolveCityCenter } from './cityPresets'
import type { Trip } from './types'

const FICTIONAL_CITY_RE =
  /洛圣都|los\s*santos|圣安地列斯|san\s*andreas|自由城|liberty\s*city|罪恶都市|vice\s*city|夜之城|night\s*city|哥谭|gotham|大都会|metropolis|瓦坎达|wakanda|霍格沃茨|hogwarts|艾泽拉斯|azeroth|提瓦特|璃月|蒙德|稻妻|匹诺康尼|赛博|虚构/i

export function isFictionalCityName(city: string): boolean {
  return FICTIONAL_CITY_RE.test((city || '').trim())
}

export function isAmapValidCoord(lng: number, lat: number): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false
  if (lng === 0 && lat === 0) return false
  return lng >= 72 && lng <= 136 && lat >= 3 && lat <= 55
}

export function validateTripStaticForAmap(
  trip: Trip,
  explicitCoordWpIds?: Set<string>
): { ok: true } | { ok: false; reason: string } {
  if (isFictionalCityName(trip.city)) {
    return {
      ok: false,
      reason: `高德底图仅支持真实城市，已拦截虚构城市「${trip.city}」的行程。如需使用虚拟地图请切换至离线战术底图。`
    }
  }
  const allWps = trip.days.flatMap((d) => d.waypoints)
  if (isLosSantosCity(trip.city, allWps)) {
    return {
      ok: false,
      reason: '检测到洛圣都虚拟坐标，高德底图已拦截导入。请切回离线战术底图后导入，或改用真实城市坐标。'
    }
  }
  for (const wp of allWps) {
    if (explicitCoordWpIds && !explicitCoordWpIds.has(wp.id)) continue
    if (!isAmapValidCoord(wp.lng, wp.lat)) {
      return {
        ok: false,
        reason: `地点「${wp.name}」包含越界或虚拟坐标 (${wp.lng}, ${wp.lat})，高德底图仅支持中国境内合法坐标，已拦截导入。`
      }
    }
  }
  return { ok: true }
}

export function createDefaultAmapTrip(cityName = '厦门'): Trip {
  const city = cityName.trim() || '厦门'
  const today = new Date()
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return {
    id: `trip_amap_${Date.now()}`,
    title: `${city}自由探索路线`,
    city,
    center: resolveCityCenter(city),
    createdAt: iso,
    days: [
      {
        id: `day_amap_${Date.now()}_1`,
        dayIndex: 1,
        date: iso,
        title: `${city}探索 Day 1`,
        waypoints: []
      }
    ]
  }
}
