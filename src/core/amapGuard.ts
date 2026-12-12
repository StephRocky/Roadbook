import { resolveRegionCenter } from './cityPresets'
import { sanitizeField, sliceChars } from './inputGuard'
import { SECURITY_CONFIG } from './securityConfig'
import type { MapScope, RegionStop, Trip, Waypoint } from './types'

export interface AmapAuthConfig {
  mode: 'byok' | 'proxy' | 'none'
  key: string
  securityCode: string
  serviceHost: string
}

export function getPublicAmapConfig(): { key: string; serviceHost: string } {
  const env = import.meta.env
  const key = String(env?.VITE_AMAP_PUBLIC_KEY || '').trim()
  const serviceHost = String(env?.VITE_AMAP_SERVICE_HOST || '').trim().replace(/\/+$/, '')
  return { key, serviceHost }
}

export function resolveAmapAuth(userKey = '', userSecurityCode = ''): AmapAuthConfig {
  const k = userKey.trim()
  if (k) {
    return { mode: 'byok', key: k, securityCode: userSecurityCode.trim(), serviceHost: '' }
  }
  const pub = getPublicAmapConfig()
  if (pub.key && pub.serviceHost) {
    return { mode: 'proxy', key: pub.key, securityCode: '', serviceHost: pub.serviceHost }
  }
  return { mode: 'none', key: '', securityCode: '', serviceHost: '' }
}

export const isLosSantosCity = (city: string, wps: Waypoint[]) => {
  const c = (city || '').trim()
  const isLsName = c.includes('洛圣都') || c.toLowerCase().includes('los santos')
  if (!wps.length) return isLsName || !c
  const ax = wps.reduce((s, w) => s + w.lng, 0) / wps.length
  const ay = wps.reduce((s, w) => s + w.lat, 0) / wps.length
  return ax > -119.5 && ax < -117.0 && ay > 33.2 && ay < 35.0
}

const FICTIONAL_CITY_RE =
  /洛圣都|los\s*santos|圣安地列斯|san\s*andreas|自由城|liberty\s*city|罪恶都市|vice\s*city|夜之城|night\s*city|哥谭|gotham|大都会|metropolis|瓦坎达|wakanda|霍格沃茨|hogwarts|艾泽拉斯|azeroth|提瓦特|璃月|蒙德|稻妻|匹诺康尼|赛博|虚构/i

export function isFictionalCityName(city: string): boolean {
  return FICTIONAL_CITY_RE.test((city || '').trim())
}

export function isAmapValidCoord(lng: number, lat: number): boolean {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return false
  if (lng === 0 && lat === 0) return false
  const [minLng, maxLng] = SECURITY_CONFIG.geo.amapChinaLng
  const [minLat, maxLat] = SECURITY_CONFIG.geo.amapChinaLat
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat
}

export function validateStopStaticForAmap(
  stop: RegionStop,
  explicitCoordWpIds?: Set<string>
): { ok: true } | { ok: false; reason: string } {
  if (isFictionalCityName(stop.name)) {
    return {
      ok: false,
      reason: `高德底图仅支持真实地区，已拦截虚构地点「${stop.name}」。如需使用虚拟地图请切换至离线模拟地图。`
    }
  }
  const allWps = stop.days.flatMap((d) => d.waypoints)
  if (isLosSantosCity(stop.name, allWps)) {
    return {
      ok: false,
      reason: '检测到洛圣都虚拟坐标，高德底图已拦截导入。请切回离线模拟地图后导入，或改用真实地区坐标。'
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

export function validateTripStaticForAmap(
  trip: Trip,
  explicitCoordWpIds?: Set<string>
): { ok: true } | { ok: false; reason: string } {
  for (const stop of trip.stops) {
    const res = validateStopStaticForAmap(stop, explicitCoordWpIds)
    if (!res.ok) return res
  }
  return { ok: true }
}

export function createDefaultAmapTrip(regionName = '广州', scope: MapScope = 'city'): Trip {
  const name = sanitizeField(regionName, 'cityName') || '广州'
  const today = new Date()
  const day1Date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const ts = Date.now()
  return {
    id: `trip_amap_blank_${ts}`,
    createdAt: day1Date,
    stops: [
      {
        id: `stop_blank_${ts}_1`,
        name,
        title: sliceChars(`${name}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength),
        scope,
        center: resolveRegionCenter(name, scope),
        days: [
          {
            id: `day_blank_${ts}_1`,
            dayIndex: 1,
            date: day1Date,
            title: sliceChars(`${name}探索 Day 1`, SECURITY_CONFIG.fields.dayTitle.maxLength),
            waypoints: [],
            routeDrawn: false
          }
        ]
      }
    ]
  }
}
