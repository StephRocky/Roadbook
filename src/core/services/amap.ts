import { isAmapValidCoord, resolveAmapAuth } from '../amapGuard'
import { findCityPreset, findProvincePreset, getProvinceBounds, getProvinceCities, type RegionBounds } from '../cityPresets'
import { sanitizeField, validateField } from '../inputGuard'
import { SECURITY_CONFIG } from '../securityConfig'
import type { MapScope } from '../types'

const AMAP_SDK_TIMEOUT_MS = 10_000
const MAX_SEARCH_CACHE_ENTRIES = 120

let loaderPromise: Promise<any> | null = null
let loadedSig = ''
let scriptEl: HTMLScriptElement | null = null
const districtBoundsCache = new Map<string, RegionBounds | null>()
const poiSearchCache = new Map<string, PoiResult[]>()
const citySearchCache = new Map<string, CityCandidate[]>()

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T) {
  if (map.size >= MAX_SEARCH_CACHE_ENTRIES) {
    const firstKey = map.keys().next().value
    if (firstKey !== undefined) map.delete(firstKey)
  }
  map.set(key, value)
}

export class AmapQuotaError extends Error {
  readonly code = 'AMAP_QUOTA_LIMITED'
  constructor(message = '今日免费体验检索额度已用完，可在「设置」填入自己的高德 Key，或直接导入 AI 路书 / 长按地图标点继续') {
    super(message)
    this.name = 'AmapQuotaError'
  }
}

export function isAmapQuotaError(err: unknown): err is AmapQuotaError {
  return err instanceof AmapQuotaError || (typeof err === 'object' && err !== null && (err as any).code === 'AMAP_QUOTA_LIMITED')
}

function isQuotaLimitResponse(res: unknown): boolean {
  const text = typeof res === 'string' ? res : JSON.stringify(res || '')
  return /OVER_LIMIT|CUQPS|QUOTA|429|TOO_MANY_REQUESTS|LIMIT_EXCEEDED/i.test(text)
}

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
  loadedSig = ''
  scriptEl?.remove()
  scriptEl = null
  try { delete (window as any).AMap } catch { /* ignore */ }
}

export function loadAmapSdk(apiKey: string, securityCode = '', explicitServiceHost = ''): Promise<any> {
  const auth = explicitServiceHost
    ? { mode: 'proxy' as const, key: apiKey.trim(), securityCode: '', serviceHost: explicitServiceHost.trim().replace(/\/+$/, '') }
    : resolveAmapAuth(apiKey, securityCode)

  if (auth.mode === 'none') {
    return Promise.reject(new Error('未配置高德地图 Key'))
  }

  const keyCheck = validateField(auth.key, 'amapKey', { required: true })
  if (!keyCheck.ok) return Promise.reject(new Error(keyCheck.error))
  const secCheck = validateField(auth.securityCode, 'amapSecurityCode', { required: false })
  if (!secCheck.ok) return Promise.reject(new Error(secCheck.error))

  const key = keyCheck.value
  const sec = auth.mode === 'byok' ? secCheck.value : ''
  const host = auth.mode === 'proxy' ? auth.serviceHost : ''
  const sig = `${auth.mode}|${key}|${sec}|${host}`

  if (loaderPromise && loadedSig === sig) return loaderPromise
  if (loadedSig && loadedSig !== sig) resetAmapLoader()

  loadedSig = sig
  if (host) {
    window._AMapSecurityConfig = { serviceHost: host }
  } else if (sec) {
    window._AMapSecurityConfig = { securityJsCode: sec }
  } else {
    delete window._AMapSecurityConfig
  }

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
  securityCode = '',
  serviceHost = ''
): Promise<RegionBounds | null> {
  const auth = serviceHost ? { mode: 'proxy', key: apiKey.trim(), securityCode: '', serviceHost } : resolveAmapAuth(apiKey, securityCode)
  const cleanName = regionName.trim().slice(0, SECURITY_CONFIG.fields.cityName.maxLength)
  if (!auth.key || !cleanName) return null
  const cacheKey = `${scope}:${cleanName}`
  if (districtBoundsCache.has(cacheKey)) return districtBoundsCache.get(cacheKey) ?? null

  const AMap = await loadAmapSdk(auth.key, auth.securityCode, auth.serviceHost)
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
  if (result) districtBoundsCache.set(cacheKey, result)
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
  securityCode = '',
  limit: number = SECURITY_CONFIG.limits.maxPoiCandidates,
  scope: MapScope = 'city',
  serviceHost = ''
): Promise<PoiResult[]> {
  const auth = serviceHost ? { mode: 'proxy', key: apiKey.trim(), securityCode: '', serviceHost } : resolveAmapAuth(apiKey, securityCode)
  const kwCheck = validateField(keyword, 'placeSearchQuery', { required: true })
  if (!auth.key || !kwCheck.ok) return []
  const cleanKw = kwCheck.value
  const cleanRegion = city.trim().slice(0, SECURITY_CONFIG.fields.cityName.maxLength)
  const cacheKey = `${scope}|${cleanRegion}|${cleanKw.toLowerCase()}|${limit}`
  const cached = poiSearchCache.get(cacheKey)
  if (cached) return cached

  const AMap = await loadAmapSdk(auth.key, auth.securityCode, auth.serviceHost)
  const pageSize = Math.max(10, Math.min(25, limit * 3))

  const runRawSearch = (kw: string, searchCity: string, citylimit: boolean) =>
    placeSearch(AMap, { city: searchCity || '全国', pageSize, citylimit, extensions: 'all' }, kw)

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
    setBoundedCache(poiSearchCache, cacheKey, results)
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
    setBoundedCache(poiSearchCache, cacheKey, results)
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
  setBoundedCache(poiSearchCache, cacheKey, results)
  return results
}

