import { inferGtaIcon } from '@/assets/gta-icons/icons'
import type { DayPlan, GtaIconKey, TimeConstraint, TimeSlot, Trip, Waypoint } from './types'

const SOFT_SLOT_MAP: Record<string, { slot: TimeSlot; label: string }> = {
  上午: { slot: 'morning', label: '上午' },
  早上: { slot: 'morning', label: '上午' },
  清晨: { slot: 'morning', label: '上午' },
  中午: { slot: 'noon', label: '中午' },
  午餐: { slot: 'noon', label: '中午' },
  下午: { slot: 'afternoon', label: '下午' },
  傍晚: { slot: 'evening', label: '傍晚' },
  日落: { slot: 'evening', label: '傍晚' },
  晚上: { slot: 'night', label: '夜景/夜间' },
  夜景: { slot: 'night', label: '夜景' },
  夜游: { slot: 'night', label: '夜游' }
}

export function formatTimeConstraintBadge(tc: TimeConstraint): string {
  if (tc.type === 'hard' && tc.time) return `@${tc.time}`
  if (tc.type === 'soft') return `@${tc.label || tc.slot || '偏好时段'}`
  return ''
}

export function exportTripToMarkdown(trip: Trip): string {
  const lines: string[] = [
    `# ${trip.title}`,
    `> 城市: ${trip.city} | 语法说明: \`- [ ] 地点名 @15:00 或 @夜景 #图标key [起点/终点] | 备注\``,
    ''
  ]

  for (const day of trip.days) {
    lines.push(`## Day ${day.dayIndex} - ${day.date} ${day.title}`)
    for (const wp of day.waypoints) {
      const box = wp.checkedIn ? '[x]' : '[ ]'
      const timePart = formatTimeConstraintBadge(wp.timeConstraint)
      const rolePart = wp.isStart ? '[起点]' : wp.isEnd ? '[终点]' : ''
      const checkedPart = wp.checkedInAt ? `(打卡 ${wp.checkedInAt})` : ''
      const coordPart = `(${wp.lng.toFixed(4)},${wp.lat.toFixed(4)})`
      const parts = [
        `- ${box} ${wp.name}`,
        timePart,
        `#${wp.iconKey}`,
        rolePart,
        coordPart,
        checkedPart
      ].filter(Boolean)
      const line = wp.note ? `${parts.join(' ')} | ${wp.note}` : parts.join(' ')
      lines.push(line)
    }
    lines.push('')
  }

  return lines.join('\n')
}

