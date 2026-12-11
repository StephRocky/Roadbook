import { markRaw } from 'vue'
import { resolveCityCenter } from './cityPresets'
import type { Waypoint } from './types'

export type LngLat = [number, number]
export type PolyKind =
  | 'land' | 'beach' | 'desert' | 'farm'
  | 'terrain-low' | 'terrain-mid' | 'terrain-high' | 'terrain-peak'
  | 'water' | 'park' | 'block' | 'block-tall' | 'airport' | 'pier' | 'helipad'
export type RoadTier = 'ring' | 'arterial' | 'street' | 'alley' | 'trail' | 'rail' | 'runway'

export interface CityPolygon {
  id: string
  points: LngLat[]
  kind: PolyKind
  lod?: 0 | 1 | 2
}
export interface CityRoad {
  id: string
  points: LngLat[]
  tier: RoadTier
  closed?: boolean
  name?: string
  lod?: 0 | 1 | 2
}
export interface CityLabel {
  id: string
  lng: number
  lat: number
  text: string
  kind: 'district' | 'road' | 'water' | 'park' | 'poi'
  lod: 0 | 1 | 2
}
export interface CityBounds {
  minLng: number; maxLng: number; minLat: number; maxLat: number
  centerLng: number; centerLat: number
}
export interface CityVectorMap {
  cityName: string
  isCoastal: boolean
  bounds: CityBounds
  polygons: CityPolygon[]
  roads: CityRoad[]
  labels: CityLabel[]
}

const r5 = (n: number) => Math.round(n * 1e5) / 1e5

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashStr(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function rectPts(x: number, y: number, w: number, h: number, deg = 0): LngLat[] {
  const rad = (deg * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad), hw = w / 2, hh = h / 2
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([dx, dy]) => [
    r5(x + dx * c - dy * s), r5(y + dx * s + dy * c)
  ])
}

function lPts(x: number, y: number, w: number, h: number, deg = 0, flip = false): LngLat[] {
  const rad = (deg * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad), hw = w / 2, hh = h / 2, sx = flip ? -1 : 1
  return [[-hw * sx, -hh], [hw * sx, -hh], [hw * sx, -hh * 0.1], [0, -hh * 0.1], [0, hh], [-hw * sx, hh]].map(
    ([dx, dy]) => [r5(x + dx * c - dy * s), r5(y + dx * s + dy * c)]
  )
}

function loopPts(cx: number, cy: number, rx: number, ry: number, seed: number, seg = 24, wob = 0.14): LngLat[] {
  const rd = rng(seed), p1 = rd() * 6.283, p2 = rd() * 6.283, out: LngLat[] = []
  for (let i = 0; i < seg; i++) {
    const t = (i / seg) * 6.283185
    const m = 1 + wob * Math.sin(t * 2 + p1) + wob * 0.55 * Math.cos(t * 3 + p2)
    out.push([r5(cx + Math.cos(t) * rx * m), r5(cy + Math.sin(t) * ry * m)])
  }
  return out
}

function ribbonPts(line: LngLat[], hw: number): LngLat[] {
  const L: LngLat[] = [], R: LngLat[] = []
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
    const nx = -dy / len * hw, ny = dx / len * hw
    L.push([r5(line[i][0] + nx), r5(line[i][1] + ny)])
    R.unshift([r5(line[i][0] - nx), r5(line[i][1] - ny)])
  }
  return L.concat(R)
}

