export interface CityPreset {
  name: string
  lng: number
  lat: number
  tag: string
}

export const CITY_PRESETS: CityPreset[] = [
  { name: '厦门', lng: 118.0894, lat: 24.4798, tag: '海岛' },
  { name: '成都', lng: 104.0668, lat: 30.5728, tag: '美食' },
  { name: '上海', lng: 121.4737, lat: 31.2304, tag: '都市' },
  { name: '北京', lng: 116.4074, lat: 39.9042, tag: '古都' },
  { name: '杭州', lng: 120.1551, lat: 30.2741, tag: '湖山' },
  { name: '重庆', lng: 106.5516, lat: 29.563, tag: '山城' },
  { name: '西安', lng: 108.9398, lat: 34.3416, tag: '历史' },
  { name: '南京', lng: 118.7969, lat: 32.0603, tag: '金陵' },
  { name: '苏州', lng: 120.5853, lat: 31.2989, tag: '园林' },
  { name: '青岛', lng: 120.3826, lat: 36.0671, tag: '海滨' },
  { name: '广州', lng: 113.2644, lat: 23.1291, tag: '岭南' },
  { name: '深圳', lng: 114.0579, lat: 22.5431, tag: '湾区' },
  { name: '大理', lng: 100.2257, lat: 25.5894, tag: '洱海' },
  { name: '三亚', lng: 109.5119, lat: 18.2528, tag: '海湾' },
  { name: '长沙', lng: 112.9388, lat: 28.2282, tag: '夜游' },
  { name: '武汉', lng: 114.3054, lat: 30.5931, tag: '江城' },
  { name: '香港', lng: 114.1694, lat: 22.3193, tag: '港岛' },
  { name: '东京', lng: 139.6917, lat: 35.6895, tag: '日本' },
  { name: '京都', lng: 135.7681, lat: 35.0116, tag: '古韵' },
  { name: '新加坡', lng: 103.8198, lat: 1.3521, tag: '狮城' }
]

export function resolveCityCenter(cityName: string): { lng: number; lat: number } {
  const clean = (cityName || '').trim().replace(/市$/, '')
  const exact = CITY_PRESETS.find((c) => c.name === clean || clean.includes(c.name) || c.name.includes(clean))
  if (exact) return { lng: exact.lng, lat: exact.lat }
  return { lng: 116.4074, lat: 39.9042 }
}