export function getBlankMarkdownTemplate(): string {
  return [
    '# 我的城市漫游计划',
    '> 城市: 成都 | 语法: `- [ ] 地点名 @15:00 或 @夜景 [起点/终点] | 备注`',
    '',
    '## Day 1 - 2026-12-12 城市初探',
    '- [ ] 太古里设计酒店 [起点] | 放下行李轻装出发',
    '- [ ] 人民公园鹤鸣茶社 @上午 | 喝盖碗茶感受慢生活',
    '- [ ] 宽窄巷子 | 漫步青砖老巷',
    '- [ ] 蜀风雅韵川剧 @15:00 | 提前 20 分钟检票',
    '- [ ] 九眼桥 @夜景 | 河岸灯光与微醺夜游',
    '- [ ] 太古里设计酒店 [终点] | 返回安全屋',
    ''
  ].join('\n')
}

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`
}

export function parseMarkdownToTrip(markdown: string, fallbackCity = '成都'): Trip {
  const lines = markdown.split(/\r?\n/).map((l) => l.trim())
  let title = '自定义战术行程'
  let city = fallbackCity
  const days: DayPlan[] = []
  let currentDay: DayPlan | null = null

  // Center fallback coordinates (Chengdu) if user writes pure text without coordinates
  let baseLng = 104.0668
  let baseLat = 30.657

  for (const line of lines) {
    if (!line) continue
    if (line.startsWith('# ')) {
      title = line.slice(2).trim()
      continue
    }
    if (line.startsWith('>')) {
      const cm = line.match(/城市[:：]\s*([^|\s]+)/)
      if (cm) city = cm[1].trim()
      continue
    }
    if (line.startsWith('## ')) {
      const raw = line.slice(3).trim()
      const dm = raw.match(/Day\s*(\d+)\s*[-—]?\s*(\d{4}-\d{2}-\d{2})?\s*(.*)/i)
      const dayIndex = dm ? Number(dm[1]) : days.length + 1
      const date = dm?.[2] || new Date().toISOString().slice(0, 10)
      const dayTitle = dm?.[3]?.trim() || `第 ${dayIndex} 天`
      currentDay = {
        id: uid('day'),
        dayIndex,
        date,
        title: dayTitle,
        waypoints: []
      }
      days.push(currentDay)
      continue
    }

    if (line.startsWith('- ')) {
      if (!currentDay) {
        currentDay = {
          id: uid('day'),
          dayIndex: 1,
          date: new Date().toISOString().slice(0, 10),
          title: 'Day 1',
          waypoints: []
        }
        days.push(currentDay)
      }

      let body = line.slice(2).trim()
      let checkedIn = false
      if (body.startsWith('[x]') || body.startsWith('[X]')) {
        checkedIn = true
        body = body.slice(3).trim()
      } else if (body.startsWith('[ ]')) {
        body = body.slice(3).trim()
      }

      let note = ''
      const pipeIdx = body.indexOf('|')
      if (pipeIdx !== -1) {
        note = body.slice(pipeIdx + 1).trim()
        body = body.slice(0, pipeIdx).trim()
      }

      // Extract checkedInAt
      let checkedInAt: string | undefined
      const checkTimeMatch = body.match(/\(打卡\s*([^)]+)\)/)
      if (checkTimeMatch) {
        checkedInAt = checkTimeMatch[1].trim()
        body = body.replace(checkTimeMatch[0], '').trim()
      }

      // Extract coordinates if present
      let lng = baseLng + (currentDay.waypoints.length * 0.014 * Math.cos(currentDay.waypoints.length * 1.2))
      let lat = baseLat + (currentDay.waypoints.length * 0.011 * Math.sin(currentDay.waypoints.length * 1.4))
      const coordMatch = body.match(/\((-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\)/)
      if (coordMatch) {
        lng = Number(coordMatch[1])
        lat = Number(coordMatch[2])
        body = body.replace(coordMatch[0], '').trim()
      }

      // Extract Start / End tags
      const isStart = /\[起点\]/.test(body)
      const isEnd = /\[终点\]/.test(body)
      body = body.replace(/\[起点\]/g, '').replace(/\[终点\]/g, '').trim()

      // Extract icon key (#hotel etc.)
      let explicitIcon: GtaIconKey | undefined
      const iconMatch = body.match(/#([a-z]+)/i)
      if (iconMatch) {
        explicitIcon = iconMatch[1].toLowerCase() as GtaIconKey
        body = body.replace(iconMatch[0], '').trim()
      }

      // Extract @time or @slot
      let timeConstraint: TimeConstraint = { type: 'none' }
      const timeMatch = body.match(/@([^\s]+)/)
      if (timeMatch) {
        const token = timeMatch[1].trim()
        if (/^\d{1,2}:\d{2}$/.test(token)) {
          timeConstraint = { type: 'hard', time: token, label: token }
        } else {
          const soft = SOFT_SLOT_MAP[token]
          if (soft) {
            timeConstraint = { type: 'soft', slot: soft.slot, label: soft.label }
          } else {
            timeConstraint = { type: 'soft', slot: 'afternoon', label: token }
          }
        }
        body = body.replace(timeMatch[0], '').trim()
      }

      const name = body.trim() || '未命名坐标点'
      const wp: Waypoint = {
        id: uid('wp'),
        name,
        iconKey: explicitIcon || inferGtaIcon(name, note),
        lng,
        lat,
        note,
        timeConstraint,
        checkedIn,
        checkedInAt,
        isStart,
        isEnd
      }
      currentDay.waypoints.push(wp)
    }
  }

  return {
    id: uid('trip'),
    title,
    city,
    createdAt: new Date().toISOString(),
    days
  }
}
