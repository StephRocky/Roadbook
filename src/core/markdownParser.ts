import { inferGtaIcon } from '@/assets/gta-icons/icons'
import { resolveCityCenter } from './cityPresets'
import type { DayPlan, GtaIconKey, TimeConstraint, TimeSlot, Trip } from './types'

const SLOTS: Record<string, [TimeSlot, string]> = {
  上午:['morning','上午'], 早上:['morning','上午'], 清晨:['morning','上午'],
  中午:['noon','中午'], 午餐:['noon','中午'], 下午:['afternoon','下午'],
  傍晚:['evening','傍晚'], 日落:['evening','傍晚'],
  晚上:['night','夜景/夜间'], 夜景:['night','夜景'], 夜游:['night','夜游']
}

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`

export const formatTimeConstraintBadge = (tc: TimeConstraint) =>
  tc.type === 'hard' && tc.time ? `@${tc.time}` : tc.type === 'soft' ? `@${tc.label || tc.slot || '偏好时段'}` : ''

export function exportTripToMarkdown(trip: Trip): string {
  const out = [`# ${trip.title}`, `> 城市: ${trip.city} | 语法说明: \`- [ ] 地点名 @15:00 或 @夜景 #图标key [起点/终点] | 备注\``, '']
  for (const d of trip.days) {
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
  return out.join('\n')
}

export const getBlankMarkdownTemplate = () =>
  `# 我的城市漫游计划\n> 城市: 成都 | 语法: \`- [ ] 地点名 @15:00 或 @夜景 [起点/终点] | 备注\`\n\n## Day 1 - 2026-12-12 城市初探\n- [ ] 太古里设计酒店 [起点] | 放下行李轻装出发\n- [ ] 人民公园鹤鸣茶社 @上午 | 喝盖碗茶感受慢生活\n- [ ] 宽窄巷子 | 漫步青砖老巷\n- [ ] 蜀风雅韵川剧 @15:00 | 提前 20 分钟检票\n- [ ] 九眼桥 @夜景 | 河岸灯光与微醺夜游\n- [ ] 太古里设计酒店 [终点] | 返回安全屋\n`

export function parseMarkdownToTrip(md: string, fallbackCity = '洛圣都'): Trip {
  let title = '自定义战术行程', city = fallbackCity, day: DayPlan | null = null
  const days: DayPlan[] = []
  const today = () => new Date().toISOString().slice(0, 10)
  const fenced = md.match(/```(?:markdown|md)?\s*\r?\n([\s\S]*?)```/i)
  const raw = fenced ? fenced[1] : md

  for (const line of raw.split(/\r?\n/).map((l) => l.trim())) {
    if (!line) continue
    if (line.startsWith('# ')) { title = line.slice(2).trim(); continue }
    if (line.startsWith('>')) { const m = line.match(/城市[:：]\s*([^|\s]+)/); if (m) city = m[1].trim(); continue }
    if (line.startsWith('## ')) {
      const dm = line.slice(3).trim().match(/Day\s*(\d+)\s*[-—]?\s*(\d{4}-\d{2}-\d{2})?\s*(.*)/i)
      const idx = dm ? Number(dm[1]) : days.length + 1
      day = { id: uid('day'), dayIndex: idx, date: dm?.[2] || today(), title: dm?.[3]?.trim() || `第 ${idx} 天`, waypoints: [] }
      days.push(day)
      continue
    }
    if (!line.startsWith('- ')) continue
    if (!day) { day = { id: uid('day'), dayIndex: 1, date: today(), title: 'Day 1', waypoints: [] }; days.push(day) }

    let body = line.slice(2).trim(), checkedIn = false
    if (/^\[[xX]\]/.test(body)) { checkedIn = true; body = body.slice(3).trim() }
    else if (body.startsWith('[ ]')) body = body.slice(3).trim()

    let note = ''
    const pi = body.indexOf('|')
    if (pi !== -1) { note = body.slice(pi + 1).trim(); body = body.slice(0, pi).trim() }

    let checkedInAt: string | undefined
    body = body.replace(/\(打卡\s*([^)]+)\)/, (_, t) => { checkedInAt = t.trim(); return '' }).trim()

    const n = day.waypoints.length
    const base = resolveCityCenter(city)
    let lng = +(base.lng + n * 0.014 * Math.cos(n * 1.2)).toFixed(5)
    let lat = +(base.lat + n * 0.011 * Math.sin(n * 1.4)).toFixed(5)
    body = body.replace(/\((-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\)/, (_, x, y) => { lng = Number(x); lat = Number(y); return '' }).trim()

    const isStart = /\[起点\]/.test(body), isEnd = /\[终点\]/.test(body)
    body = body.replace(/\[(起点|终点)\]/g, '').trim()

    let iconKey: GtaIconKey | undefined
    body = body.replace(/#([a-z]+)/i, (_, k) => { iconKey = k.toLowerCase() as GtaIconKey; return '' }).trim()

    let tc: TimeConstraint = { type: 'none' }
    body = body.replace(/@([^\s]+)/, (_, tok) => {
      if (/^\d{1,2}:\d{2}$/.test(tok)) tc = { type: 'hard', time: tok, label: tok }
      else { const s = SLOTS[tok]; tc = s ? { type: 'soft', slot: s[0], label: s[1] } : { type: 'soft', slot: 'afternoon', label: tok } }
      return ''
    }).trim()

    const name = body || '未命名坐标点'
    day.waypoints.push({ id: uid('wp'), name, iconKey: iconKey || inferGtaIcon(name, note), lng, lat, note, timeConstraint: tc, checkedIn, checkedInAt, isStart, isEnd })
  }

  return { id: uid('trip'), title, city, createdAt: new Date().toISOString(), days }
}
