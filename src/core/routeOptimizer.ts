import { haversineKm, totalRouteDistanceKm } from './geo'
import type { TimeSlot, Waypoint } from './types'

export { haversineKm, totalRouteDistanceKm }

const SLOT_MIN: Record<TimeSlot, number> = { morning: 540, noon: 750, afternoon: 900, evening: 1110, night: 1230 }
const SLOTS: TimeSlot[] = ['morning', 'noon', 'afternoon', 'evening', 'night']

function parseMin(t?: string) {
  const m = t?.match(/^(\d{1,2}):(\d{2})$/)
  return m ? +m[1] * 60 + +m[2] : 720
}

function solveTsp(nodes: Waypoint[], start?: Waypoint, end?: Waypoint): Waypoint[] {
  const n = nodes.length
  if (n <= 1) return [...nodes]

  // Build flat pairwise distance matrix for [nodes[0..n-1], start?, end?]
  const sIdx = start ? n : -1
  const eIdx = end ? n + (start ? 1 : 0) : -1
  const m = n + (start ? 1 : 0) + (end ? 1 : 0)
  const all = start ? (end ? [...nodes, start, end] : [...nodes, start]) : end ? [...nodes, end] : nodes
  const dist = new Float64Array(m * m)
  for (let i = 0; i < m; i++) {
    for (let j = i + 1; j < m; j++) {
      const d = haversineKm(all[i], all[j])
      dist[i * m + j] = dist[j * m + i] = d
    }
  }

  // Nearest-neighbor seed
  const used = new Uint8Array(n)
  const ord = new Int32Array(n)
  let cur = sIdx
  let filled = 0
  if (cur === -1) { cur = 0; used[0] = 1; ord[filled++] = 0 }
  while (filled < n) {
    let bi = -1, bc = Infinity
    const row = cur * m
    for (let i = 0; i < n; i++) {
      if (used[i]) continue
      const d = dist[row + i]
      if (d < bc) { bc = d; bi = i }
    }
    used[bi] = 1
    ord[filled++] = cur = bi
  }

  // O(1)-delta in-place 2-opt (zero allocations, zero trig in loop)
  for (let guard = 0, improved = true; improved && guard < 40; guard++) {
    improved = false
    for (let i = 0; i < n - 1; i++) {
      const prev = i === 0 ? sIdx : ord[i - 1]
      const a = ord[i]
      for (let j = i + 1; j < n; j++) {
        const b = ord[j]
        const next = j === n - 1 ? eIdx : ord[j + 1]
        const oldD = (prev >= 0 ? dist[prev * m + a] : 0) + (next >= 0 ? dist[b * m + next] : 0)
        const newD = (prev >= 0 ? dist[prev * m + b] : 0) + (next >= 0 ? dist[a * m + next] : 0)
        if (newD + 0.001 < oldD) {
          for (let l = i, r = j; l < r; l++, r--) { const tmp = ord[l]; ord[l] = ord[r]; ord[r] = tmp }
          improved = true
          break
        }
      }
    }
  }

  const res: Waypoint[] = new Array(n)
  for (let i = 0; i < n; i++) res[i] = nodes[ord[i]]
  return res
}

export function optimizeDayWaypoints(wps: Waypoint[]) {
  const beforeKm = totalRouteDistanceKm(wps)
  if (wps.length <= 2) return { optimized: [...wps], beforeKm, afterKm: beforeKm, summary: '至少需要 3 个地点才能优化路线' }

  const start = wps.find(w => w.isStart)
  const end = wps.find(w => w.isEnd && w.id !== start?.id)
  const hard: Waypoint[] = [], soft: Waypoint[] = [], free: Waypoint[] = []
  for (const w of wps) {
    if (w.id === start?.id || w.id === end?.id) continue
    if (w.timeConstraint.type === 'hard') hard.push(w)
    else if (w.timeConstraint.type === 'soft') soft.push(w)
    else free.push(w)
  }
  hard.sort((a, b) => parseMin(a.timeConstraint.time) - parseMin(b.timeConstraint.time))

  const finish = (opt: Waypoint[]) => {
    const afterKm = totalRouteDistanceKm(opt)
    return { optimized: opt, beforeKm, afterKm, summary: `总路程 ${beforeKm} km → ${afterKm} km` }
  }

  if (!hard.length) {
    if (!soft.length) return finish([...(start ? [start] : []), ...solveTsp(free, start, end), ...(end ? [end] : [])])
    const buckets: Record<TimeSlot, Waypoint[]> = { morning: [], noon: [], afternoon: [], evening: [], night: [] }
    for (const s of soft) buckets[s.timeConstraint.slot || 'afternoon'].push(s)
    for (const f of free) buckets[start && haversineKm(start, f) < 3.5 ? 'morning' : 'afternoon'].push(f)

    const out: Waypoint[] = start ? [start] : []
    let prev = start
    for (let i = 0; i < SLOTS.length; i++) {
      const b = buckets[SLOTS[i]]
      if (!b.length) continue
      let next = end
      for (let k = i + 1; k < SLOTS.length; k++) if (buckets[SLOTS[k]].length) { next = buckets[SLOTS[k]][0]; break }
      const solved = solveTsp(b, prev, next)
      out.push(...solved)
      prev = solved[solved.length - 1]
    }
    if (end) out.push(end)
    return finish(out)
  }

  const segs: Waypoint[][] = Array.from({ length: hard.length + 1 }, () => [])
  const bounds = hard.map(h => parseMin(h.timeConstraint.time))
  for (const s of soft) {
    const idx = bounds.findIndex(m => SLOT_MIN[s.timeConstraint.slot || 'afternoon'] < m)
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
  return finish(out)
}
