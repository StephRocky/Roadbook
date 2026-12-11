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

export function createDefaultAmapTrip(cityName = '广州'): Trip {
  const city = cityName.trim() || '广州'
  const today = new Date()
  const fmt = (offset: number) => {
    const d = new Date(today)
    d.setDate(today.getDate() + offset)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const day1Date = fmt(0)
  const day2Date = fmt(1)
  return {
    id: 'trip_amap_guangzhou_demo_v1',
    title: '广州 48H 岭南漫游档案',
    city: '广州',
    center: resolveCityCenter('广州'),
    createdAt: day1Date,
    days: [
      {
        id: 'day_gz_1',
        dayIndex: 1,
        date: day1Date,
        title: '西关老城与珠江夜色',
        waypoints: [
          {
            id: 'wp_gz_101',
            name: '陈家祠',
            iconKey: 'heritage',
            lng: 113.2454,
            lat: 23.1257,
            address: '广州市荔湾区中山七路恩龙里34号',
            note: '岭南建筑艺术明珠，看三雕两塑开启老城漫游',
            timeConstraint: { type: 'hard', time: '09:30', label: '09:30' },
            checkedIn: false,
            isStart: true
          },
          {
            id: 'wp_gz_102',
            name: '永庆坊',
            iconKey: 'landmark',
            lng: 113.2378,
            lat: 23.1149,
            address: '广州市荔湾区恩宁路99号',
            note: '西关骑楼老街、李小龙祖居与非遗文创打卡',
            timeConstraint: { type: 'soft', slot: 'morning', label: '上午' },
            checkedIn: false
          },
          {
            id: 'wp_gz_103',
            name: '陶陶居总店（第十甫路）',
            iconKey: 'food',
            lng: 113.2452,
            lat: 23.1142,
            address: '广州市荔湾区第十甫路20号',
            note: '百年老字号早茶，打卡虾饺皇、烧鹅与双皮奶',
            timeConstraint: { type: 'soft', slot: 'noon', label: '中午' },
            checkedIn: false
          },
          {
            id: 'wp_gz_104',
            name: '沙面岛',
            iconKey: 'nature',
            lng: 113.2414,
            lat: 23.1066,
            address: '广州市荔湾区沙面大街',
            note: '欧陆风情建筑群与榕树江风散步',
            timeConstraint: { type: 'soft', slot: 'afternoon', label: '下午' },
            checkedIn: false
          },
          {
            id: 'wp_gz_105',
            name: '石室圣心大教堂',
            iconKey: 'photo',
            lng: 113.2597,
            lat: 23.118,
            address: '广州市越秀区一德路旧部前56号',
            note: '哥特式花岗岩教堂，下午四点光影最佳',
            timeConstraint: { type: 'hard', time: '16:00', label: '16:00' },
            checkedIn: false
          },
          {
            id: 'wp_gz_106',
            name: '广州塔',
            iconKey: 'night',
            lng: 113.3245,
            lat: 23.1065,
            address: '广州市海珠区阅江西路222号',
            note: '登塔俯瞰珠江两岸霓虹天际线',
            timeConstraint: { type: 'soft', slot: 'night', label: '夜景' },
            checkedIn: false,
            isEnd: true
          }
        ]
      },
      {
        id: 'day_gz_2',
        dayIndex: 2,
        date: day2Date,
        title: '东山口文艺与新城中轴',
        waypoints: [
          {
            id: 'wp_gz_201',
            name: '东山口',
            iconKey: 'cafe',
            lng: 113.2932,
            lat: 23.1235,
            address: '广州市越秀区署前路与庙前西街',
            note: '红砖洋楼、独立咖啡馆与潮流买手店漫步',
            timeConstraint: { type: 'soft', slot: 'morning', label: '上午' },
            checkedIn: false,
            isStart: true
          },
          {
            id: 'wp_gz_202',
            name: '北京路步行街',
            iconKey: 'shopping',
            lng: 113.2688,
            lat: 23.1246,
            address: '广州市越秀区北京路',
            note: '千年古道遗址与大佛寺打卡，顺路午餐补给',
            timeConstraint: { type: 'soft', slot: 'noon', label: '中午' },
            checkedIn: false
          },
          {
            id: 'wp_gz_203',
            name: '广东省博物馆',
            iconKey: 'museum',
            lng: 113.3263,
            lat: 23.1165,
            address: '广州市天河区珠江东路2号',
            note: '提前预约入馆，看潮州木雕与端砚馆藏',
            timeConstraint: { type: 'hard', time: '14:30', label: '14:30' },
            checkedIn: false
          },
          {
            id: 'wp_gz_204',
            name: '花城广场',
            iconKey: 'viewpoint',
            lng: 113.3237,
            lat: 23.1194,
            address: '广州市天河区珠江新城中轴线',
            note: '城市中轴线与广州塔同框日落收官',
            timeConstraint: { type: 'soft', slot: 'evening', label: '傍晚' },
            checkedIn: false,
            isEnd: true
          }
        ]
      }
    ]
  }
}
