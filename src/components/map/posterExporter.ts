import { buildStandaloneSvgString, GTA_ICONS } from '@/assets/gta-icons/icons'
import { formatTimeConstraintBadge } from '@/core/markdownParser'
import { totalRouteDistanceKm } from '@/core/routeOptimizer'
import type { DayPlan, GtaIconKey, Trip } from '@/core/types'

const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
const MONO = '"SF Mono", Menlo, monospace'

const loadSvg = (k: GtaIconKey, ok: boolean) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const url = URL.createObjectURL(new Blob([buildStandaloneSvgString(k, ok, 64)], { type: 'image/svg+xml;charset=utf-8' }))
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); res(img) }
    img.onerror = e => { URL.revokeObjectURL(url); rej(e) }
    img.src = url
  })

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r)
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r)
  c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath()
}

export async function generateMissionPosterDataUrl(opt: {
  trip: Trip; mode: 'single' | 'all'; activeDay: DayPlan; theme: 'dark' | 'light'
}): Promise<string> {
  const { trip, mode, activeDay, theme } = opt
  const dark = theme === 'dark'
  const days = mode === 'single' ? [activeDay] : trip.days
  const pts = days.reduce((s, d) => s + d.waypoints.length, 0)
  const W = 1080, headH = 260, dayH = 96, rowH = 158
  const H = Math.max(mode === 'single' ? 1620 : 1800, headH + 150 + days.length * dayH + Math.max(pts, 3) * rowH + 80)

  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const c = cv.getContext('2d')!

  const g = c.createLinearGradient(0, 0, W, H)
  const stops = dark ? ['#0D1117', '#121824', '#090C11'] : ['#EEF2F6', '#E4EBF2', '#DCE5EE']
  stops.forEach((col, i) => g.addColorStop(i * 0.5, col))
  c.fillStyle = g; c.fillRect(0, 0, W, H)

  c.strokeStyle = dark ? 'rgba(255,255,255,.045)' : 'rgba(15,23,42,.055)'; c.lineWidth = 1.5
  c.beginPath()
  for (let x = 0; x <= W; x += 64) { c.moveTo(x, 0); c.lineTo(x, H) }
  for (let y = 0; y <= H; y += 64) { c.moveTo(0, y); c.lineTo(W, y) }
  c.stroke()

  c.strokeStyle = dark ? 'rgba(148,163,184,.08)' : 'rgba(15,23,42,.08)'; c.lineWidth = 10
  c.beginPath()
  c.moveTo(-40, H * 0.22); c.bezierCurveTo(W * 0.35, H * 0.16, W * 0.65, H * 0.34, W + 40, H * 0.28)
  c.moveTo(-40, H * 0.72); c.bezierCurveTo(W * 0.4, H * 0.62, W * 0.7, H * 0.82, W + 40, H * 0.76)
  c.stroke()

  const fg = dark ? '#F8FAFC' : '#0F172A'
  const fg2 = dark ? 'rgba(248,250,252,.62)' : 'rgba(15,23,42,.62)'
  const glass = dark ? 'rgba(22,27,36,.76)' : 'rgba(255,255,255,.78)'
  const stroke = dark ? 'rgba(255,255,255,.16)' : 'rgba(15,23,42,.12)'

  rr(c, 56, 52, W - 112, 180, 32)
  c.fillStyle = glass; c.fill(); c.strokeStyle = stroke; c.lineWidth = 2; c.stroke()

  const headInnerW = W - 112 - 80
  c.fillStyle = '#A855F7'; c.font = `800 22px ${SANS}`
  c.fillText(`WAYPOINT // MISSION ROUTE MAP · ${trip.city.toUpperCase()}`, 96, 108, headInnerW)
  c.fillStyle = fg; c.font = `800 44px ${SANS}`
  c.fillText(mode === 'single' ? `DAY ${activeDay.dayIndex} · ${activeDay.title}` : trip.title, 96, 166, headInnerW)

  const totalKm = days.reduce((s, d) => s + totalRouteDistanceKm(d.waypoints), 0).toFixed(1)
  const done = days.reduce((s, d) => s + d.waypoints.filter(w => w.checkedIn).length, 0)
  const firstDate = trip.days[0]?.date || ''
  const lastDate = trip.days[trip.days.length - 1]?.date || ''
  const dateLbl =
    mode === 'single'
      ? activeDay.date
      : !lastDate || firstDate === lastDate
        ? firstDate
        : firstDate.slice(0, 4) === lastDate.slice(0, 4)
          ? `${firstDate} ~ ${lastDate.slice(5)}`
          : `${firstDate} ~ ${lastDate}`
  const metaLine = `${dateLbl}  |  ${pts} WAYPOINTS  |  ${totalKm} KM  |  CHECKED ${done}/${pts}`
  let metaSize = 22
  c.fillStyle = fg2
  c.font = `600 ${metaSize}px ${MONO}`
  while (metaSize > 16 && c.measureText(metaLine).width > headInnerW) {
    metaSize -= 1
    c.font = `600 ${metaSize}px ${MONO}`
  }
  c.fillText(metaLine, 96, 208, headInnerW)

  const imgs = new Map<string, HTMLImageElement>()
  await Promise.all(
    days.flatMap(d => d.waypoints).map(async wp => {
      const k = `${wp.iconKey}_${+wp.checkedIn}`
      if (!imgs.has(k)) { try { imgs.set(k, await loadSvg(wp.iconKey, wp.checkedIn)) } catch {} }
    })
  )

  let y = headH + 24
  for (const day of days) {
    rr(c, 56, y, W - 112, 64, 20)
    c.fillStyle = dark ? 'rgba(168,85,247,.16)' : 'rgba(168,85,247,.12)'; c.fill()
    c.strokeStyle = 'rgba(168,85,247,.45)'; c.lineWidth = 2; c.stroke()
    c.fillStyle = dark ? '#E9D5FF' : '#6B21A8'; c.font = `800 26px ${MONO}`
    c.fillText(`DAY 0${day.dayIndex} // ${day.date} · ${day.title}`, 88, y + 41, W - 112 - 220)
    c.textAlign = 'right'; c.fillText(`${totalRouteDistanceKm(day.waypoints)} KM`, W - 88, y + 41); c.textAlign = 'left'
    y += dayH

    const cs = day.waypoints.map((wp, i) => ({ x: i % 2 ? 320 : 220, y: y + i * rowH + 62, wp }))
    if (cs.length > 1) {
      c.save(); c.lineCap = c.lineJoin = 'round'
      c.beginPath(); c.moveTo(cs[0].x, cs[0].y)
      for (let i = 0; i < cs.length - 1; i++) {
        const a = cs[i], b = cs[i + 1], my = (a.y + b.y) / 2
        c.bezierCurveTo(a.x, my, b.x, my, b.x, b.y)
      }
      c.strokeStyle = '#0A0C0F'; c.lineWidth = 18; c.stroke()
      c.strokeStyle = '#A855F7'; c.lineWidth = 10; c.stroke()
      for (let i = 0; i < cs.length - 1; i++) {
        if (cs[i].wp.checkedIn && cs[i + 1].wp.checkedIn) {
          const a = cs[i], b = cs[i + 1], my = (a.y + b.y) / 2
          c.beginPath(); c.moveTo(a.x, a.y); c.bezierCurveTo(a.x, my, b.x, my, b.x, b.y)
          c.strokeStyle = '#34D399'; c.lineWidth = 10; c.stroke()
        }
      }
      c.restore()
    }

    cs.forEach(({ x, y: py, wp }, i) => {
      c.save()
      c.beginPath(); c.arc(x, py, 42, 0, Math.PI * 2)
      c.fillStyle = wp.checkedIn ? (dark ? 'rgba(16,185,129,.22)' : 'rgba(16,185,129,.16)') : (dark ? 'rgba(15,23,42,.85)' : 'rgba(255,255,255,.92)')
      c.fill(); c.lineWidth = 4; c.strokeStyle = wp.checkedIn ? '#34D399' : '#0A0C0F'; c.stroke()
      const im = imgs.get(`${wp.iconKey}_${+wp.checkedIn}`)
      if (im) c.drawImage(im, x - 28, py - 28, 56, 56)
      c.beginPath(); c.arc(x - 32, py - 30, 16, 0, Math.PI * 2); c.fillStyle = '#0A0C0F'; c.fill()
      c.fillStyle = '#FFF'; c.font = `800 18px ${MONO}`; c.textAlign = 'center'
      c.fillText(String(i + 1), x - 32, py - 24)
      c.restore()

      const cx = 408, cw = W - cx - 56, cy = py - 54
      rr(c, cx, cy, cw, 112, 24)
      c.fillStyle = glass; c.fill(); c.strokeStyle = wp.checkedIn ? 'rgba(52,211,153,.55)' : stroke; c.lineWidth = 2; c.stroke()
      c.fillStyle = fg; c.font = `700 30px ${SANS}`; c.fillText(wp.name, cx + 26, cy + 44)

      const meta = [(GTA_ICONS[wp.iconKey] || GTA_ICONS.custom).name, wp.isStart ? '起点' : wp.isEnd ? '终点' : '', formatTimeConstraintBadge(wp.timeConstraint), wp.note].filter(Boolean).join('  ·  ')
      c.fillStyle = fg2; c.font = `500 21px ${SANS}`
      c.fillText(meta.length > 34 ? `${meta.slice(0, 33)}…` : meta, cx + 26, cy + 84)

      if (wp.checkedIn) {
        const sw = 148
        rr(c, cx + cw - sw - 20, cy + 18, sw, 38, 19)
        c.fillStyle = 'rgba(16,185,129,.22)'; c.fill(); c.strokeStyle = '#34D399'; c.lineWidth = 2; c.stroke()
        c.fillStyle = dark ? '#6EE7B7' : '#047857'; c.font = `700 18px ${MONO}`; c.textAlign = 'center'
        c.fillText(`✓ ${wp.checkedInAt || 'DONE'}`, cx + cw - sw / 2 - 20, cy + 43); c.textAlign = 'left'
      }
    })
    y += day.waypoints.length * rowH + 26
  }

  c.fillStyle = fg2; c.font = `600 20px ${MONO}`; c.textAlign = 'center'
  c.fillText('GENERATED BY WAYPOINT · LIQUID GLASS TACTICAL ROUTE PLANNER', W / 2, H - 56)
  return cv.toDataURL('image/png', 1)
}
