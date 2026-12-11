import { isAmapValidCoord } from '../amapGuard'
import { validateField } from '../inputGuard'
import { SECURITY_CONFIG } from '../securityConfig'

const AMAP_SDK_TIMEOUT_MS = 10_000

let loaderPromise: Promise<any> | null = null
let loadedKey = ''
let loadedSec = ''
let scriptEl: HTMLScriptElement | null = null

export interface PoiResult {
  name: string
  lng: number
  lat: number
  address: string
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
    s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&plugin=AMap.PlaceSearch,AMap.Geocoder&callback=${cbName}`
    s.onerror = () => fail('高德地图 SDK 加载失败，请检查 Key、安全密钥或域名白名单')
    scriptEl = s
    document.head.appendChild(s)
  })

  return loaderPromise
}

export async function searchAmapPoiCandidates(
  keyword: string,
  city: string,
  apiKey: string,
  securityCode: string,
  limit: number = SECURITY_CONFIG.limits.maxPoiCandidates
): Promise<PoiResult[]> {
  const kwCheck = validateField(keyword, 'placeSearchQuery', { required: true })
  if (!apiKey.trim() || !kwCheck.ok) return []
  const cleanKw = kwCheck.value
  const cleanCity = city.trim().slice(0, SECURITY_CONFIG.fields.cityName.maxLength)
  const AMap = await loadAmapSdk(apiKey, securityCode)
  const runSearch = (citylimit: boolean) =>
    new Promise<PoiResult[]>((resolve) => {
      try {
        new AMap.PlaceSearch({ city: cleanCity || '全国', pageSize: Math.max(1, Math.min(10, limit)), citylimit }).search(
          cleanKw,
          (status: string, result: any) => {
            const pois = status === 'complete' && Array.isArray(result?.poiList?.pois) ? result.poiList.pois : []
            resolve(
              pois
                .filter((p: any) => p?.location && isAmapValidCoord(Number(p.location.lng), Number(p.location.lat)))
                .map((p: any) => ({
                  name: p.name || cleanKw,
                  lng: Number(p.location.lng),
                  lat: Number(p.location.lat),
                  address: p.address || p.cityname || p.adname || ''
                }))
            )
          }
        )
      } catch {
        resolve([])
      }
    })
  const hasCity = !!cleanCity && cleanCity !== '全国'
  if (hasCity) {
    const local = await runSearch(true)
    if (local.length) return local
  }
  return runSearch(false)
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
    const province = String(p.pname || '').trim()
    const city = String(p.cityname || '').trim()
    const district = String(p.adname || '').trim()
    const rawName = String(p.name || city || district || q).trim()
    const parts = [province, city !== province ? city : '', district && district !== city ? district : ''].filter(Boolean)
    const fullPath = parts.join(' · ') || rawName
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
  securityCode: string
): Promise<PoiResult | null> {
  const list = await searchAmapPoiCandidates(keyword, city, apiKey, securityCode, 1)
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
          const name =
            regeo.pois?.[0]?.name ||
            regeo.aois?.[0]?.name ||
            regeo.addressComponent?.township ||
            regeo.addressComponent?.district ||
            '地图标点'
          resolve({ name, address: regeo.formattedAddress || '' })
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
          const cleaned = String(raw).replace(/市$/, '').trim()
          resolve(cleaned || null)
        }
      )
    } catch {
      resolve(null)
    }
  })
}
