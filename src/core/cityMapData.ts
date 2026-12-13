import { markRaw } from 'vue'
import { isLosSantosCity } from './amapGuard'
import { resolveCityCenter } from './cityPresets'
import type { Waypoint } from './types'

export type LngLat = [number, number]
export type PolyKind = 'land' | 'beach' | 'terrain-low' | 'terrain-mid' | 'terrain-high' | 'water' | 'park' | 'block' | 'block-tall'
export type RoadTier = 'ring' | 'arterial' | 'street' | 'alley'
export interface CityPolygon { id: string; points: LngLat[]; kind: PolyKind; lod?: 0 | 1 | 2 }
export interface CityRoad { id: string; points: LngLat[]; tier: RoadTier; closed?: boolean; name?: string; lod?: 0 | 1 | 2 }
export interface CityLabel { id: string; lng: number; lat: number; text: string; kind: 'district' | 'road' | 'water' | 'park' | 'poi'; lod: 0 | 1 | 2 }
export interface CityBounds { minLng: number; maxLng: number; minLat: number; maxLat: number; centerLng: number; centerLat: number }
export interface CityVectorMap { paint?: (ctx: CanvasRenderingContext2D, dark: boolean) => void; cityName: string; isCoastal: boolean; bounds: CityBounds; polygons: CityPolygon[]; roads: CityRoad[]; labels: CityLabel[] }

const r5 = (n: number) => Math.round(n * 1e5) / 1e5
const rng = (seed: number) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hashStr = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
const rotMap = (x: number, y: number, deg: number, pts: [number, number][]): LngLat[] => {
  const rad = deg * 0.0174533, c = Math.cos(rad), s = Math.sin(rad)
  return pts.map(([dx, dy]) => [r5(x + dx * c - dy * s), r5(y + dx * s + dy * c)])
}
const rectPts = (x: number, y: number, w: number, h: number, deg = 0) => { const hw = w / 2, hh = h / 2; return rotMap(x, y, deg, [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) }
const lPts = (x: number, y: number, w: number, h: number, deg = 0, flip = false) => { const hw = (flip ? -w : w) / 2, hh = h / 2; return rotMap(x, y, deg, [[-hw, -hh], [hw, -hh], [hw, -hh * .1], [0, -hh * .1], [0, hh], [-hw, hh]]) }
const loopPts = (cx: number, cy: number, rx: number, ry: number, seed: number, seg = 24, wob = .14): LngLat[] => {
  const rd = rng(seed), p1 = rd() * 6.283, p2 = rd() * 6.283, out: LngLat[] = []
  for (let i = 0; i < seg; i++) {
    const t = (i / seg) * 6.283185, m = 1 + wob * Math.sin(t * 2 + p1) + wob * .55 * Math.cos(t * 3 + p2)
    out.push([r5(cx + Math.cos(t) * rx * m), r5(cy + Math.sin(t) * ry * m)])
  }
  return out
}
const ribbonPts = (line: LngLat[], hw: number): LngLat[] => {
  const L: LngLat[] = [], R: LngLat[] = []
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * hw, ny = dx / len * hw
    L.push([r5(line[i][0] + nx), r5(line[i][1] + ny)]); R.unshift([r5(line[i][0] - nx), r5(line[i][1] - ny)])
  }
  return L.concat(R)
}

