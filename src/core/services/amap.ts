import { isAmapValidCoord } from '../amapGuard'
import { findCityPreset, findProvincePreset, getProvinceBounds, getProvinceCities, type RegionBounds } from '../cityPresets'
import { sanitizeField, validateField } from '../inputGuard'
import { SECURITY_CONFIG } from '../securityConfig'
import type { MapScope } from '../types'

const AMAP_SDK_TIMEOUT_MS = 10_000

let loaderPromise: Promise<any> | null = null
let loadedKey = ''
let loadedSec = ''
let scriptEl: HTMLScriptElement | null = null
const districtBoundsCache = new Map<string, RegionBounds | null>()

export interface PoiResult {
  name: string
  lng: number
  lat: number
  address: string
  province?: string
  city?: string
  district?: string
}

export interface CityCandidate {
  name: string
  province: string
  city: string
  district: string
  fullPath: string
  lng: number
  lat: number
}

export function resetAmapLoader() {
  loaderPromise = null
  loadedKey = ''
  loadedSec = ''
  scriptEl?.remove()
  scriptEl = null
  try { delete (window as any).AMap } catch { /* ignore */ }
}

export function loadAmapSdk(apiKey: string, securityCode: string): Promise<any> {
  const keyCheck = validateField(apiKey, 'amapKey', { required: true })
  if (!keyCheck.ok) return Promise.reject(new Error(keyCheck.error))
  const secCheck = validateField(securityCode, 'amapSecurityCode', { required: false })
  if (!secCheck.ok) return Promise.reject(new Error(secCheck.error))

  const key = keyCheck.value
  const sec = secCheck.value
  if (loaderPromise && loadedKey === key && loadedSec === sec) return loaderPromise
  if (loadedKey && (loadedKey !== key || loadedSec !== sec)) resetAmapLoader()

  loadedKey = key
  loadedSec = sec
  if (sec) window._AMapSecurityConfig = { securityJsCode: sec }
  else delete window._AMapSecurityConfig

  if (window.AMap) {
    loaderPromise = Promise.resolve(window.AMap)
    return loaderPromise
  }

  loaderPromise = new Promise<any>((resolve, reject) => {
    let settled = false
    const cbName = `__amapInit_${Date.now()}`
    let timer: number | undefined
    const cleanup = () => {
      if (timer !== undefined) { window.clearTimeout(timer); timer = undefined }
      try { delete (window as any)[cbName] } catch { /* ignore */ }
    }
    const fail = (msg: string) => {
      if (settled) return
      settled = true
      cleanup()
      resetAmapLoader()
      reject(new Error(msg))
    }
    timer = window.setTimeout(() => fail('高德地图 SDK 加载超时，已切换至离线模拟底图'), AMAP_SDK_TIMEOUT_MS)
    ;(window as any)[cbName] = () => {
      if (settled) return
      settled = true
      cleanup()
      if (window.AMap) resolve(window.AMap)
      else { resetAmapLoader(); reject(new Error('高德地图 SDK 初始化失败')) }
    }
    const s = document.createElement('script')
    s.async = true
    s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&plugin=AMap.PlaceSearch,AMap.Geocoder,AMap.DistrictSearch&callback=${cbName}`
    s.onerror = () => fail('高德地图 SDK 加载失败，请检查 Key、安全密钥或域名白名单')
    scriptEl = s
    document.head.appendChild(s)
  })

  return loaderPromise
}

export async function getAmapDistrictBounds(
  regionName: string,
  scope: MapScope,
  apiKey: string,
  securityCode: string
): Promise<RegionBounds | null> {
  const cleanName = regionName.trim().slice(0, SECURITY_CONFIG.fields.cityName.maxLength)
  if (!apiKey.trim() || !cleanName) return null
  const cacheKey = `${scope}:${cleanName}`
  if (districtBoundsCache.has(cacheKey)) return districtBoundsCache.get(cacheKey) ?? null

  const AMap = await loadAmapSdk(apiKey, securityCode)
  if (!AMap?.DistrictSearch) return null

  const queryName =
    scope === 'province'
      ? findProvincePreset(cleanName)?.fullName || cleanName
      : findCityPreset(cleanName)?.city || cleanName

  const result = await new Promise<RegionBounds | null>((resolve) => {
    try {
      const ds = new AMap.DistrictSearch({
        level: scope === 'province' ? 'province' : 'city',
        subdistrict: 0,
        extensions: 'all'
      })
      ds.search(queryName, (status: string, res: any) => {
        const district = status === 'complete' ? res?.districtList?.[0] : null
        const boundaries = Array.isArray(district?.boundaries) ? district.boundaries : []
        if (!boundaries.length) return resolve(null)
        let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity
        for (const ring of boundaries) {
          if (!Array.isArray(ring)) continue
          for (const pt of ring) {
            const lng = Number(pt?.lng ?? pt?.[0])
            const lat = Number(pt?.lat ?? pt?.[1])
            if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue
            if (lng < minLng) minLng = lng
            if (lng > maxLng) maxLng = lng
            if (lat < minLat) minLat = lat
            if (lat > maxLat) maxLat = lat
          }
        }
        if (!Number.isFinite(minLng) || !Number.isFinite(maxLng) || !Number.isFinite(minLat) || !Number.isFinite(maxLat)) {
          return resolve(null)
        }
        const padLng = Math.max(scope === 'province' ? 0.35 : 0.12, (maxLng - minLng) * 0.05)
        const padLat = Math.max(scope === 'province' ? 0.28 : 0.1, (maxLat - minLat) * 0.05)
        const bMinLng = Math.max(73.4, +(minLng - padLng).toFixed(4))
        const bMaxLng = Math.min(135.2, +(maxLng + padLng).toFixed(4))
        const bMinLat = Math.max(16.0, +(minLat - padLat).toFixed(4))
        const bMaxLat = Math.min(53.6, +(maxLat + padLat).toFixed(4))
        resolve({
          minLng: bMinLng,
          maxLng: bMaxLng,
          minLat: bMinLat,
          maxLat: bMaxLat,
          centerLng: +((bMinLng + bMaxLng) / 2).toFixed(4),
          centerLat: +((bMinLat + bMaxLat) / 2).toFixed(4)
        })
      })
    } catch {
      resolve(null)
    }
  })
  districtBoundsCache.set(cacheKey, result)
  return result
}

function matchesRegionPoi(p: any, regionName: string, scope: MapScope): boolean {
  const pname = String(p?.pname || '').trim()
  const cityname = String(p?.cityname || '').trim()
  const adname = String(p?.adname || '').trim()
  const lng = Number(p?.location?.lng)
  const lat = Number(p?.location?.lat)

  if (scope === 'province') {
    const prov = findProvincePreset(regionName)
    const shortName = prov?.name || regionName.replace(/(?:维吾尔自治区|回族自治区|壮族自治区|特别行政区|自治区|省|市)$/, '') || regionName
    const fullName = prov?.fullName || regionName
    if (pname) {
      return pname === fullName || pname.includes(shortName) || fullName.includes(pname)
    }
    if (cityname) {
      if (cityname.includes(shortName)) return true
      const provCities = getProvinceCities(regionName)
      if (provCities.some((c) => cityname === c.city || cityname.includes(c.name))) return true
    }
    const bounds = getProvinceBounds(regionName)
    if (bounds && Number.isFinite(lng) && Number.isFinite(lat)) {
      return lng >= bounds.minLng && lng <= bounds.maxLng && lat >= bounds.minLat && lat <= bounds.maxLat
    }
    return false
  }

  const cityPreset = findCityPreset(regionName)
  const shortName = cityPreset?.name || regionName.replace(/(?:特别行政区|自治州|林区|地区|市|盟|县)$/, '') || regionName
  const fullName = cityPreset?.city || regionName
  // 如果预设带有明确省份且 POI 返回了 pname，先校验省份一致，避免重名区/市跨省误匹配
  if (cityPreset?.province && pname) {
    const provShort = cityPreset.province.replace(/(?:维吾尔自治区|回族自治区|壮族自治区|特别行政区|自治区|省|市)$/, '')
    if (pname !== cityPreset.province && !pname.includes(provShort) && !cityPreset.province.includes(pname)) {
      return false
    }
  }
  if (cityname) {
    return cityname === fullName || cityname.includes(shortName) || fullName.includes(cityname)
  }
  if (pname && (pname === fullName || pname.includes(shortName))) return true
  if (adname && (adname === fullName || adname.includes(shortName))) return true
  return false
}

function formatPoiAddress(p: any, scope: MapScope): string {
  const city = String(p?.cityname || '').trim()
  const district = String(p?.adname || '').trim()
  const rawAddr = String(p?.address || '').trim()
  if (scope === 'province') {
    const prefix = [city, district && district !== city ? district : ''].filter(Boolean).join(' · ')
    if (prefix && rawAddr && !rawAddr.includes(city)) return `${prefix} · ${rawAddr}`
    return rawAddr || prefix || String(p?.pname || '')
  }
  if (district && rawAddr && !rawAddr.includes(district)) return `${district} · ${rawAddr}`
  return rawAddr || district || city || ''
}

export async function searchAmapPoiCandidates(
  keyword: string,
  city: string,
  apiKey: string,
  securityCode: string,
  limit: number = SECURITY_CONFIG.limits.maxPoiCandidates,
  scope: MapScope = 'city'
): Promise<PoiResult[]> {
  const kwCheck = validateField(keyword, 'placeSearchQuery', { required: true })
  if (!apiKey.trim() || !kwCheck.ok) return []
  const cleanKw = kwCheck.value
  const cleanRegion = city.trim().slice(0, SECURITY_CONFIG.fields.cityName.maxLength)
  const AMap = await loadAmapSdk(apiKey, securityCode)
  const pageSize = Math.max(10, Math.min(25, limit * 3))

  const runRawSearch = (kw: string, searchCity: string, citylimit: boolean) =>
    new Promise<any[]>((resolve) => {
      try {
        new AMap.PlaceSearch({ city: searchCity || '全国', pageSize, citylimit, extensions: 'all' }).search(
          kw,
          (status: string, result: any) => {
            resolve(status === 'complete' && Array.isArray(result?.poiList?.pois) ? result.poiList.pois : [])
          }
        )
      } catch {
        resolve([])
      }
    })

  const collectFiltered = (rawList: any[], applyFilter: boolean, acc: PoiResult[], seen: Set<string>) => {
    for (const p of rawList) {
      if (!p?.location) continue
      const lng = Number(p.location.lng), lat = Number(p.location.lat)
      if (!isAmapValidCoord(lng, lat)) continue
      if (applyFilter && !matchesRegionPoi(p, cleanRegion, scope)) continue
      const name = sanitizeField(p.name || cleanKw, 'waypointName') || cleanKw
      const dedupeKey = `${name}|${lng.toFixed(4)}|${lat.toFixed(4)}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      acc.push({
        name,
        lng,
        lat,
        address: sanitizeField(formatPoiAddress(p, scope), 'waypointAddress'),
        province: sanitizeField(p.pname, 'cityName') || undefined,
        city: sanitizeField(p.cityname, 'cityName') || undefined,
        district: sanitizeField(p.adname, 'cityName') || undefined
      })
      if (acc.length >= limit) break
    }
  }

  const hasRegion = !!cleanRegion && cleanRegion !== '全国'
  const results: PoiResult[] = []
  const seen = new Set<string>()

  if (!hasRegion) {
    const raw = await runRawSearch(cleanKw, '全国', false)
    collectFiltered(raw, false, results, seen)
    return results
  }

  if (scope === 'province') {
    const prov = findProvincePreset(cleanRegion)
    const provShort = prov?.name || cleanRegion
    const provFull = prov?.fullName || cleanRegion
    const firstRaw = await runRawSearch(cleanKw, provFull, true)
    collectFiltered(firstRaw, true, results, seen)
    if (results.length < limit) {
      const scopedKw = cleanKw.includes(provShort) ? cleanKw : `${provShort}${cleanKw}`
      const secondRaw = await runRawSearch(scopedKw, '全国', false)
      collectFiltered(secondRaw, true, results, seen)
    }
    return results
  }

  const cityPreset = findCityPreset(cleanRegion)
  const cityQuery = cityPreset?.city || cleanRegion
  const firstRaw = await runRawSearch(cleanKw, cityQuery, true)
  collectFiltered(firstRaw, true, results, seen)
  if (!results.length && cityPreset && cityPreset.name !== cityQuery) {
    const secondRaw = await runRawSearch(cleanKw, cityPreset.name, true)
    collectFiltered(secondRaw, true, results, seen)
  }
  return results
}

