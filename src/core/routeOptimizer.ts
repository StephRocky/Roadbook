import type { TimeSlot, Waypoint } from './types'

const SLOT_ORDER: Record<TimeSlot, number> = {
  morning: 9 * 60,
  noon: 12 * 60 + 30,
  afternoon: 15 * 60,
  evening: 18 * 60 + 30,
  night: 20 * 60 + 30
}

/** Haversine distance in kilometers */
export function haversineKm(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s))
}

export function totalRouteDistanceKm(points: Waypoint[]): number {
  let sum = 0
  for (let i = 0; i < points.length - 1; i++) {
    sum += haversineKm(points[i], points[i + 1])
  }
  return Number(sum.toFixed(2))
}

function parseHardMinutes(time?: string): number {
  if (!time) return 12 * 60
  const m = time.match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return 12 * 60
  return Number(m[1]) * 60 + Number(m[2])
}

/** Nearest Neighbor + 2-opt TSP for a segment with optional fixed start & end anchors */
function solveSegmentTsp(nodes: Waypoint[], fixedStart?: Waypoint, fixedEnd?: Waypoint): Waypoint[] {
  if (nodes.length <= 1) return [...nodes]

  const unvisited = [...nodes]
  const ordered: Waypoint[] = []
  let cursor = fixedStart || unvisited.shift()!
  if (!fixedStart) ordered.push(cursor)

  while (unvisited.length > 0) {
    let bestIdx = 0
    let bestCost = Infinity
    for (let i = 0; i < unvisited.length; i++) {
      const d = haversineKm(cursor, unvisited[i])
      if (d < bestCost) {
        bestCost = d
        bestIdx = i
      }
    }
    const next = unvisited.splice(bestIdx, 1)[0]
    ordered.push(next)
    cursor = next
  }

  // 2-opt improvement
  const chainCost = (arr: Waypoint[]) => {
    let c = 0
    const full = [
      ...(fixedStart ? [fixedStart] : []),
      ...arr,
      ...(fixedEnd ? [fixedEnd] : [])
    ]
    for (let i = 0; i < full.length - 1; i++) {
      c += haversineKm(full[i], full[i + 1])
    }
    return c
  }

  let improved = true
  let best = [...ordered]
  let bestDist = chainCost(best)
  let guard = 0

  while (improved && guard < 40) {
    improved = false
    guard++
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1)
        ]
        const d = chainCost(candidate)
        if (d + 0.001 < bestDist) {
          best = candidate
          bestDist = d
          improved = true
        }
      }
    }
  }

  return best
}

/**
 * Spatial-Temporal Balanced Route Optimizer:
 * 1. Respects user-selected Start & End anchors (e.g., today's hotel -> tomorrow's hotel).
 * 2. Hard time anchors (e.g., @15:00) form chronological milestones.
 * 3. Soft time slots (morning/noon/afternoon/evening/night) stay inside compatible chronological buckets.
 * 4. Free waypoints are assigned to the nearest spatial-temporal bucket and ordered via 2-opt TSP.
 */