function genDistrict(id: string, cx: number, cy: number, cols: number, rows: number, sx: number, sy: number, deg: number, seed: number, tall: number, style: number, polys: CityPolygon[], roads: CityRoad[]) {
  const rd = rng(seed), rad = deg * 0.0174533, cs = Math.cos(rad), sn = Math.sin(rad)
  const wld = (lx: number, ly: number): LngLat => [r5(cx + lx * cs - ly * sn), r5(cy + lx * sn + ly * cs)]
  const hw = ((cols - 1) * sx) / 2, hh = ((rows - 1) * sy) / 2
  for (let r = 0; r < rows; r++) roads.push({ id: `${id}h${r}`, tier: r % 2 ? 'alley' : 'street', lod: r % 2 ? 2 : 1, points: [wld(-hw - sx * .35, -hh + r * sy), wld(hw + sx * .35, -hh + r * sy)] })
  for (let c = 0; c < cols; c++) roads.push({ id: `${id}v${c}`, tier: c % 2 ? 'alley' : 'street', lod: c % 2 ? 2 : 1, points: [wld(-hw + c * sx, -hh - sy * .35), wld(-hw + c * sx, hh + sy * .35)] })
  const skip = style === 3 ? .34 : style === 1 ? .14 : .08
  const quad: [number, number][] = [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]]
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    if (rd() < skip) continue
    const lx = -hw + (c + .5) * sx, ly = -hh + (r + .5) * sy
    if (style === 0 && rd() < .055) { polys.push({ id: `${id}p${r}_${c}`, kind: 'park', lod: 1, points: rectPts(...wld(lx, ly), sx * .72, sy * .72, deg) }); continue }
    const roll = rd(), isTall = rd() < tall
    if (style === 2) {
      if (roll < .52) polys.push({ id: `${id}w${r}_${c}`, kind: isTall ? 'block-tall' : 'block', lod: 1, points: rectPts(...wld(lx, ly), sx * .78, sy * .64, deg) })
      else for (let k = -1; k <= 1; k++) polys.push({ id: `${id}c${r}_${c}_${k}`, kind: 'block', lod: k ? 2 : 1, points: rectPts(...wld(lx, ly + k * sy * .25), sx * .74, sy * .16, deg) })
    } else if (style === 1 || style === 3) {
      quad.forEach(([ox, oy], i) => { if (rd() >= .22) polys.push({ id: `${id}s${r}_${c}_${i}`, kind: 'block', lod: i < 2 ? 1 : 2, points: rectPts(...wld(lx + ox * sx, ly + oy * sy), sx * (.26 + rd() * .1), sy * (.24 + rd() * .1), deg + (rd() - .5) * 6) }) })
    } else if (roll < .42) {
      quad.forEach(([ox, oy], i) => { if (rd() >= .12) { const st = isTall && !i; polys.push({ id: `${id}q${r}_${c}_${i}`, kind: st ? 'block-tall' : 'block', lod: st ? 0 : i < 2 ? 1 : 2, points: rectPts(...wld(lx + ox * sx, ly + oy * sy), sx * (.31 + rd() * .08), sy * (.3 + rd() * .08), deg) }) } })
    } else if (roll < .72) {
      polys.push(
        { id: `${id}a${r}_${c}`, kind: isTall ? 'block-tall' : 'block', lod: isTall ? 0 : 1, points: rectPts(...wld(lx - sx * .21, ly), sx * .34, sy * .68, deg) },
        { id: `${id}b${r}_${c}`, kind: rd() < tall * .7 ? 'block-tall' : 'block', lod: 1, points: rectPts(...wld(lx + sx * .21, ly), sx * .32, sy * .62, deg) }
      )
    } else polys.push({ id: `${id}l${r}_${c}`, kind: isTall ? 'block-tall' : 'block', lod: isTall ? 0 : 1, points: lPts(...wld(lx, ly), sx * .72, sy * .68, deg, rd() < .5) })
  }
}

