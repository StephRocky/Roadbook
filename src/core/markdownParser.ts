import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { resolveRegionCenter } from './cityPresets'
import { isValidGlobalCoord, isValidHHMM, isValidIsoDate, sanitizeField, sanitizeIconKey, sanitizeTimeConstraint, sliceChars } from './inputGuard'
import { SECURITY_CONFIG } from './securityConfig'
import type { DayPlan, GtaIconKey, MapScope, RegionStop, TimeConstraint, TimeSlot, Trip } from './types'

const SLOTS: Record<string, [TimeSlot, string]> = {
  上午:['morning','上午'], 早上:['morning','上午'], 清晨:['morning','上午'],
  中午:['noon','中午'], 午餐:['noon','中午'], 下午:['afternoon','下午'],
  傍晚:['evening','傍晚'], 日落:['evening','傍晚'],
  晚上:['night','夜景/夜间'], 夜景:['night','夜景'], 夜游:['night','夜游']
}

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`

const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDaysIso = (base: string, off: number) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(base)
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date()
  d.setDate(d.getDate() + off)
  return fmtIso(d)
}

export const formatTimeConstraintBadge = (tc: TimeConstraint) =>
  tc.type === 'hard' && tc.time ? `@${tc.time}` : tc.type === 'soft' ? `@${tc.label || tc.slot || '偏好时段'}` : ''

export function exportTripToMarkdown(trip: Trip): string {
  const blocks: string[] = []
  for (const stop of trip.stops) {
    const scopeLabel = stop.scope === 'province' ? '省级' : '市级'
    const startDate = stop.days[0]?.date || ''
    const stopTitle = stop.title || `${stop.name}行程`
    const out: string[] = [
      `# ${stopTitle}`,
      `> 站点: ${stop.name} [${scopeLabel}]${startDate ? ` ${startDate}` : ''}`,
      ''
    ]
    for (const d of stop.days) {
      out.push(`## Day ${d.dayIndex} - ${d.date} ${d.title}`)
      for (const w of d.waypoints) {
        const parts = [
          `- ${w.checkedIn ? '[x]' : '[ ]'} ${w.name}`,
          formatTimeConstraintBadge(w.timeConstraint),
          `#${w.iconKey}`,
          w.isStart ? '[起点]' : w.isEnd ? '[终点]' : '',
          `(${w.lng.toFixed(4)},${w.lat.toFixed(4)})`,
          w.checkedInAt ? `(打卡 ${w.checkedInAt})` : ''
        ].filter(Boolean)
        out.push(w.note ? `${parts.join(' ')} | ${w.note}` : parts.join(' '))
      }
      out.push('')
    }
    blocks.push(out.join('\n').trimEnd())
  }
  return blocks.join('\n\n') + '\n'
}

export const getBlankMarkdownTemplate = (region = '广州', scope: MapScope = 'city') => {
  const name = sanitizeField(region, 'cityName') || '广州'
  const scopeLabel = scope === 'province' ? '省级' : '市级'
  const today = fmtIso(new Date())
  return `# ${sliceChars(`${name}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength)}\n> 站点: ${name} [${scopeLabel}] ${today}\n\n## Day 1 - ${today} ${name}探索 Day 1\n`
}

export function validateStopsDateOrder(stops: RegionStop[]): { ok: true } | { ok: false; error: string } {
  for (let i = 1; i < stops.length; i++) {
    const prev = stops[i - 1]
    const curr = stops[i]
    const prevLastDate = prev.days[prev.days.length - 1]?.date
    const currFirstDate = curr.days[0]?.date
    if (prevLastDate && currFirstDate && currFirstDate < prevLastDate) {
      return {
        ok: false,
        error: `站点「${curr.name}」的开始日期 (${currFirstDate}) 不能早于上一站「${prev.name}」的最后一天 (${prevLastDate})，仅允许在最后一天当天衔接或延后。`
      }
    }
  }
  return { ok: true }
}

function parseRegionSpec(rawSpec: string): { name: string; scope: MapScope; declaredStart?: string } {
  let rest = rawSpec.split('|')[0].trim()
  let scope: MapScope = 'city'
  if (/\[(省级|省|province)\]/i.test(rest)) {
    scope = 'province'
    rest = rest.replace(/\[(省级|省|province)\]/gi, '').trim()
  } else if (/\[(市级|地级市|市|city)\]/i.test(rest)) {
    scope = 'city'
    rest = rest.replace(/\[(市级|地级市|市|city)\]/gi, '').trim()
  }
  let declaredStart: string | undefined
  const dateM = rest.match(/(\d{4}-\d{2}-\d{2})/)
  if (dateM && isValidIsoDate(dateM[1])) {
    declaredStart = dateM[1]
    rest = rest.replace(dateM[0], '').trim()
  }
  return { name: rest, scope, declaredStart }
}