function genDistrict(
  id: string, cx: number, cy: number, cols: number, rows: number,
  sx: number, sy: number, deg: number, seed: number, tall: number,
  style: 0 | 1 | 2 | 3, // 0:urban 1:suburb 2:industrial 3:desert
  polys: CityPolygon[], roads: CityRoad[]
) {
  const rd = rng(seed), rad = (deg * Math.PI) / 180, cs = Math.cos(rad), sn = Math.sin(rad)
  const wld = (lx: number, ly: number): LngLat => [r5(cx + lx * cs - ly * sn), r5(cy + lx * sn + ly * cs)]
  const hw = ((cols - 1) * sx) / 2, hh = ((rows - 1) * sy) / 2

  for (let r = 0; r < rows; r++) {
    const ly = -hh + r * sy, maj = r % 2 === 0
    roads.push({ id: `${id}h${r}`, tier: maj ? 'street' : 'alley', lod: maj ? 1 : 2, points: [wld(-hw - sx * 0.35, ly), wld(hw + sx * 0.35, ly)] })
  }
  for (let c = 0; c < cols; c++) {
    const lx = -hw + c * sx, maj = c % 2 === 0
    roads.push({ id: `${id}v${c}`, tier: maj ? 'street' : 'alley', lod: maj ? 1 : 2, points: [wld(lx, -hh - sy * 0.35), wld(lx, hh + sy * 0.35)] })
  }

  const skip = style === 3 ? 0.34 : style === 1 ? 0.14 : 0.08
  const quad: [number, number][] = [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (rd() < skip) continue
      const lx = -hw + (c + 0.5) * sx, ly = -hh + (r + 0.5) * sy
      if (style === 0 && rd() < 0.055) {
        const [px, py] = wld(lx, ly)
        polys.push({ id: `${id}p${r}_${c}`, kind: 'park', lod: 1, points: rectPts(px, py, sx * 0.72, sy * 0.72, deg) })
        continue
      }
      const roll = rd(), isTall = rd() < tall
      if (style === 2) {
        if (roll < 0.52) {
          const [wx, wy] = wld(lx, ly)
          polys.push({ id: `${id}w${r}_${c}`, kind: isTall ? 'block-tall' : 'block', lod: 1, points: rectPts(wx, wy, sx * 0.78, sy * 0.64, deg) })
        } else {
          for (let k = -1; k <= 1; k++) {
            const [wx, wy] = wld(lx, ly + k * sy * 0.25)
            polys.push({ id: `${id}c${r}_${c}_${k}`, kind: 'block', lod: k === 0 ? 1 : 2, points: rectPts(wx, wy, sx * 0.74, sy * 0.16, deg) })
          }
        }
      } else if (style === 1 || style === 3) {
        quad.forEach(([ox, oy], i) => {
          if (rd() < 0.22) return
          const [wx, wy] = wld(lx + ox * sx, ly + oy * sy)
          polys.push({ id: `${id}s${r}_${c}_${i}`, kind: 'block', lod: i < 2 ? 1 : 2, points: rectPts(wx, wy, sx * (0.26 + rd() * 0.1), sy * (0.24 + rd() * 0.1), deg + (rd() - 0.5) * 6) })
        })
      } else if (roll < 0.42) {
        quad.forEach(([ox, oy], i) => {
          if (rd() < 0.12) return
          const [wx, wy] = wld(lx + ox * sx, ly + oy * sy), st = isTall && i === 0
          polys.push({ id: `${id}q${r}_${c}_${i}`, kind: st ? 'block-tall' : 'block', lod: st ? 0 : i < 2 ? 1 : 2, points: rectPts(wx, wy, sx * (0.31 + rd() * 0.08), sy * (0.3 + rd() * 0.08), deg) })
        })
      } else if (roll < 0.72) {
        const [x1, y1] = wld(lx - sx * 0.21, ly), [x2, y2] = wld(lx + sx * 0.21, ly)
        polys.push(
          { id: `${id}a${r}_${c}`, kind: isTall ? 'block-tall' : 'block', lod: isTall ? 0 : 1, points: rectPts(x1, y1, sx * 0.34, sy * 0.68, deg) },
          { id: `${id}b${r}_${c}`, kind: rd() < tall * 0.7 ? 'block-tall' : 'block', lod: 1, points: rectPts(x2, y2, sx * 0.32, sy * 0.62, deg) }
        )
      } else {
        const [wx, wy] = wld(lx, ly)
        polys.push({ id: `${id}l${r}_${c}`, kind: isTall ? 'block-tall' : 'block', lod: isTall ? 0 : 1, points: lPts(wx, wy, sx * 0.72, sy * 0.68, deg, rd() < 0.5) })
      }
    }
  }
}

function genFarm(id: string, cx: number, cy: number, cols: number, rows: number, sx: number, sy: number, deg: number, seed: number, polys: CityPolygon[], roads: CityRoad[]) {
  const rd = rng(seed), rad = (deg * Math.PI) / 180, cs = Math.cos(rad), sn = Math.sin(rad)
  const wld = (lx: number, ly: number): LngLat => [r5(cx + lx * cs - ly * sn), r5(cy + lx * sn + ly * cs)]
  const hw = ((cols - 1) * sx) / 2, hh = ((rows - 1) * sy) / 2
  for (let r = 0; r < rows; r++) roads.push({ id: `${id}fh${r}`, tier: 'trail', lod: 1, points: [wld(-hw, -hh + r * sy), wld(hw, -hh + r * sy)] })
  for (let c = 0; c < cols; c++) roads.push({ id: `${id}fv${c}`, tier: 'trail', lod: 1, points: [wld(-hw + c * sx, -hh), wld(-hw + c * sx, hh)] })
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      if (rd() < 0.14) continue
      const [wx, wy] = wld(-hw + (c + 0.5) * sx, -hh + (r + 0.5) * sy)
      polys.push({ id: `${id}f${r}_${c}`, kind: 'farm', lod: 0, points: rectPts(wx, wy, sx * 0.84, sy * 0.82, deg) })
    }
  }
}

export const isLosSantosCity = (city: string, wps: Waypoint[]) => {
  const c = (city || '').trim()
  const isLsName = c.includes('洛圣都') || c.toLowerCase().includes('los santos')
  if (!wps.length) return isLsName || !c
  const ax = wps.reduce((s, w) => s + w.lng, 0) / wps.length
  const ay = wps.reduce((s, w) => s + w.lat, 0) / wps.length
  return ax > -119.5 && ax < -117.0 && ay > 33.2 && ay < 35.0
}