// The fictional coast is painted once in local map units. Geographic waypoints and
// labels still share the same projection as the other offline maps.
let cachedLS: CityVectorMap | null = null
function buildLosSantos(): CityVectorMap {
  if (cachedLS) return cachedLS
  const ex = (x: number, y: number): LngLat => [-118.275 + x * .0008 / .83, 34.038 - y * .0008]
  const [minLng, minLat] = ex(-900,600), [maxLng,maxLat] = ex(900,-900)
  const bounds = {minLng, maxLng, minLat, maxLat, centerLng:-118.275, centerLat:34.038}
  const LK: CityLabel['kind'][] = ['district', 'road', 'water', 'park', 'poi']
  const labels: CityLabel[] = '-121,38,大洋高速,1,1|-41,4,德尔佩罗高速,1,1|27,-19,奥林匹克高速,1,1|33,34,洛圣都高速,1,1|-33,-46,拉普埃尔塔高速,1,1|101,16,帕洛米诺高速,1,1|27,-62,伊利西安高速,1,1|-19,47,好麦坞大道,1,1|-43,57,日蚀大道,1,1|-53,28,罗克福德大道,1,1|-27,-12,维斯普奇大道,1,1|9,22,阿尔塔街,1,1|-29,70,伽利略盘山道,1,1|-27,128,68 号荒漠公路,1,1|41,144,约书亚路,1,1|61,184,海景公路,1,1|42,-36,洛圣都河,2,1|-67,146,桑库多河,2,1|-47,174,卡西迪溪,2,1|-67,-24,维斯普奇运河,2,1|-33,4,小首尔,0,1|5,-6,药盒山,0,1|25,-2,任务排,0,1|27,14,纺织城,0,1|-19,28,伯顿区,0,1|7,32,霍伊克,0,1|-77,38,里奇曼豪宅区,0,1|-73,18,晨木区,0,1|-107,28,太平洋崖,0,1|-3,-26,草莓区,0,1|33,-42,兰乔区,0,1|57,-50,赛普拉斯工业区,0,1|101,-42,埃尔布罗高地,0,1|45,-82,伊利西安岛,0,1|1,128,和谐镇,0,1|-93,104,通瓦山谷,0,1|83,114,博林布鲁克监狱,4,1|143,148,人道研究实验室,4,1|-51,-40,威斯普奇游艇码头,2,1|-139,196,佩立托森林,3,1|-130,140,桑库多沼泽,3,1|2,10,花园银行大厦,4,2|12,7,FIB 联邦大楼,4,2|-1,4,联合储蓄银行,4,2|5,3,军团广场,3,2|13,88,VINEWOOD 好麦坞标志,4,2|-23,86,伽利略天文台,4,2|23,74,好麦坞露天剧场,3,2|41,80,好麦坞水库,2,2|103,60,兰德阿克特大坝,2,2|-63,28,洛圣都高尔夫俱乐部,3,2|-107,44,科茨艺术中心,4,2|-119,-4,德尔佩罗游乐码头,4,2|-85,-20,肌肉海滩健身场,4,2|17,-47,格罗夫街环岛,4,2|-7,-60,花园银行体育场,4,2|67,46,钻石赌场与度假村,4,2|81,46,好麦坞赛马场,4,2|-13,24,洛圣都改车王,4,2|53,-10,莱斯特服装厂,4,2|7,-18,西米恩豪华车行,4,2|-41,16,威索新闻大厦,4,2|-61,14,理查兹电影制片厂,4,2|-3,46,太平洋标准银行,4,2|25,-4,洛圣都警察总局,4,2|23,-16,中央医疗中心,4,2|-57,-74,LSIA 主航站楼,4,2|-121,158,桑库多控制塔,4,2|-40,201,奇力耶德缆车站,4,2|63,132,沙滩海岸机场,4,2|99,174,麦肯齐野战机场,4,2|81,140,崔佛拖车基地,4,2|-77,94,马洛葡萄园,3,2|-167,180,声纳收集码头,4,2|143,204,戈多山灯塔,4,2|111,90,罗恩风力发电场,4,2|89,-20,默里埃塔油田,4,2|7,-13,市中心立交枢纽,4,2|67,20,镜公园湖心亭,3,2|-171,210,佩立托湾码头,4,2|-47,167,拉顿峡谷,3,2'.split('|').map((s, i) => {
    const [x, y, text, k, lod] = s.split(','), [lng, lat] = ex(+x * 3.32, -y * 4)
    return { id: `l${i}`, lng, lat, text, kind: LK[+k], lod: +lod as 0 | 1 | 2 }
  })

  const districts: [string,number,number][] = [
    ['PACIFIC OCEAN',-489,226],['DEL PERRO',-375,-97],['ROCKFORD HILLS',-271,-215],
    ['VINEWOOD',24,-258],['DOWNTOWN',-72,-27],['VESPUCCI',-271,134],
    ['DAVIS',-22,221],['LA MESA',300,118],['MIRROR PARK',334,-111],
    ['PORT OF LS',156,346],['TONGVA HILLS',-468,-350],['SANDY SHORES',50,-535]
  ]
  for (const [text,x,y] of districts) {
    const [lng,lat] = ex(x,y)
    labels.push({ id:text, text, lng, lat, lod:0, kind:x === -489 ? 'water' : 'district' })
  }
  return cachedLS = markRaw({ cityName:'洛圣都', isCoastal:true, bounds, labels, polygons:[], roads:[], paint:paintCoast })
}

const COASTAL_RE = /厦门|青岛|大连|三亚|海口|珠海|深圳|香港|澳门|舟山|威海|烟台|宁波|上海|天津|福州|温州|汕头|北海|湛江|台北|高雄|冲绳|东京|横滨|大阪|神户|悉尼|旧金山|迈阿密|新加坡|济州|釜山|海|岛|湾|港/