export function optimizeDayWaypoints(waypoints: Waypoint[]): {
  optimized: Waypoint[]
  beforeKm: number
  afterKm: number
  summary: string
} {
  const beforeKm = totalRouteDistanceKm(waypoints)
  if (waypoints.length <= 2) {
    return {
      optimized: [...waypoints],
      beforeKm,
      afterKm: beforeKm,
      summary: '点位不足 3 个，保持当前顺序。'
    }
  }

  const startNode = waypoints.find((w) => w.isStart)
  const endNode = waypoints.find((w) => w.isEnd && w.id !== startNode?.id)

  const middle = waypoints.filter((w) => w.id !== startNode?.id && w.id !== endNode?.id)

  const hardNodes = middle
    .filter((w) => w.timeConstraint.type === 'hard')
    .sort((a, b) => parseHardMinutes(a.timeConstraint.time) - parseHardMinutes(b.timeConstraint.time))

  const softNodes = middle.filter((w) => w.timeConstraint.type === 'soft')
  const freeNodes = middle.filter((w) => w.timeConstraint.type === 'none')

  // Case A: No hard time anchors -> bucket by soft slots + TSP within each slot
  if (hardNodes.length === 0) {
    const slotBuckets: Record<TimeSlot, Waypoint[]> = {
      morning: [],
      noon: [],
      afternoon: [],
      evening: [],
      night: []
    }

    for (const s of softNodes) {
      const slot = s.timeConstraint.slot || 'afternoon'
      slotBuckets[slot].push(s)
    }

    // Place free nodes into the morning/afternoon main daytime flow unless no soft slots exist
    if (softNodes.length === 0) {
      const ordered = solveSegmentTsp(freeNodes, startNode, endNode)
      const optimized = [
        ...(startNode ? [startNode] : []),
        ...ordered,
        ...(endNode ? [endNode] : [])
      ]
      const afterKm = totalRouteDistanceKm(optimized)
      return {
        optimized,
        beforeKm,
        afterKm,
        summary: `已完成纯空间 TSP 顺路排线，总距离 ${beforeKm} km → ${afterKm} km。`
      }
    }

    // Distribute free nodes into daytime bucket ('afternoon' or 'morning' based on proximity to start)
    for (const f of freeNodes) {
      if (startNode && haversineKm(startNode, f) < 3.5) {
        slotBuckets.morning.push(f)
      } else {
        slotBuckets.afternoon.push(f)
      }
    }

    const slotOrder: TimeSlot[] = ['morning', 'noon', 'afternoon', 'evening', 'night']
    const result: Waypoint[] = startNode ? [startNode] : []
    let prevAnchor: Waypoint | undefined = startNode

    for (let i = 0; i < slotOrder.length; i++) {
      const bucket = slotBuckets[slotOrder[i]]
      if (bucket.length === 0) continue
      const nextBucket = slotOrder
        .slice(i + 1)
        .map((k) => slotBuckets[k])
        .find((b) => b.length > 0)
      const nextAnchor = nextBucket?.[0] || endNode
      const solved = solveSegmentTsp(bucket, prevAnchor, nextAnchor)
      result.push(...solved)
      prevAnchor = solved[solved.length - 1]
    }

    if (endNode) result.push(endNode)
    const afterKm = totalRouteDistanceKm(result)
    return {
      optimized: result,
      beforeKm,
      afterKm,
      summary: `已兼顾软时段偏好（上午/夜游等）与空间顺路优化：${beforeKm} km → ${afterKm} km。`
    }
  }

  // Case B: Has hard time anchors -> segment between [start, ...hardNodes, end]
  const segmentCount = hardNodes.length + 1
  const segments: Waypoint[][] = Array.from({ length: segmentCount }, () => [])

  const boundaryMinutes = hardNodes.map((h) => parseHardMinutes(h.timeConstraint.time))

  // Place soft nodes into the segment matching their target time
  for (const s of softNodes) {
    const targetMin = SLOT_ORDER[s.timeConstraint.slot || 'afternoon']
    let segIdx = boundaryMinutes.findIndex((m) => targetMin < m)
    if (segIdx === -1) segIdx = segmentCount - 1
    segments[segIdx].push(s)
  }

  // Place free nodes into the segment that adds minimum detour distance
  const anchors: (Waypoint | undefined)[] = [startNode, ...hardNodes, endNode]
  for (const f of freeNodes) {
    let bestSeg = 0
    let bestDetour = Infinity
    for (let i = 0; i < segmentCount; i++) {
      const left = anchors[i]
      const right = anchors[i + 1]
      let detour = 0
      if (left && right) {
        detour = haversineKm(left, f) + haversineKm(f, right) - haversineKm(left, right)
      } else if (left) {
        detour = haversineKm(left, f)
      } else if (right) {
        detour = haversineKm(f, right)
      }
      if (detour < bestDetour) {
        bestDetour = detour
        bestSeg = i
      }
    }
    segments[bestSeg].push(f)
  }

  const finalRoute: Waypoint[] = []
  if (startNode) finalRoute.push(startNode)

  for (let i = 0; i < segmentCount; i++) {
    const leftAnchor = i === 0 ? startNode : hardNodes[i - 1]
    const rightAnchor = i < hardNodes.length ? hardNodes[i] : endNode
    const solved = solveSegmentTsp(segments[i], leftAnchor, rightAnchor)
    finalRoute.push(...solved)
    if (i < hardNodes.length) {
      finalRoute.push(hardNodes[i])
    }
  }

  if (endNode) finalRoute.push(endNode)

  const afterKm = totalRouteDistanceKm(finalRoute)
  return {
    optimized: finalRoute,
    beforeKm,
    afterKm,
    summary: `已锁定 ${hardNodes.length} 个硬时间锚点并完成分段 TSP 排线：${beforeKm} km → ${afterKm} km。`
  }
}