let cachedLS: CityVectorMap | null = null

function buildLosSantos(): CityVectorMap {
  if (cachedLS) return cachedLS
  const cX = -118.275, cY = 34.038, K = 3.2
  const ex = (dx: number, dy: number): LngLat => [r5(cX + dx * 0.0032), r5(cY + dy * 0.0032)]
  const flatEx = (a: number[]): LngLat[] => {
    const out: LngLat[] = []
    for (let i = 0; i < a.length; i += 2) out.push(ex(a[i], a[i + 1]))
    return out
  }

  const bounds: CityBounds = {
    minLng: Number((cX - 0.148 * K).toFixed(4)), maxLng: Number((cX + 0.148 * K).toFixed(4)),
    minLat: Number((cY - 0.128 * K).toFixed(4)), maxLat: Number((cY + 0.148 * K).toFixed(4)),
    centerLng: cX, centerLat: cY
  }

  const polys: CityPolygon[] = []
  const roads: CityRoad[] = []
  let pid = 0
  const PK: PolyKind[] = 'land,beach,desert,farm,terrain-low,terrain-mid,terrain-high,terrain-peak,water,park,block,block-tall,airport,pier,helipad'.split(',') as PolyKind[]
  const RT: RoadTier[] = 'ring,arterial,street,alley,trail,rail,runway'.split(',') as RoadTier[]

  // 1. Raw polygons: [kind, lod, flatCoords]
  const rawPolys: [number, 0 | 1 | 2, number[]][] = [
    [0, 0, [-220,392,465,392,465,-248,127,-248,110,-92,77,-86,65,-108,37,-104,27,-72,-19,-76,-41,-108,-95,-102,-101,-66,-77,-46,-97,-16,-121,17,-143,60,-163,147,-187,247]],[1, 0, [-149,94,-121,17,-97,-16,-77,-46,-67,-40,-85,-12,-109,20,-136,92]],[1, 0, [-183,230,-163,164,-153,168,-172,230]]
  ]
  for (const [k, lod, pts] of rawPolys) polys.push({ id: `p${pid++}`, kind: PK[k], lod, points: flatEx(pts) })

  // 2. Contour loops: [kind, lod, lng, lat, rx, ry, seed, seg, wob]
  const loops: [number, 0 | 1 | 2, number, number, number, number, number, number, number][] = [
    [0,0,-177,190,.008,.005,401,14,.22],[0,0,-187,174,.005,.004,402,12,.25],[0,0,-151,56,.005,.003,403,12,.2],[2,0,20,134,.118,.036,420,28,.18],[2,0,100,142,.056,.024,421,22,.16],[1,0,63,142,.044,.008,430,20,.15],
    // Multi-range topographic elevation
    [4,0,-17,84,.108,.044,501,30,.16],[5,0,-20,90,.076,.031,502,26,.15],[6,0,-23,94,.046,.02,503,22,.14],[7,0,-25,96,.022,.011,504,18,.12],[6,0,27,88,.026,.014,520,20,.14],[4,0,127,34,.052,.074,505,26,.16],[5,0,135,37,.034,.052,506,22,.15],[6,0,141,40,.019,.032,507,18,.12],[7,0,145,46,.01,.016,521,16,.12],[4,0,123,-46,.036,.034,522,22,.15],[5,0,129,-44,.02,.02,523,18,.14],[4,0,-35,192,.118,.048,511,30,.16],[5,0,-37,196,.082,.034,512,24,.14],[6,0,-39,199,.052,.022,524,20,.14],[7,0,-40,201,.024,.011,513,18,.12],[4,0,-77,160,.036,.022,525,22,.15],[5,0,-77,162,.022,.014,526,18,.14],[7,0,-77,163,.011,.007,527,14,.12],[4,0,127,194,.042,.03,528,22,.16],[5,0,129,196,.026,.019,529,18,.14],[7,0,131,198,.012,.009,530,14,.12],[4,0,131,124,.034,.044,531,20,.15],[5,0,135,124,.019,.026,532,18,.14],[4,0,-120,67,.04,.038,508,22,.15],[5,0,-125,74,.024,.024,509,18,.14],[4,0,-93,104,.036,.024,533,20,.16],[5,0,-93,106,.02,.014,534,16,.14],
    // Parks, golf, forests & wetlands
    [9,0,-63,28,.016,.012,601,20,.14],[9,0,-23,84,.022,.014,602,20,.16],[9,0,67,20,.014,.011,603,18,.14],[9,0,23,74,.015,.011,604,16,.15],[9,1,-13,-42,.01,.007,605,14,.12],[9,0,73,46,.016,.01,606,16,.14],[9,0,-130,140,.026,.015,607,20,.18],[9,0,-107,44,.013,.009,608,16,.14],[9,0,-139,196,.026,.016,609,20,.18],[9,1,-99,26,.011,.008,610,14,.14],[9,1,15,36,.008,.005,611,12,.14],[9,1,67,-46,.009,.006,612,14,.12],[9,0,-47,167,.028,.012,613,18,.18],
    // Lakes & ponds
    [8,0,60,160,.054,.025,709,26,.2],[8,0,103,60,.012,.014,710,20,.2],[8,0,41,80,.012,.008,701,18,.22],[8,0,67,20,.0068,.0048,702,16,.18],[8,1,123,198,.005,.0035,711,14,.18],[8,1,-59,26,.0042,.0028,712,14,.16],
    // Prison, racetrack, arena, Maze Bank Tower
    [12,0,83,114,.012,.01,740,8,.02],[12,0,79,46,.014,.008,741,20,.03],[11,0,-7,-60,.0085,.0065,750,18,.04],[11,0,2,10,.0046,.0046,751,8,.02]
  ]
  for (const [k, lod, x, y, rx, ry, s, seg, w] of loops) {
    polys.push({ id: `p${pid++}`, kind: PK[k], lod, points: loopPts(...ex(x, y), rx * K, ry * K, s, seg, w) })
  }

  // 3. Rectangles: [kind, lod, lng, lat, w, h, deg]
  const rects: [number, 0 | 1 | 2, number, number, number, number, number][] = [
    [0,0,-107,-92,.004,.022,-8],[0,0,53,-118,.048,.0035,4],[9,0,5,3,.009,.006,0],[9,1,31,-42,.008,.005,-4],[9,1,-83,-20,.005,.016,26],[8,0,-51,-40,.016,.012,14],[8,0,61,-84,.007,.022,2],[8,0,91,-86,.007,.02,4],[12,0,-67,-84,.05,.028,-8],[10,1,-81,-75,.009,.006,-8],[10,1,-69,-97,.01,.005,-8],[12,0,-127,154,.038,.02,6],[11,0,-121,158,.006,.006,6],[12,0,63,132,.024,.01,4],[12,0,99,174,.018,.007,-12],[12,0,77,-80,.026,.018,4],[12,0,45,-82,.02,.018,2],[11,0,67,46,.009,.007,0],[12,0,143,148,.014,.01,-14],[11,0,12,7,.0055,.0055,0],[13,0,-117,-4,.026,.0048,34],[13,1,-125,-9,.01,.009,34],[13,0,-167,180,.012,.0028,22],[13,0,-171,210,.011,.0026,16],[13,1,73,146,.003,.009,-6]
  ]
  for (const [k, lod, x, y, w, h, d] of rects) polys.push({ id: `p${pid++}`, kind: PK[k], lod, points: rectPts(...ex(x, y), w * K, h * K, d) })
  polys.push({ id: `p${pid++}`, kind: 'block-tall', lod: 0, points: lPts(...ex(-57, -74), 0.016 * K, 0.009 * K, -8) })
  for (let i = 0; i < 6; i++) polys.push({ id: `p${pid++}`, kind: 'pier', lod: 1, points: rectPts(...ex(-57 + i * 2.4, -40), 0.001 * K, 0.0085 * K, 14) })

  // 4. Helipads
  const helipads = [2,10,12,7,-47,-42,-51,-78,67,46,23,-16,-121,153,71,132,25,-4,143,148]
  for (let i = 0; i < helipads.length; i += 2) {
    polys.push({ id: `p${pid++}`, kind: 'helipad', lod: 2, points: loopPts(...ex(helipads[i], helipads[i + 1]), 0.0022 * K, 0.0022 * K, 760 + i, 12, 0.01) })
  }

  // 5. Ribbon waterways: [lod, hw, flatCoords]
  const ribbons: [0 | 1, number, number[]][] = [
    [0,.0028,[41,74,47,40,43,7,41,-26,44,-60,49,-102]],[0,.0024,[13,158,-43,150,-97,140,-157,134]],[0,.0018,[17,167,-33,174,-87,170,-151,164]],[0,.0016,[-81,-26,-67,-15,-51,-24,-67,-35,-81,-26]],[1,.0013,[-75,-20,-59,-30]],[1,.0013,[-71,-32,-57,-19]]
  ]
  for (const [lod, hw, pts] of ribbons) polys.push({ id: `p${pid++}`, kind: 'water', lod, points: ribbonPts(flatEx(pts), hw * K) })

  // 6. Roads: [tier, lod, flatCoords]
  let rid = 0
  const rawRoads: [number, 0 | 1 | 2, number[]][] = [
    [6,0,[-88,-80,-46,-86]],[6,0,[-86,-89,-48,-94]],[6,0,[-77,-75,-57,-96]],[6,0,[-144,152,-110,156]],[6,0,[-140,146,-114,150]],[6,0,[52,131,74,133]],[6,0,[57,136,69,128]],[6,0,[91,176,107,172]],[0,0,[-67,-32,-85,-10,-107,16,-129,54,-143,134,-161,196,-117,224,-17,230,77,218,87,204]],[0,0,[-103,8,-63,6,-17,0,7,-6]],[0,0,[-67,-32,-27,-26,7,-20,45,-16,90,-10,127,4]],[0,0,[87,204,60,110,53,66,27,26,7,-6,7,-20,11,-56,27,-86]],[0,0,[7,-6,-19,-32,-41,-56,-61,-76]],[0,0,[87,204,123,138,90,70,103,26,99,-24,83,-76]],[0,0,[-41,-56,11,-56,49,-66,83,-76]],[1,0,[-139,124,-61,126,17,128,110,130]],[1,0,[17,128,27,146,70,140,113,148]],[1,0,[7,167,53,184,103,178,123,160]],[1,0,[-151,196,-107,208,-73,216]],[1,0,[-73,44,-37,46,1,48,41,46,77,44]],[1,0,[-87,54,-43,56,-3,58,33,54]],[1,0,[-87,24,-49,30,-21,26,7,16]],[1,0,[-93,-10,-47,-12,-3,-12,37,-6,79,-4]],[1,0,[9,66,9,28,9,-4,11,-42]],[1,0,[-3,48,-3,10,-1,-26,1,-60]],[1,0,[23,46,23,8,23,-28]],[1,0,[63,26,63,-10,65,-52]],[1,0,[-37,46,-33,64,-17,74,-23,88,-1,80,17,54]],[1,0,[-87,54,-89,84,-81,108,-61,126]],[1,0,[-21,-20,-3,-40,21,-50,53,-56]],[1,0,[-19,-32,7,-32,37,-34,67,-36]],[4,1,[-103,198,-73,196,-40,201,-3,194,43,184]],[4,1,[-40,201,-37,180,-10,170]],[4,1,[-23,88,-1,94,23,90,41,80]],[4,1,[103,60,127,50,141,34,129,4]],[4,1,[103,178,123,196,143,204]],[4,1,[-17,127,1,144,37,140,83,114]],[5,1,[-63,-80,-29,-50,1,-20,7,16,-21,26,-73,14]],[5,1,[77,-80,57,-24,60,26,83,80,107,130,110,174,53,214,-43,224,-137,206,-147,140,-121,66]]
  ]
  for (const [t, lod, pts] of rawRoads) roads.push({ id: `r${rid++}`, tier: RT[t], lod, points: flatEx(pts) })

  // Cloverleaf interchanges + Grove cul-de-sac
  const ringInterchanges: [number, 0 | 1, number, number, number, number, number][] = [
    [1,0,7,-13,.008,.007,801],[1,0,49,-16,.0065,.0055,802],[1,0,-27,-32,.006,.005,803],[1,0,67,128,.006,.005,804],[2,1,17,-47,.0042,.0036,809]
  ]
  for (const [t, lod, x, y, rx, ry, s] of ringInterchanges) {
    roads.push({ id: `r${rid++}`, tier: RT[t], closed: true, lod, points: loopPts(...ex(x, y), rx * K, ry * K, s, 14, 0.05) })
  }

  // 7. Farmlands & Vineyards
  const farms: [string, number, number, number, number, number, number, number, number][] = [
    ['ge',89,178,6,5,.0068,.0054,-8,1101],['gw',51,180,5,4,.0066,.0052,4,1102],['mv',-77,94,5,4,.0056,.0044,14,1103]
  ]
  for (const [id, x, y, c, r, sx, sy, a, s] of farms) genFarm(id, ...ex(x, y), c, r, sx * K, sy * K, a, s, polys, roads)

  // 8. 30 High-Density Urban Districts (~3,500+ building footprints)
  const dists: [string, number, number, number, number, number, number, number, number, number, 0 | 1 | 2 | 3][] = [
    ['dt',3,10,10,9,.0042,.0036,0,901,.56,0],['pb',5,-6,8,6,.004,.0035,0,902,.44,0],['mr',25,-2,8,7,.0042,.0036,0,903,.34,0],['tc',27,14,7,6,.004,.0035,2,904,.28,0],['ah',7,32,8,6,.0044,.0038,-2,905,.32,0],['bt',-19,28,8,6,.0044,.0038,-4,906,.28,0],['rh',-45,34,9,7,.0046,.004,-10,907,.24,0],['rm',-77,38,6,5,.0052,.0044,-14,908,.08,1],['vw',-21,48,8,6,.0044,.0038,2,909,.22,0],['vd',7,50,8,5,.0044,.0038,0,910,.26,0],['ve',37,44,7,5,.0046,.004,-4,911,.16,0],['ls',-33,4,9,7,.0042,.0036,0,912,.3,0],['mw',-73,18,7,5,.0044,.0038,12,913,.18,0],['dp',-91,8,8,6,.0042,.0036,18,914,.26,0],['pf',-107,28,6,5,.0048,.004,22,915,.14,1],['vb',-77,-16,7,6,.0042,.0036,22,916,.14,0],['vc',-57,-20,6,5,.0044,.0038,14,917,.1,1],['lp',-31,-42,7,5,.0048,.004,6,918,.12,2],['sb',-3,-26,8,6,.0044,.0038,0,919,.16,0],['dv',9,-46,8,7,.0046,.0038,-6,920,.08,1],['rc',33,-42,7,6,.0046,.004,-2,921,.1,1],['cf',57,-50,7,6,.005,.0042,2,922,.12,2],['lm',63,-10,8,7,.0048,.004,4,923,.16,2],['mh',87,-16,6,5,.005,.0042,6,924,.1,2],['mp',69,20,7,6,.0048,.004,-8,925,.08,1],['eb',101,-42,5,4,.0052,.0044,8,926,.06,2],['ch',-129,66,5,6,.0046,.0042,16,927,.06,1],['hm',1,128,6,4,.0054,.0044,0,928,.04,3],['ss',87,140,8,6,.005,.0042,0,929,.05,3],['pl',-103,198,8,6,.0048,.004,12,930,.08,1]
  ]
  for (const [id, x, y, c, r, sx, sy, a, s, t, st] of dists) genDistrict(id, ...ex(x, y), c, r, sx * K, sy * K, a, s, t, st, polys, roads)

  // 9. 105+ Stratified City Labels: [lng, lat, text, kindIdx(0:district,1:road,2:water,3:park,4:poi), lod]
  const LK: CityLabel['kind'][] = ['district', 'road', 'water', 'park', 'poi']
  const labels: CityLabel[] = '3,10,市中心 DOWNTOWN,0,0|-45,34,罗克福德山,0,0|1,54,好麦坞 VINEWOOD,0,0|-23,94,好麦坞山脊,0,0|-91,8,德尔佩罗,0,0|-73,-22,维斯普奇海滩,0,0|7,-44,戴维斯老城,0,0|65,-10,拉梅萨工业区,0,0|69,22,镜公园,0,0|-67,-84,洛圣都国际机场 LSIA,0,0|77,-82,洛圣都港,0,0|-40,201,奇力耶德山脉,0,0|60,160,阿拉莫海,2,0|87,140,沙滩海岸,0,0|83,180,葡萄籽农场,0,0|-103,200,佩立托湾,0,0|-127,154,桑库多堡基地,0,0|17,136,塞诺拉大沙漠,0,0|139,40,塔塔维昂山脉,0,0|129,196,戈多山,0,0|-77,162,乔赛亚山,0,0|-129,66,丘马什海岸,0,0|-139,-50,太平洋海域,2,0|-121,38,大洋高速,1,1|-41,4,德尔佩罗高速,1,1|27,-19,奥林匹克高速,1,1|33,34,洛圣都高速,1,1|-33,-46,拉普埃尔塔高速,1,1|101,16,帕洛米诺高速,1,1|27,-62,伊利西安高速,1,1|-19,47,好麦坞大道,1,1|-43,57,日蚀大道,1,1|-53,28,罗克福德大道,1,1|-27,-12,维斯普奇大道,1,1|9,22,阿尔塔街,1,1|-29,70,伽利略盘山道,1,1|-27,128,68 号荒漠公路,1,1|41,144,约书亚路,1,1|61,184,海景公路,1,1|42,-36,洛圣都河,2,1|-67,146,桑库多河,2,1|-47,174,卡西迪溪,2,1|-67,-24,维斯普奇运河,2,1|-33,4,小首尔,0,1|5,-6,药盒山,0,1|25,-2,任务排,0,1|27,14,纺织城,0,1|-19,28,伯顿区,0,1|7,32,霍伊克,0,1|-77,38,里奇曼豪宅区,0,1|-73,18,晨木区,0,1|-107,28,太平洋崖,0,1|-3,-26,草莓区,0,1|33,-42,兰乔区,0,1|57,-50,赛普拉斯工业区,0,1|101,-42,埃尔布罗高地,0,1|45,-82,伊利西安岛,0,1|1,128,和谐镇,0,1|-93,104,通瓦山谷,0,1|83,114,博林布鲁克监狱,4,1|143,148,人道研究实验室,4,1|-51,-40,威斯普奇游艇码头,2,1|-139,196,佩立托森林,3,1|-130,140,桑库多沼泽,3,1|2,10,花园银行大厦,4,2|12,7,FIB 联邦大楼,4,2|-1,4,联合储蓄银行,4,2|5,3,军团广场,3,2|13,88,VINEWOOD 好麦坞标志,4,2|-23,86,伽利略天文台,4,2|23,74,好麦坞露天剧场,3,2|41,80,好麦坞水库,2,2|103,60,兰德阿克特大坝,2,2|-63,28,洛圣都高尔夫俱乐部,3,2|-107,44,科茨艺术中心,4,2|-119,-4,德尔佩罗游乐码头,4,2|-85,-20,肌肉海滩健身场,4,2|17,-47,格罗夫街环岛,4,2|-7,-60,花园银行体育场,4,2|67,46,钻石赌场与度假村,4,2|81,46,好麦坞赛马场,4,2|-13,24,洛圣都改车王,4,2|53,-10,莱斯特服装厂,4,2|7,-18,西米恩豪华车行,4,2|-41,16,威索新闻大厦,4,2|-61,14,理查兹电影制片厂,4,2|-3,46,太平洋标准银行,4,2|25,-4,洛圣都警察总局,4,2|23,-16,中央医疗中心,4,2|-57,-74,LSIA 主航站楼,4,2|-121,158,桑库多控制塔,4,2|-40,201,奇力耶德缆车站,4,2|63,132,沙滩海岸机场,4,2|99,174,麦肯齐野战机场,4,2|81,140,崔佛拖车基地,4,2|-77,94,马洛葡萄园,3,2|-167,180,声纳收集码头,4,2|143,204,戈多山灯塔,4,2|111,90,罗恩风力发电场,4,2|89,-20,默里埃塔油田,4,2|7,-13,市中心立交枢纽,4,2|67,20,镜公园湖心亭,3,2|-171,210,佩立托湾码头,4,2|-47,167,拉顿峡谷,3,2'.split('|').map((s, i) => {
    const [x, y, text, k, lod] = s.split(',')
    const [lng, lat] = ex(+x, +y)
    return { id: `l${i}`, lng, lat, text, kind: LK[+k], lod: +lod as 0 | 1 | 2 }
  })

  cachedLS = markRaw({ cityName: '洛圣都', isCoastal: true, bounds, polygons: polys, roads, labels })
  return cachedLS
}