export async function searchAmapCityCandidates(
  keyword: string,
  apiKey: string,
  securityCode: string,
  limit: number = SECURITY_CONFIG.limits.maxCityCandidates
): Promise<CityCandidate[]> {
  const kwCheck = validateField(keyword, 'cityName', { required: true })
  if (!apiKey.trim() || !kwCheck.ok) return []
  const q = kwCheck.value
  const AMap = await loadAmapSdk(apiKey, securityCode)
  const queryPlaces = (type?: string) =>
    new Promise<any[]>((resolve) => {
      try {
        new AMap.PlaceSearch({ city: '全国', pageSize: 10, extensions: 'all', ...(type ? { type } : {}) }).search(
          q,
          (status: string, result: any) => {
            resolve(status === 'complete' && Array.isArray(result?.poiList?.pois) ? result.poiList.pois : [])
          }
        )
      } catch {
        resolve([])
      }
    })

  let raw = await queryPlaces('190100')
  if (!raw.length) raw = await queryPlaces()

  const [minLng, maxLng] = SECURITY_CONFIG.geo.amapChinaLng
  const [minLat, maxLat] = SECURITY_CONFIG.geo.amapChinaLat
  const seen = new Set<string>()
  const list: CityCandidate[] = []
  for (const p of raw) {
    if (!p?.location) continue
    const lng = Number(p.location.lng), lat = Number(p.location.lat)
    if (!(lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat)) continue
    const province = sanitizeField(p.pname, 'cityName')
    const city = sanitizeField(p.cityname, 'cityName')
    const district = sanitizeField(p.adname, 'cityName')
    const rawName = sanitizeField(p.name || city || district || q, 'cityName') || q
    const parts = [province, city !== province ? city : '', district && district !== city ? district : ''].filter(Boolean)
    const fullPath = sanitizeField(parts.join(' · ') || rawName, 'waypointAddress')
    const dedupeKey = `${rawName}|${fullPath}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    list.push({ name: rawName, province, city, district, fullPath, lng, lat })
    if (list.length >= limit) break
  }
  return list
}

export async function searchAmapPoi(
  keyword: string,
  city: string,
  apiKey: string,
  securityCode: string,
  scope: MapScope = 'city'
): Promise<PoiResult | null> {
  const list = await searchAmapPoiCandidates(keyword, city, apiKey, securityCode, 1, scope)
  return list[0] || null
}

export async function reverseGeocodeAmap(
  lng: number,
  lat: number,
  apiKey: string,
  securityCode: string
): Promise<{ name: string; address: string } | null> {
  if (!apiKey.trim() || !isAmapValidCoord(lng, lat)) return null
  const AMap = await loadAmapSdk(apiKey, securityCode)
  return new Promise((resolve) => {
    try {
      new AMap.Geocoder({ radius: 500, extensions: 'all' }).getAddress(
        [lng, lat],
        (status: string, result: any) => {
          const regeo = status === 'complete' ? result?.regeocode : null
          if (!regeo) return resolve(null)
          const rawName =
            regeo.pois?.[0]?.name ||
            regeo.aois?.[0]?.name ||
            regeo.addressComponent?.township ||
            regeo.addressComponent?.district ||
            '地图标点'
          resolve({
            name: sanitizeField(rawName, 'waypointName') || '地图标点',
            address: sanitizeField(regeo.formattedAddress || '', 'waypointAddress')
          })
        }
      )
    } catch {
      resolve(null)
    }
  })
}

export async function reverseGeocodeCity(
  lng: number,
  lat: number,
  apiKey: string,
  securityCode: string
): Promise<string | null> {
  if (!apiKey.trim() || !isAmapValidCoord(lng, lat)) return null
  const AMap = await loadAmapSdk(apiKey, securityCode)
  return new Promise((resolve) => {
    try {
      new AMap.Geocoder({ radius: 1000, extensions: 'base' }).getAddress(
        [lng, lat],
        (status: string, result: any) => {
          const comp = status === 'complete' ? result?.regeocode?.addressComponent : null
          if (!comp) return resolve(null)
          const raw = (Array.isArray(comp.city) ? comp.city[0] : comp.city) || comp.province || ''
          const cleaned = sanitizeField(String(raw).replace(/市$/, '').trim(), 'cityName')
          resolve(cleaned || null)
        }
      )
    } catch {
      resolve(null)
    }
  })
}