function buildProcedural(cityName: string, wps: Waypoint[], center?: { lng: number; lat: number }): CityVectorMap {
  const seed = hashStr(cityName || 'tactical-city'), rd = rng(seed), fb = center || resolveCityCenter(cityName)
  const xs = wps.length ? wps.map(w => w.lng) : [fb.lng], ys = wps.length ? wps.map(w => w.lat) : [fb.lat]
  const minW = Math.min(...xs), maxW = Math.max(...xs), minH = Math.min(...ys), maxH = Math.max(...ys)
  const cx = (minW + maxW) / 2, cy = (minH + maxH) / 2, cosLat = Math.max(.35, Math.cos(cy * 0.0174533))
  const routeX = Math.max(maxW - minW, .028), routeY = Math.max(maxH - minH, .024)
  const sy = Math.min(.0085, Math.max(.0022, Math.max(routeX * cosLat, routeY) * .048)), sx = sy / cosLat
  const padX = Math.max(routeX * .72, sx * 12), padY = Math.max(routeY * .72, sy * 12)
  const bounds: CityBounds = { minLng: r5(minW - padX), maxLng: r5(maxW + padX), minLat: r5(minH - padY), maxLat: r5(maxH + padY), centerLng: r5(cx), centerLat: r5(cy) }
  const rx = (bounds.maxLng - bounds.minLng) * .42, ry = (bounds.maxLat - bounds.minLat) * .42, isCoastal = COASTAL_RE.test(cityName || '')
  const polygons: CityPolygon[] = [], roads: CityRoad[] = [], labels: CityLabel[] = []

  if (isCoastal) {
    polygons.push(
      { id: 'pl0', kind: 'land', lod: 0, points: loopPts(cx + rx * .14, cy + ry * .12, rx * 1.18, ry * 1.12, seed + 3, 28, .12) },
      { id: 'pb0', kind: 'beach', lod: 0, points: ribbonPts([[r5(cx - rx * .78), r5(cy - ry * .42)], [r5(cx - rx * .25), r5(cy - ry * .68)], [r5(cx + rx * .42), r5(cy - ry * .72)], [r5(cx + rx * .88), r5(cy - ry * .46)]], sy * .9) }
    )
    labels.push({ id: 'lw', lng: r5(cx - rx * .72), lat: r5(cy - ry * .78), text: `${cityName || '海湾'}海域`, kind: 'water', lod: 0 })
  } else {
    const riverY = cy + (rd() > .5 ? 1 : -1) * Math.max(routeY * .56, sy * 6.5)
    const river: LngLat[] = Array.from({ length: 9 }, (_, i) => [r5(bounds.minLng + (bounds.maxLng - bounds.minLng) * (i / 8)), r5(riverY + Math.sin((i / 8) * Math.PI * 1.6 + rd() * .5) * ry * .18)])
    polygons.push({ id: 'pr', kind: 'water', lod: 0, points: ribbonPts(river, sy * 1.15) })
    labels.push({ id: 'lw', lng: r5(cx + rx * .36), lat: r5(riverY), text: `${cityName || '城市'}河道`, kind: 'water', lod: 1 })
  }

  const hillX = cx + rx * .68, hillY = cy + ry * .56
  polygons.push(
    { id: 'pt1', kind: 'terrain-low', lod: 0, points: loopPts(hillX, hillY, rx * .44, ry * .42, seed + 1, 22, .15) },
    { id: 'pt2', kind: 'terrain-mid', lod: 0, points: loopPts(hillX + rx * .04, hillY + ry * .03, rx * .27, ry * .26, seed + 2, 18, .14) },
    { id: 'pt3', kind: 'terrain-high', lod: 0, points: loopPts(hillX + rx * .06, hillY + ry * .05, rx * .14, ry * .13, seed + 4, 16, .12) },
    { id: 'pp1', kind: 'park', lod: 0, points: loopPts(cx - rx * .52, cy + ry * .44, rx * .16, ry * .13, seed + 11, 16, .14) },
    { id: 'pp2', kind: 'park', lod: 0, points: loopPts(cx + rx * .48, cy - ry * .46, rx * .15, ry * .12, seed + 12, 16, .14) }
  )

  const ringRx = Math.max(routeX * .74, sx * 10), ringRy = Math.max(routeY * .74, sy * 10)
  roads.push(
    { id: 'ro', tier: 'ring', closed: true, lod: 0, points: loopPts(cx, cy, ringRx, ringRy, seed + 22, 18, .05) },
    { id: 'ae', tier: 'arterial', lod: 0, points: [[bounds.minLng, r5(cy)], [r5(cx), r5(cy)], [bounds.maxLng, r5(cy)]] },
    { id: 'an', tier: 'arterial', lod: 0, points: [[r5(cx), bounds.minLat], [r5(cx), r5(cy)], [r5(cx), bounds.maxLat]] }
  )
  if (wps.length >= 2) roads.push({ id: 'ar', tier: 'arterial', lod: 0, points: wps.map(w => [r5(w.lng), r5(w.lat)] as LngLat) })

  const cols = 6, rows = 5, dw = 5 * sx, dh = 4 * sy, stepX = dw + sx * 1.25, stepY = dh + sy * 1.25
  const placed: [number, number][] = []
  const tryPlace = (x: number, y: number, style: number, tall: number) => {
    if (placed.length >= 14) return
    const gx = r5(cx + Math.round((x - cx) / stepX) * stepX), gy = r5(cy + Math.round((y - cy) / stepY) * stepY)
    if (placed.some(([px, py]) => Math.abs(gx - px) < dw * 1.06 && Math.abs(gy - py) < dh * 1.06)) return
    const i = placed.push([gx, gy]) - 1
    genDistrict(`pr${i}`, gx, gy, cols, rows, sx, sy, 0, seed + 100 + i * 17, tall, style, polygons, roads)
  }
  wps.forEach(w => tryPlace(w.lng, w.lat, 0, .28))
  ;[[0,0,0],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[1,1,1],[-1,1,1],[1,-1,1],[-1,-1,1]].forEach(([ox, oy, st]) => tryPlace(cx + ox * stepX, cy + oy * stepY, st, st ? .08 : .22))

  labels.push(
    { id: 'lc', lng: r5(cx), lat: r5(cy + sy * 1.6), text: `${cityName || '模拟城'}核心区`, kind: 'district', lod: 0 },
    { id: 'lr', lng: r5(cx), lat: r5(cy + ringRy), text: '城市环线快速路', kind: 'road', lod: 1 },
    { id: 'lp', lng: r5(cx - rx * .52), lat: r5(cy + ry * .44), text: '生态绿地公园', kind: 'park', lod: 1 },
    { id: 'lh', lng: r5(hillX), lat: r5(hillY), text: '山地风景区', kind: 'district', lod: 1 }
  )
  return markRaw({ cityName: cityName || '洛圣都', isCoastal, bounds, polygons, roads, labels })
}

