import type { TimeSlot, Waypoint } from './types'

const SLOT_MIN: Record<TimeSlot, number> = { morning: 540, noon: 750, afternoon: 900, evening: 1110, night: 1230 }
const SLOTS: TimeSlot[] = ['morning', 'noon', 'afternoon', 'evening', 'night']
const RAD = Math.PI / 180

export function haversineKm(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const dLat = (b.lat - a.lat) * RAD, dLng = (b.lng - a.lng) * RAD
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2
  return 12742 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))
}

export function totalRouteDistanceKm(pts: Waypoint[]): number {
  let sum = 0
  for (let i = 0; i < pts.length - 1; i++) sum += haversineKm(pts[i], pts[i + 1])
  return Number(sum.toFixed(2))
}

function parseMin(t?: string) {
  const m = t?.match(/^(\d{1,2}):(\d{2})$/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : 720
}

function solveTsp(nodes: Waypoint[], start?: Waypoint, end?: Waypoint): Waypoint[] {
  if (nodes.length <= 1) return [...nodes]
  const pool = [...nodes], ord: Waypoint[] = []
  let cur = start || pool.shift()!
  if (!start) ord.push(cur)
  while (pool.length) {
    let bi = 0, bc = Infinity
    for (let i = 0; i < pool.length; i++) {
      const d = haversineKm(cur, pool[i])
      if (d < bc) { bc = d; bi = i }
    }
    cur = pool.splice(bi, 1)[0]
    ord.push(cur)
  }

  const cost = (arr: Waypoint[]) => {
    let c = 0
    if (start && arr.length) c += haversineKm(start, arr[0])
    for (let i = 0; i < arr.length - 1; i++) c += haversineKm(arr[i], arr[i + 1])
    if (end && arr.length) c += haversineKm(arr[arr.length - 1], end)
    return c
  }

  let best = ord, bestD = cost(best), improved = true, guard = 0
  while (improved && guard++ < 40) {
    improved = false
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const cand = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)]
        const d = cost(cand)
        if (d + 0.001 < bestD) { best = cand; bestD = d; improved = true }
      }
    }
  }
  return best
}

export function optimizeDayWaypoints(wps: Waypoint[]) {
  const beforeKm = totalRouteDistanceKm(wps)
  if (wps.length <= 2) return { optimized: [...wps], beforeKm, afterKm: beforeKm, summary: '点位不足 3 个，保持当前顺序。' }

  const start = wps.find((w) => w.isStart)
  const end = wps.find((w) => w.isEnd && w.id !== start?.id)
  const mid = wps.filter((w) => w.id !== start?.id && w.id !== end?.id)
  const hard = mid.filter((w) => w.timeConstraint.type === 'hard').sort((a, b) => parseMin(a.timeConstraint.time) - parseMin(b.timeConstraint.time))
  const soft = mid.filter((w) => w.timeConstraint.type === 'soft')
  const free = mid.filter((w) => w.timeConstraint.type === 'none')

  if (!hard.length) {
    if (!soft.length) {
      const opt = [...(start ? [start] : []), ...solveTsp(free, start, end), ...(end ? [end] : [])]
      const afterKm = totalRouteDistanceKm(opt)
      return { optimized: opt, beforeKm, afterKm, summary: `已完成纯空间 TSP 顺路排线，总距离 ${beforeKm} km → ${afterKm} km。` }
    }
    const buckets: Record<TimeSlot, Waypoint[]> = { morning: [], noon: [], afternoon: [], evening: [], night: [] }
    for (const s of soft) buckets[s.timeConstraint.slot || 'afternoon'].push(s)
    for (const f of free) buckets[start && haversineKm(start, f) < 3.5 ? 'morning' : 'afternoon'].push(f)

    const out: Waypoint[] = start ? [start] : []
    let prev = start
    for (let i = 0; i < SLOTS.length; i++) {
      const b = buckets[SLOTS[i]]
      if (!b.length) continue
      const next = SLOTS.slice(i + 1).map((k) => buckets[k]).find((x) => x.length)?.[0] || end
      const solved = solveTsp(b, prev, next)
      out.push(...solved)
      prev = solved[solved.length - 1]
    }
    if (end) out.push(end)
    const afterKm = totalRouteDistanceKm(out)
    return { optimized: out, beforeKm, afterKm, summary: `已兼顾软时段偏好（上午/夜游等）与空间顺路优化：${beforeKm} km → ${afterKm} km。` }
  }

  const segs: Waypoint[][] = Array.from({ length: hard.length + 1 }, () => [])
  const bounds = hard.map((h) => parseMin(h.timeConstraint.time))
  for (const s of soft) {
    const idx = bounds.findIndex((m) => SLOT_MIN[s.timeConstraint.slot || 'afternoon'] < m)
    segs[idx === -1 ? hard.length : idx].push(s)
  }
  const anchors = [start, ...hard, end]
  for (const f of free) {
    let bestSeg = 0, bestDetour = Infinity
    for (let i = 0; i < segs.length; i++) {
      const l = anchors[i], r = anchors[i + 1]
      const det = l && r ? haversineKm(l, f) + haversineKm(f, r) - haversineKm(l, r) : l ? haversineKm(l, f) : r ? haversineKm(f, r) : 0
      if (det < bestDetour) { bestDetour = det; bestSeg = i }
    }
    segs[bestSeg].push(f)
  }

  const out: Waypoint[] = start ? [start] : []
  for (let i = 0; i < segs.length; i++) {
    out.push(...solveTsp(segs[i], i === 0 ? start : hard[i - 1], i < hard.length ? hard[i] : end))
    if (i < hard.length) out.push(hard[i])
  }
  if (end) out.push(end)
  const afterKm = totalRouteDistanceKm(out)
  return { optimized: out, beforeKm, afterKm, summary: `已锁定 ${hard.length} 个硬时间锚点并完成分段 TSP 排线：${beforeKm} km → ${afterKm} km。` }
}