const COASTAL_RE = /厦门|青岛|大连|三亚|海口|珠海|深圳|香港|澳门|舟山|威海|烟台|宁波|上海|天津|福州|温州|汕头|北海|湛江|台北|高雄|冲绳|东京|横滨|大阪|神户|悉尼|旧金山|迈阿密|新加坡|济州|釜山|海|岛|湾|港/

function buildProcedural(cityName: string, wps: Waypoint[], center?: { lng: number; lat: number }): CityVectorMap {
  const seed = hashStr(cityName || 'tactical-city'), rd = rng(seed)
  const fallback = center || resolveCityCenter(cityName)
  const xs = wps.length ? wps.map((w) => w.lng) : [fallback.lng], ys = wps.length ? wps.map((w) => w.lat) : [fallback.lat]
  const minW = Math.min(...xs), maxW = Math.max(...xs), minH = Math.min(...ys), maxH = Math.max(...ys)
  const cx = (minW + maxW) / 2, cy = (minH + maxH) / 2
  const cosLat = Math.max(0.35, Math.cos((cy * Math.PI) / 180))
  const routeX = Math.max(maxW - minW, 0.028), routeY = Math.max(maxH - minH, 0.024)
  const baseSpan = Math.max(routeX * cosLat, routeY)

  // Proportional urban block cell size (square in projected screen space)
  const sy = Math.min(0.0085, Math.max(0.0022, baseSpan * 0.048))
  const sx = sy / cosLat
  const padX = Math.max(routeX * 0.72, sx * 12), padY = Math.max(routeY * 0.72, sy * 12)
  const bounds: CityBounds = {
    minLng: r5(minW - padX), maxLng: r5(maxW + padX),
    minLat: r5(minH - padY), maxLat: r5(maxH + padY),
    centerLng: r5(cx), centerLat: r5(cy)
  }
  const rx = (bounds.maxLng - bounds.minLng) * 0.42, ry = (bounds.maxLat - bounds.minLat) * 0.42
  const isCoastal = COASTAL_RE.test(cityName || '')

  const polygons: CityPolygon[] = []
  const roads: CityRoad[] = []
  const labels: CityLabel[] = []

  // Coastal landmass or inland river ribbon
  if (isCoastal) {
    const landRx = rx * 1.18, landRy = ry * 1.12
    polygons.push(
      { id: 'pl0', kind: 'land', lod: 0, points: loopPts(cx + rx * 0.14, cy + ry * 0.12, landRx, landRy, seed + 3, 28, 0.12) },
      { id: 'pb0', kind: 'beach', lod: 0, points: ribbonPts([
        [r5(cx - rx * 0.78), r5(cy - ry * 0.42)],
        [r5(cx - rx * 0.25), r5(cy - ry * 0.68)],
        [r5(cx + rx * 0.42), r5(cy - ry * 0.72)],
        [r5(cx + rx * 0.88), r5(cy - ry * 0.46)]
      ], sy * 0.9) }
    )
    labels.push({ id: 'lw', lng: r5(cx - rx * 0.72), lat: r5(cy - ry * 0.78), text: `${cityName || '海湾'}海域`, kind: 'water', lod: 0 })
  } else {
    const dir = rd() > 0.5 ? 1 : -1
    const riverY = cy + dir * Math.max(routeY * 0.56, sy * 6.5)
    const river: LngLat[] = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8
      return [r5(bounds.minLng + (bounds.maxLng - bounds.minLng) * t), r5(riverY + Math.sin(t * Math.PI * 1.6 + rd() * 0.5) * ry * 0.18)]
    })
    polygons.push({ id: 'pr', kind: 'water', lod: 0, points: ribbonPts(river, sy * 1.15) })
    labels.push({ id: 'lw', lng: r5(cx + rx * 0.36), lat: r5(riverY), text: `${cityName || '城市'}河道`, kind: 'water', lod: 1 })
  }

  // Perimeter hills & parks placed outside the route core
  const hillX = cx + rx * 0.68, hillY = cy + ry * 0.56
  polygons.push(
    { id: 'pt1', kind: 'terrain-low', lod: 0, points: loopPts(hillX, hillY, rx * 0.44, ry * 0.42, seed + 1, 22, 0.15) },
    { id: 'pt2', kind: 'terrain-mid', lod: 0, points: loopPts(hillX + rx * 0.04, hillY + ry * 0.03, rx * 0.27, ry * 0.26, seed + 2, 18, 0.14) },
    { id: 'pt3', kind: 'terrain-high', lod: 0, points: loopPts(hillX + rx * 0.06, hillY + ry * 0.05, rx * 0.14, ry * 0.13, seed + 4, 16, 0.12) },
    { id: 'pp1', kind: 'park', lod: 0, points: loopPts(cx - rx * 0.52, cy + ry * 0.44, rx * 0.16, ry * 0.13, seed + 11, 16, 0.14) },
    { id: 'pp2', kind: 'park', lod: 0, points: loopPts(cx + rx * 0.48, cy - ry * 0.46, rx * 0.15, ry * 0.12, seed + 12, 16, 0.14) }
  )

  // Route-adapted outer ring highway + orthogonal arterials + route spine
  const ringRx = Math.max(routeX * 0.74, sx * 10), ringRy = Math.max(routeY * 0.74, sy * 10)
  roads.push(
    { id: 'ro', tier: 'ring', closed: true, lod: 0, points: loopPts(cx, cy, ringRx, ringRy, seed + 22, 18, 0.05) },
    { id: 'ae', tier: 'arterial', lod: 0, points: [[bounds.minLng, r5(cy)], [r5(cx), r5(cy)], [bounds.maxLng, r5(cy)]] },
    { id: 'an', tier: 'arterial', lod: 0, points: [[r5(cx), bounds.minLat], [r5(cx), r5(cy)], [r5(cx), bounds.maxLat]] }
  )
  if (wps.length >= 2) {
    roads.push({ id: 'ar', tier: 'arterial', lod: 0, points: wps.map((w) => [r5(w.lng), r5(w.lat)] as LngLat) })
  }

  // Unified axis-aligned district lattice (zero overlap across clustered waypoints)
  const cols = 6, rows = 5
  const dw = (cols - 1) * sx, dh = (rows - 1) * sy
  const stepX = dw + sx * 1.25, stepY = dh + sy * 1.25
  const placed: [number, number][] = []
  let distIdx = 0

  const tryPlace = (x: number, y: number, style: 0 | 1 | 2 | 3, tall: number) => {
    if (placed.length >= 14) return
    const gx = r5(cx + Math.round((x - cx) / stepX) * stepX)
    const gy = r5(cy + Math.round((y - cy) / stepY) * stepY)
    if (placed.some(([px, py]) => Math.abs(gx - px) < dw * 1.06 && Math.abs(gy - py) < dh * 1.06)) return
    placed.push([gx, gy])
    genDistrict(`pr${distIdx}`, gx, gy, cols, rows, sx, sy, 0, seed + 100 + distIdx * 17, tall, style, polygons, roads)
    distIdx++
  }

  // 1. Place urban core districts along route clusters
  wps.forEach((w) => tryPlace(w.lng, w.lat, 0, 0.28))
  // 2. Fill surrounding urban/suburban lattice slots around center
  const offsets: [number, number, 0 | 1][] = [
    [0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0],
    [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1]
  ]
  for (const [ox, oy, st] of offsets) {
    tryPlace(cx + ox * stepX, cy + oy * stepY, st, st === 0 ? 0.22 : 0.08)
  }

  labels.push(
    { id: 'lc', lng: r5(cx), lat: r5(cy + sy * 1.6), text: `${cityName || '战术城'}核心区`, kind: 'district', lod: 0 },
    { id: 'lr', lng: r5(cx), lat: r5(cy + ringRy), text: '城市环线快速路', kind: 'road', lod: 1 },
    { id: 'lp', lng: r5(cx - rx * 0.52), lat: r5(cy + ry * 0.44), text: '生态绿地公园', kind: 'park', lod: 1 },
    { id: 'lh', lng: r5(hillX), lat: r5(hillY), text: '山地风景区', kind: 'district', lod: 1 }
  )
  return markRaw({ cityName: cityName || '洛圣都', isCoastal, bounds, polygons, roads, labels })
}

export function buildCityVectorMap(cityName: string, waypoints: Waypoint[], center?: { lng: number; lat: number }): CityVectorMap {
  return isLosSantosCity(cityName, waypoints) ? buildLosSantos() : buildProcedural(cityName, waypoints, center)
}