function buildProvincial(regionName: string, wps: Waypoint[], center?: { lng: number; lat: number }): CityVectorMap {
  const fb = center || resolveCityCenter(regionName)
  const xs = wps.length ? wps.map(w => w.lng) : [fb.lng], ys = wps.length ? wps.map(w => w.lat) : [fb.lat]
  const minW = Math.min(...xs), maxW = Math.max(...xs), minH = Math.min(...ys), maxH = Math.max(...ys)
  const cx = (minW + maxW) / 2, cy = (minH + maxH) / 2
  const spanX = Math.max(maxW - minW, 1.6), spanY = Math.max(maxH - minH, 1.2)
  const padX = Math.max(spanX * .45, .8), padY = Math.max(spanY * .45, .6)
  const bounds: CityBounds = { minLng: r5(minW - padX), maxLng: r5(maxW + padX), minLat: r5(minH - padY), maxLat: r5(maxH + padY), centerLng: r5(cx), centerLat: r5(cy) }
  const labels: CityLabel[] = [
    { id: 'pl_region', lng: r5(cx), lat: r5(cy), text: `${regionName || '省级'} · 自驾视图`, kind: 'district', lod: 0 }
  ]
  return markRaw({ cityName: regionName || '省级区域', isCoastal: false, bounds, polygons: [], roads: [], labels })
}

const mapCache = new Map<string, CityVectorMap>()

