export interface CityPreset {
  name: string
  province: string
  city: string
  lng: number
  lat: number
}

export const CITY_PRESETS: CityPreset[] = [
  { name: '厦门', province: '福建省', city: '厦门市', lng: 118.0894, lat: 24.4798 },
  { name: '成都', province: '四川省', city: '成都市', lng: 104.0668, lat: 30.5728 },
  { name: '上海', province: '上海市', city: '上海市', lng: 121.4737, lat: 31.2304 },
  { name: '北京', province: '北京市', city: '北京市', lng: 116.4074, lat: 39.9042 },
  { name: '杭州', province: '浙江省', city: '杭州市', lng: 120.1551, lat: 30.2741 },
  { name: '重庆', province: '重庆市', city: '重庆市', lng: 106.5516, lat: 29.563 },
  { name: '西安', province: '陕西省', city: '西安市', lng: 108.9398, lat: 34.3416 },
  { name: '南京', province: '江苏省', city: '南京市', lng: 118.7969, lat: 32.0603 },
  { name: '苏州', province: '江苏省', city: '苏州市', lng: 120.5853, lat: 31.2989 },
  { name: '青岛', province: '山东省', city: '青岛市', lng: 120.3826, lat: 36.0671 },
  { name: '广州', province: '广东省', city: '广州市', lng: 113.2644, lat: 23.1291 },
  { name: '深圳', province: '广东省', city: '深圳市', lng: 114.0579, lat: 22.5431 },
  { name: '大理', province: '云南省', city: '大理白族自治州', lng: 100.2257, lat: 25.5894 },
  { name: '三亚', province: '海南省', city: '三亚市', lng: 109.5119, lat: 18.2528 },
  { name: '长沙', province: '湖南省', city: '长沙市', lng: 112.9388, lat: 28.2282 },
  { name: '武汉', province: '湖北省', city: '武汉市', lng: 114.3054, lat: 30.5931 },
  { name: '香港', province: '香港特别行政区', city: '香港', lng: 114.1694, lat: 22.3193 }
]

export function resolveCityCenter(cityName: string): { lng: number; lat: number } {
  const clean = (cityName || '').trim().replace(/市$/, '')
  const exact = CITY_PRESETS.find((c) => c.name === clean || clean.includes(c.name) || c.name.includes(clean))
  if (exact) return { lng: exact.lng, lat: exact.lat }
  return { lng: 116.4074, lat: 39.9042 }
}