export async function searchAmapCityCandidates(
  keyword: string,
  apiKey: string,
  securityCode = '',
  limit: number = SECURITY_CONFIG.limits.maxCityCandidates,
  serviceHost = ''
): Promise<CityCandidate[]> {
  const auth = serviceHost ? { mode: 'proxy', key: apiKey.trim(), securityCode: '', serviceHost } : resolveAmapAuth(apiKey, securityCode)
  const kwCheck = validateField(keyword, 'cityName', { required: true })
  if (!auth.key || !kwCheck.ok) return []
  const q = kwCheck.value
  const cacheKey = `${q.toLowerCase()}|${limit}`
  const cached = citySearchCache.get(cacheKey)
  if (cached) return cached

  const AMap = await loadAmapSdk(auth.key, auth.securityCode, auth.serviceHost)
  const queryPlaces = (type?: string) => placeSearch(AMap, { city: '全国', pageSize: 10, extensions: 'all', ...(type ? { type } : {}) }, q)
  let raw = await queryPlaces('190100')
  if (!raw.length) raw = await queryPlaces()

  const seen = new Set<string>()
  const list: CityCandidate[] = []
  for (const p of raw) {
    if (!p?.location) continue
    const lng = Number(p.location.lng), lat = Number(p.location.lat)
    if (!isAmapValidCoord(lng, lat)) continue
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
  setBoundedCache(citySearchCache, cacheKey, list)
  return list
}

export async function searchAmapPoi(
  keyword: string,
  city: string,
  apiKey: string,
  securityCode = '',
  scope: MapScope = 'city',
  serviceHost = ''
): Promise<PoiResult | null> {
  const list = await searchAmapPoiCandidates(keyword, city, apiKey, securityCode, 1, scope, serviceHost)
  return list[0] || null
}

const placeSearch = (AMap: any, opts: Record<string, any>, kw: string) =>
  new Promise<any[]>((resolve, reject) => {
    try {
      new AMap.PlaceSearch(opts).search(kw, (status: string, res: any) => {
        if (status === 'complete' && Array.isArray(res?.poiList?.pois)) return resolve(res.poiList.pois)
        if (status === 'error' && isQuotaLimitResponse(res)) return reject(new AmapQuotaError())
        resolve([])
      })
    } catch {
      resolve([])
    }
  })

const regeocode = (AMap: any, lng: number, lat: number, radius: number, extensions: 'all' | 'base') =>
  new Promise<any>((resolve) => {
    try {
      new AMap.Geocoder({ radius, extensions }).getAddress([lng, lat], (status: string, res: any) =>
        resolve(status === 'complete' ? res?.regeocode || null : null)
      )
    } catch { resolve(null) }
  })

export async function reverseGeocodeAmap(
  lng: number, lat: number, apiKey: string, securityCode = '', serviceHost = ''
): Promise<{ name: string; address: string } | null> {
  const auth = serviceHost ? { mode: 'proxy', key: apiKey.trim(), securityCode: '', serviceHost } : resolveAmapAuth(apiKey, securityCode)
  if (!auth.key || !isAmapValidCoord(lng, lat)) return null
  const regeo = await regeocode(await loadAmapSdk(auth.key, auth.securityCode, auth.serviceHost), lng, lat, 500, 'all')
  if (!regeo) return null
  const rawName = regeo.pois?.[0]?.name || regeo.aois?.[0]?.name || regeo.addressComponent?.township || regeo.addressComponent?.district || '地图标点'
  return {
    name: sanitizeField(rawName, 'waypointName') || '地图标点',
    address: sanitizeField(regeo.formattedAddress || '', 'waypointAddress')
  }
}

export async function reverseGeocodeCity(
  lng: number, lat: number, apiKey: string, securityCode = '', serviceHost = ''
): Promise<string | null> {
  const auth = serviceHost ? { mode: 'proxy', key: apiKey.trim(), securityCode: '', serviceHost } : resolveAmapAuth(apiKey, securityCode)
  if (!auth.key || !isAmapValidCoord(lng, lat)) return null
  const comp = (await regeocode(await loadAmapSdk(auth.key, auth.securityCode, auth.serviceHost), lng, lat, 1000, 'base'))?.addressComponent
  if (!comp) return null
  const raw = (Array.isArray(comp.city) ? comp.city[0] : comp.city) || comp.province || ''
  return sanitizeField(String(raw).replace(/市$/, '').trim(), 'cityName') || null
}