export const buildCityVectorMap = (
  cityName: string,
  waypoints: Waypoint[],
  center?: { lng: number; lat: number },
  scope: 'city' | 'province' = 'city'
): CityVectorMap => {
  if (scope !== 'province' && isLosSantosCity(cityName, waypoints)) return buildLosSantos()
  let key = `${scope}|${cityName}|${center ? `${r5(center.lng)},${r5(center.lat)}` : ''}`
  for (let i = 0; i < waypoints.length; i++) key += `|${r5(waypoints[i].lng)},${r5(waypoints[i].lat)}`
  const hit = mapCache.get(key)
  if (hit) { mapCache.delete(key); mapCache.set(key, hit); return hit }
  const res = scope === 'province' ? buildProvincial(cityName, waypoints, center) : buildProcedural(cityName, waypoints, center)
  if (mapCache.size >= 12) mapCache.delete(mapCache.keys().next().value!)
  mapCache.set(key, res)
  return res
}
function paintCoast(c: CanvasRenderingContext2D, dark: boolean) {
  const rd = rng(797)
  const water = dark ? '#101f29' : '#adcede', land = dark ? '#262930' : '#eeedf0'
  const minor = dark ? '#454852' : '#fff', major = dark ? '#676a75' : '#c3c5cc'
  const park = dark ? '#263b38' : '#c1dfc9'
  const path = (d: string, color: string, width = 0) => {
    const p = new Path2D(d)
    if (width) { c.strokeStyle = color; c.lineWidth = width; c.stroke(p) }
    else { c.fillStyle = color; c.fill(p) }
    return p
  }
  c.translate(900,900)
  c.lineCap = c.lineJoin = 'round'
  const shore = 'M-820 -900L-672 -661Q-650 -625 -606 -613L-568 -555L-544 -436Q-508 -392 -521 -350T-489 -243L-438 -160L-419 -102Q-391 -53 -367 6L-265 154L-218 216L-304 253L-329 310L-315 370L-139 412L-115 375L-105 310L-53 307L-55 373L-23 372L-18 313L20 314V405H43V345H64V422H98V310H123L128 369H167L163 296L210 285L217 334L264 331L262 287L306 284L359 353L419 371Q495 388 585 486L900 656V-900Z'
  path(shore, dark ? '#162e39' : '#a5cce6', 32)
  path(shore, dark ? '#25404b' : '#cae4f7', 14)
  path(shore, dark ? '#706655' : '#ffe6be', 6)
  c.save()
  c.clip(path(shore,land))
  // Elevation lines above the basin.
  for (let y=-875;y<470;y+=7) {
    c.beginPath()
    for (let x=-840;x<=910;x+=5) {
      const a = x + 16*Math.sin(y/35), b = y + 20*Math.cos(x/67)
      c.lineTo(x,y + 17*Math.sin(a/27) + 11*Math.sin(a/15 + b/40) + 4*Math.cos((a+b)/7))
    }
    c.strokeStyle = dark ? '#363841' : '#dedee4'; c.lineWidth=.85; c.stroke()
  }
  // Adjoining neighbourhoods with individually oriented streets and lots.
  function grid(outline:string, x:number, y:number, radius:number, angle:number, step:number) {
    c.save()
    c.clip(path(outline,land))
    c.translate(x,y); c.rotate(angle)
    const w = step*1.65
    for (let j=-radius;j<radius;j+=step) {
      for(let i=-radius;i<radius;i+=w) {
        c.fillStyle = rd() < .038 ? park : dark ? (rd()<.45?'#30323a':'#292c34') : '#e3e4e7'
        c.fillRect(i+2,j+2,w-4,step-4)
        c.fillStyle=minor
        if (rd()<.64) c.fillRect(i+w*.54,j,.85,step)
        if (rd()<.32) c.fillRect(i,j+step*.4,w,.7)
      }
    }
    for (const vertical of [true,false]) {
      let n = 0
      for (let k=-radius;k<radius;k+=vertical ? w : step) {
        c.fillStyle = ++n%5 ? minor : major
        const size = n%5 ? 1.55 : 2.4
        if (vertical) c.fillRect(k,-radius,size,2*radius)
        else c.fillRect(-radius,k,2*radius,size)
      }
    }
    c.restore()
    path(outline,major,2)
  }
  grid('M-502 -241L-306 -167L-192 90L-307 216L-430 31Z',-341,-32,300,-.52,14)
  grid('M-306 -167L-254 -232L-164 -256L-123 -232L110 -229L190 -172L169 -66L-224 13Z',-62,-95,315,-.13,16)
  grid('M-224 13L-97 -13L16 146L-135 276L-221 239L-294 208L-192 90Z',-139,123,206,.22,14)
  grid('M-97 -13L169 -66L178 83L16 146Z',33,45,179,-.55,17)
  grid('M16 146L178 83L197 277L144 310L-126 309L-135 276Z',27,195,200,-.04,15)
  grid('M190 -172L270 -210L378 -167L454 75L371 254L197 277L178 83L169 -66Z',315,51,300,-.23,19)
  grid('M-220 -591L101 -581L92 -475L-196 -467Z',-60,-532,181,.1,22)
  path('M-401 -200L-346 -165L-297 -89L-335 -76Z M-248 -99Q-203 -158 -154 -129T-125 -69L-215 -54Z M257 -118L324 -138L342 -65L265 -49Z M-25 203h49v34h-49Z',park)
  path('M293 -120Q326 -137 307 -95T284 -93Z M35 -366Q80 -397 57 -352T-16 -321Z M-254 121l60 89-29 15-55-82Z',water)
  const river = 'M324 -423Q234 -383 220 -245T185 -63Q157 -37 193 46T225 159L205 288'
  path(river,major,17); path(river,water,13)
  c.restore()
  path('M-365 7l-44 26m7-12 9 14 M-331 52l-24 16 M-319 69l-18 12',major,4)
  c.save()
  c.translate(-222,334); c.rotate(.23)
  for (const y of [-22,18]) {
    c.fillStyle = minor; c.fillRect(-81,y,166,11)
    c.setLineDash([5,3]); path('M-80 '+(y+5)+'h163',major,1.3); c.setLineDash([])
  }
  c.restore()
  // Ridge roads and stacked expressway interchanges.
  const hills = 'M-520 -374Q-416 -394 -442 -335T-362 -302T-251 -364T-191 -307Q-166 -273 -143 -301T-35 -277Q-11 -272 -22 -248L-65 -187 M193 -176C217 -232 128 -273 207 -285S226 -355 288 -367S272 -282 354 -255S403 -228 428 -155S474 -151 505 -110 M-124 -232Q-146 -264 -88 -277T-113 -336T-61 -412 M-364 -237Q-441 -314 -372 -347T-431 -399T-306 -493 M-431 -280Q-374 -221 -347 -263T-232 -282L-198 -217 M-11 -231C47 -305 100 -229 152 -300S67 -349 109 -391S28 -430 -25 -419 M358 -229C400 -336 470 -298 452 -390S560 -391 645 -480 M443 19C501 27 422 96 490 133S498 243 574 289'
  path(hills,major,2.4)
  const highway = 'M-582 -670C-558 -435 -430 -399 -438 -251S-368 -134 -330 -15Q-321 23 -284 47L-173 112C-95 165 -227 213 -180 306 M-390 -117Q-327 -93 -287 -52C-233 4 -203 6 -139 -2L106 -45Q138 -52 157 -78L243 -194Q266 -223 248 -276C204 -417 309 -388 324 -505L355 -901 M-295 57Q-228 112 -154 100L97 68Q132 65 153 28L199 -62Q211 -87 207 -149L196 -209 M-181 295L15 110C36 86 14 60 52 46L117 19C176 -8 91 -72 117 -109L152 -161Q169 -184 167 -221C160 -312 93 -340 114 -419S-19 -505 -109 -472L-507 -386 M102 -45Q147 -53 181 -35Q219 -12 244 15C311 94 351 -5 402 69T591 366 M24 91Q54 57 105 104L161 167Q184 193 274 191Q354 192 386 134L420 65Q436 35 413 -41L337 -250Q300 -331 379 -431L527 -684 M-128 248L104 243Q168 243 165 189L146 92Q139 48 172 44L273 40 M-179 299Q-138 251 -79 290Q-39 320 -8 273L13 226Q31 185 71 183L204 179'
  path(highway,land,12); path(highway,major,7); path(highway,land,1.7)
  for (const [x,y] of [[142,44],[-156,101],[113,-46],[20,82],[171,183],[-126,250]]) {
    c.save(); c.translate(x,y); c.rotate(rd()*3)
    path('M-36 2Q-10 3 -11 -11C-15 -37 36 -22 13 -5Q-12 7 -17 17C-26 34 14 36 9 14Q3 -8 33 -12',major,2.8)
    c.restore()
  }
}
