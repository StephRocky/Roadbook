let loaderPromise: Promise<any> | null = null
let loadedKey = ''

export interface PoiResult {
  name: string
  lng: number
  lat: number
  address: string
}

/** Dynamically load AMap JS API v2.0 with Security JS Code (Serverless / Client-side) */
export function loadAmapSdk(apiKey: string, securityCode: string): Promise<any> {
  if (!apiKey) {
    return Promise.reject(new Error('未配置高德地图 JS API Key'))
  }
  if (window.AMap && loadedKey === apiKey) {
    return Promise.resolve(window.AMap)
  }
  if (loaderPromise && loadedKey === apiKey) {
    return loaderPromise
  }

  loadedKey = apiKey
  if (securityCode) {
    window._AMapSecurityConfig = { securityJsCode: securityCode }
  }

  loaderPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('amap-js-sdk')
    if (existing) existing.remove()

    const script = document.createElement('script')
    script.id = 'amap-js-sdk'
    script.type = 'text/javascript'
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(apiKey)}&plugin=AMap.PlaceSearch,AMap.Geocoder`
    script.onload = () => {
      if (window.AMap) resolve(window.AMap)
      else reject(new Error('高德地图 SDK 加载失败'))
    }
    script.onerror = () => reject(new Error('无法加载高德地图脚本，请检查网络或 Key 权限'))
    document.head.appendChild(script)
  })

  return loaderPromise
}

/** Search POI via AMap JS Plugin (uses user's configured key) */
export async function searchAmapPoi(
  keyword: string,
  city: string,
  apiKey: string,
  securityCode: string
): Promise<PoiResult | null> {
  if (!apiKey) return null
  const AMap = await loadAmapSdk(apiKey, securityCode)

  return new Promise((resolve) => {
    AMap.plugin(['AMap.PlaceSearch'], () => {
      const placeSearch = new AMap.PlaceSearch({
        city: city || '全国',
        pageSize: 3,
        citylimit: false
      })
      placeSearch.search(keyword, (status: string, result: any) => {
        if (status === 'complete' && result?.poiList?.pois?.length > 0) {
          const top = result.poiList.pois[0]
          resolve({
            name: top.name || keyword,
            lng: Number(top.location.lng),
            lat: Number(top.location.lat),
            address: top.address || top.cityname || ''
          })
        } else {
          resolve(null)
        }
      })
    })
  })
}

/** Reverse geocode lng/lat into a readable place name and address via AMap.Geocoder */
export async function reverseGeocodeAmap(
  lng: number,
  lat: number,
  apiKey: string,
  securityCode: string
): Promise<{ name: string; address: string } | null> {
  if (!apiKey) return null
  const AMap = await loadAmapSdk(apiKey, securityCode)

  return new Promise((resolve) => {
    AMap.plugin(['AMap.Geocoder'], () => {
      const geocoder = new AMap.Geocoder({ radius: 500, extensions: 'all' })
      geocoder.getAddress([lng, lat], (status: string, result: any) => {
        if (status === 'complete' && result?.regeocode) {
          const regeo = result.regeocode
          const nearestPoi = regeo.pois?.[0]
          const name =
            nearestPoi?.name ||
            regeo.aois?.[0]?.name ||
            regeo.addressComponent?.township ||
            regeo.addressComponent?.district ||
            '地图标点'
          const address = regeo.formattedAddress || ''
          resolve({ name, address })
        } else {
          resolve(null)
        }
      })
    })
  })
}