export function parseMarkdownToTripResult(
  md: string,
  fallbackCity = '洛圣都',
  fallbackScope: MapScope = 'city'
): { ok: true; trip: Trip; explicitCoordWpIds: Set<string> } | { ok: false; error: string } {
  const defaultCity = sanitizeField(fallbackCity, 'cityName') || '洛圣都'
  const stops: RegionStop[] = []
  const explicitCoordWpIds = new Set<string>()
  let currentStop: RegionStop | null = null
  let currentStopDeclaredStartDate: string | undefined
  let currentDay: DayPlan | null = null
  let pendingTitle: string | undefined

  const today = fmtIso(new Date())
  const fenced = md.match(/```(?:markdown|md)?\s*\r?\n([\s\S]*?)```/i)
  const raw = fenced ? fenced[1] : md

  const getDefaultNextStopStartDate = () => {
    const prev = stops[stops.length - 1]
    const prevLast = prev?.days[prev.days.length - 1]?.date
    return prevLast ? addDaysIso(prevLast, 1) : today
  }

  const createStop = (name?: string, scope?: MapScope, declaredStart?: string, explicitTitle?: string) => {
    const stopName = sanitizeField(name || defaultCity, 'cityName') || '广州'
    const stopScope: MapScope = scope || fallbackScope
    const stopTitle =
      sanitizeField(explicitTitle ?? pendingTitle ?? '', 'tripTitle') ||
      sliceChars(`${stopName}行程`, SECURITY_CONFIG.fields.tripTitle.maxLength)
    const stop: RegionStop = {
      id: uid('stop'),
      name: stopName,
      title: stopTitle,
      scope: stopScope,
      center: resolveRegionCenter(stopName, stopScope),
      days: []
    }
    stops.push(stop)
    currentStop = stop
    currentStopDeclaredStartDate = declaredStart
    currentDay = null
    pendingTitle = undefined
    return stop
  }

  const pushDay = (headingText: string) => {
    const stop = currentStop || createStop()
    const dm = headingText.match(/Day\s*(\d+)\s*[-—]?\s*(\d{4}-\d{2}-\d{2})?\s*(.*)/i)
    const idx = stop.days.length + 1
    let dateStr: string
    if (dm?.[2] && isValidIsoDate(dm[2])) {
      dateStr = dm[2]
    } else if (stop.days.length === 0) {
      dateStr = currentStopDeclaredStartDate || getDefaultNextStopStartDate()
    } else {
      dateStr = addDaysIso(stop.days[0].date, stop.days.length)
    }
    const dayTitle = sanitizeField(dm?.[3] || '', 'dayTitle') || `${stop.name}探索 Day ${idx}`
    const day: DayPlan = {
      id: uid('day'),
      dayIndex: idx,
      date: dateStr,
      title: dayTitle,
      waypoints: [],
      routeDrawn: false
    }
    stop.days.push(day)
    currentDay = day
    return day
  }

  for (const line of raw.split(/\r?\n/).slice(0, SECURITY_CONFIG.payload.maxMarkdownLines).map((l) => l.trim())) {
    if (!line) continue
    // 每个 `# 标题` 代表一个独立地址范围（省/地级市）块的标题
    if (line.startsWith('# ')) {
      pendingTitle = sanitizeField(line.slice(2), 'tripTitle') || undefined
      // 若之前已有站点，重置 currentStop，等待下一行的 `> 站点:` 或 `## Day` 开启新站点
      if (currentStop) {
        currentStop = null
        currentDay = null
        currentStopDeclaredStartDate = undefined
      }
      continue
    }
    if (line.startsWith('>')) {
      const m = line.match(/(?:站点|城市|地区|目的地)\s*[:：]\s*(.+)$/)
      if (m) {
        const spec = parseRegionSpec(m[1])
        createStop(spec.name, spec.scope, spec.declaredStart, pendingTitle)
      }
      continue
    }
    if (line.startsWith('## ')) {
      const h2 = line.slice(3).trim()
      const stopMatch = h2.match(/^(?:站点|城市|地区|目的地)\s*[:：]\s*(.+)$/)
      if (stopMatch) {
        const spec = parseRegionSpec(stopMatch[1])
        createStop(spec.name, spec.scope, spec.declaredStart, pendingTitle)
        continue
      }
      pushDay(h2)
      continue
    }
    if (line.startsWith('### ')) {
      pushDay(line.slice(4).trim())
      continue
    }
    if (!line.startsWith('- ')) continue

    const stop = currentStop || createStop()
    const day = currentDay || pushDay(`Day ${stop.days.length + 1}`)

    let body = line.slice(2).trim(), checkedIn = false
    if (/^\[[xX]\]/.test(body)) { checkedIn = true; body = body.slice(3).trim() }
    else if (body.startsWith('[ ]')) body = body.slice(3).trim()

    let note = ''
    const pi = body.indexOf('|')
    if (pi !== -1) { note = sanitizeField(body.slice(pi + 1), 'waypointNote'); body = body.slice(0, pi).trim() }

    let checkedInAt: string | undefined
    body = body.replace(/\(打卡\s*([^)]+)\)/, (_, t) => {
      const cleanT = String(t).trim()
      if (isValidHHMM(cleanT)) {
        const [hh, mm] = cleanT.split(':')
        checkedInAt = `${hh.padStart(2, '0')}:${mm}`
      }
      return ''
    }).trim()

    const n = day.waypoints.length
    const base = stop.center || resolveRegionCenter(stop.name, stop.scope)
    let lng = +(base.lng + n * 0.014 * Math.cos(n * 1.2)).toFixed(5)
    let lat = +(base.lat + n * 0.011 * Math.sin(n * 1.4)).toFixed(5)
    let hasExplicitCoord = false
    let invalidCoordText = ''
    body = body.replace(/\((-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\)/, (_, x, y) => {
      const px = Number(x), py = Number(y)
      if (isValidGlobalCoord(px, py)) {
        lng = px; lat = py; hasExplicitCoord = true
      } else {
        invalidCoordText = `(${x},${y})`
      }
      return ''
    }).trim()
    if (invalidCoordText) {
      return { ok: false, error: `导入失败：存在超出合法经纬度范围的坐标 ${invalidCoordText}` }
    }

    let isStart = /\[起点\]/.test(body)
    let isEnd = /\[终点\]/.test(body) && !isStart
    body = body.replace(/\[(起点|终点)\]/g, '').trim()
    if (isStart && day.waypoints.some((w) => w.isStart)) isStart = false
    if (isEnd && day.waypoints.some((w) => w.isEnd)) isEnd = false

    let iconKey: GtaIconKey | undefined
    body = body.replace(/#([a-z]+)/i, (_, k) => {
      const candidate = String(k).toLowerCase()
      if (SECURITY_CONFIG.allowlists.iconKeys.includes(candidate)) iconKey = candidate as GtaIconKey
      return ''
    }).trim()

    let tc: TimeConstraint = { type: 'none' }
    body = body.replace(/@([^\s]+)/, (_, tok) => {
      if (isValidHHMM(tok)) tc = sanitizeTimeConstraint({ type: 'hard', time: tok, label: tok })
      else {
        const s = SLOTS[tok]
        tc = sanitizeTimeConstraint(s ? { type: 'soft', slot: s[0], label: s[1] } : { type: 'soft', slot: 'afternoon', label: tok })
      }
      return ''
    }).trim()

    const name = sanitizeField(body, 'waypointName') || '未命名地点'
    const wpId = uid('wp')
    if (hasExplicitCoord) explicitCoordWpIds.add(wpId)
    day.waypoints.push({
      id: wpId,
      name,
      iconKey: sanitizeIconKey(iconKey, inferGtaIcon(name, note)),
      lng,
      lat,
      note,
      timeConstraint: tc,
      checkedIn,
      checkedInAt,
      isStart,
      isEnd
    })
  }

  for (let i = 0; i < stops.length; i++) {
    const s = stops[i]
    if (!s.days.length) {
      const prevLast = i > 0 ? stops[i - 1].days[stops[i - 1].days.length - 1]?.date : undefined
      const startDate = prevLast ? addDaysIso(prevLast, 1) : today
      s.days.push({
        id: uid('day'),
        dayIndex: 1,
        date: startDate,
        title: `${s.name}探索 Day 1`,
        waypoints: [],
        routeDrawn: false
      })
    } else {
      const baseDate = s.days[0].date
      s.days.forEach((d, idx) => {
        d.dayIndex = idx + 1
        if (idx > 0 && d.date < addDaysIso(baseDate, idx)) {
          d.date = addDaysIso(baseDate, idx)
        }
      })
    }
  }

  const dateCheck = validateStopsDateOrder(stops)
  if (!dateCheck.ok) return dateCheck

  return {
    ok: true,
    explicitCoordWpIds,
    trip: {
      id: uid('trip'),
      createdAt: stops[0]?.days[0]?.date || today,
      stops
    }
  }
}

export function parseMarkdownToTrip(md: string, fallbackCity = '洛圣都'): Trip {
  const res = parseMarkdownToTripResult(md, fallbackCity)
  if (res.ok) return res.trip
  return { id: uid('trip'), createdAt: fmtIso(new Date()), stops: [] }
}
