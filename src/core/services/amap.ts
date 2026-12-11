let loaderMod: any = null
let loaderPromise: Promise<any> | null = null
let loadedKey = ''
let loadedSec = ''

export interface PoiResult {
  name: string
  lng: number
  lat: number
  address: string
}

export function resetAmapLoader() {
  loaderPromise = null
  loadedKey = ''
  loadedSec = ''
  try {
    loaderMod?.reset?.()
  } catch {
    // ignore
  }
}

export async function loadAmapSdk(apiKey: string, securityCode: string): Promise<any> {
  const key = apiKey.trim()
  const sec = securityCode.trim()
  if (!key) throw new Error('未配置高德地图 JS API Key')
  if (loaderPromise && loadedKey === key && loadedSec === sec) return loaderPromise
  if (loadedKey && (loadedKey !== key || loadedSec !== sec)) resetAmapLoader()

  loadedKey = key
  loadedSec = sec
  if (sec) window._AMapSecurityConfig = { securityJsCode: sec }
  else delete window._AMapSecurityConfig

  if (!loaderMod) {
    const mod = await import('@amap/amap-jsapi-loader')
    loaderMod = mod.default || mod
  }

  loaderPromise = loaderMod
    .load({ key, version: '2.0', plugins: ['AMap.PlaceSearch', 'AMap.Geocoder'] })
    .catch((err: any) => {
      resetAmapLoader()
      throw new Error(err?.message || '高德地图 SDK 加载失败，请检查 Key、安全密钥或域名白名单')
    })

  return loaderPromise
}

export async function searchAmapPoiCandidates(
  keyword: string,
  city: string,
  apiKey: string,
  securityCode: string,
  limit = 5
): Promise<PoiResult[]> {
  if (!apiKey.trim() || !keyword.trim()) return []
  const AMap = await loadAmapSdk(apiKey, securityCode)
  const runSearch = (citylimit: boolean) =>
    new Promise<PoiResult[]>((resolve) => {
      new AMap.PlaceSearch({ city: city || '全国', pageSize: Math.max(1, Math.min(10, limit)), citylimit }).search(
        keyword,
        (status: string, result: any) => {
          const pois = status === 'complete' && Array.isArray(result?.poiList?.pois) ? result.poiList.pois : []
          resolve(
            pois
              .filter((p: any) => p?.location)
              .map((p: any) => ({
                name: p.name || keyword,
                lng: Number(p.location.lng),
                lat: Number(p.location.lat),
                address: p.address || p.cityname || p.adname || ''
              }))
          )
        }
      )
    })
  const hasCity = !!city && city !== '全国'
  if (hasCity) {
    const local = await runSearch(true)
    if (local.length) return local
  }
  return runSearch(false)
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
  if (!apiKey.trim()) return null
  const AMap = await loadAmapSdk(apiKey, securityCode)
  return new Promise((resolve) => {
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
  })
}

export async function reverseGeocodeCity(
  lng: number,
  lat: number,
  apiKey: string,
  securityCode: string
): Promise<string | null> {
  if (!apiKey.trim()) return null
  const AMap = await loadAmapSdk(apiKey, securityCode)
  return new Promise((resolve) => {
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
  })
}
