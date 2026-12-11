import { buildStandaloneSvgString, GTA_ICONS } from '@/assets/gta-icons/icons'
import { formatTimeConstraintBadge } from '@/core/markdownParser'
import { totalRouteDistanceKm } from '@/core/routeOptimizer'
import type { DayPlan, GtaIconKey, RegionStop, Trip, Waypoint } from '@/core/types'

const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
const MONO = '"SF Mono", Menlo, monospace'
const DAY_COLORS = ['#A855F7', '#38BDF8', '#34D399', '#FBBF24', '#FB7185', '#818CF8', '#2DD4BF']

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

function traceSmooth(c: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  if (pts.length < 2) return
  c.beginPath()
  c.moveTo(pts[0].x, pts[0].y)
  if (pts.length === 2) { c.lineTo(pts[1].x, pts[1].y); return }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    c.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
  }
  c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
}

function pickScaleBar(pxPerDeg: number): { km: number; px: number; label: string } {
  const pxPerKm = pxPerDeg / 111.32
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]
  for (const km of steps) {
    const px = km * pxPerKm
    if (px >= 56 && px <= 150) return { km, px, label: km < 1 ? `${km * 1000} m` : `${km} km` }
  }
  const km = pxPerKm > 0 ? Math.max(0.1, +(90 / pxPerKm).toFixed(1)) : 1
  return { km, px: 90, label: `${km} km` }
}

function drawRouteThumbnail(
  c: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  days: DayPlan[],
  city: string,
  totalKm: string,
  dark: boolean
) {
  const allWps: Waypoint[] = days.flatMap(d => d.waypoints)
  const { x, y, w, h } = box

  c.save()
  rr(c, x, y, w, h, 30)
  const bg = c.createLinearGradient(x, y, x + w, y + h)
  if (dark) { bg.addColorStop(0, '#0B101B'); bg.addColorStop(0.55, '#111827'); bg.addColorStop(1, '#090D16') }
  else { bg.addColorStop(0, '#F8FAFC'); bg.addColorStop(0.55, '#EEF2F7'); bg.addColorStop(1, '#E2E8F0') }
  c.fillStyle = bg; c.fill()
  c.clip()

  // Subtle ambient glow & GPS grid
  const rad = c.createRadialGradient(x + w * 0.5, y + h * 0.48, 20, x + w * 0.5, y + h * 0.48, w * 0.55)
  rad.addColorStop(0, dark ? 'rgba(168,85,247,.18)' : 'rgba(168,85,247,.11)')
  rad.addColorStop(0.6, dark ? 'rgba(56,189,248,.06)' : 'rgba(56,189,248,.04)')
  rad.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = rad; c.fillRect(x, y, w, h)

  c.strokeStyle = dark ? 'rgba(148,163,184,.07)' : 'rgba(15,23,42,.06)'
  c.lineWidth = 1
  c.beginPath()
  for (let gx = x + 48; gx < x + w; gx += 48) { c.moveTo(gx, y); c.lineTo(gx, y + h) }
  for (let gy = y + 48; gy < y + h; gy += 48) { c.moveTo(x, gy); c.lineTo(x + w, gy) }
  c.stroke()

  // Subtle decorative topographic rings
  c.strokeStyle = dark ? 'rgba(148,163,184,.06)' : 'rgba(15,23,42,.05)'
  c.lineWidth = 1.5
  for (const r of [110, 195, 285]) {
    c.beginPath(); c.arc(x + w * 0.5, y + h * 0.5, r, 0, Math.PI * 2); c.stroke()
  }

  if (!allWps.length) {
    c.fillStyle = dark ? 'rgba(248,250,252,.45)' : 'rgba(15,23,42,.45)'
    c.font = `600 24px ${SANS}`; c.textAlign = 'center'
    c.fillText('暂无路线坐标，添加地点后自动生成轨迹图', x + w / 2, y + h / 2 + 8)
    c.textAlign = 'left'
  } else {
    const lngs = allWps.map(p => p.lng), lats = allWps.map(p => p.lat)
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs)
    const minLat = Math.min(...lats), maxLat = Math.max(...lats)
    const cLng = (minLng + maxLng) / 2, cLat = (minLat + maxLat) / 2
    const cosLat = Math.cos((cLat * Math.PI) / 180)
    const spanX = Math.max((maxLng - minLng) * cosLat, 0.008)
    const spanY = Math.max(maxLat - minLat, 0.006)
    const padX = 112, padTop = 94, padBottom = 104
    const innerW = w - padX * 2, innerH = h - padTop - padBottom
    const pxPerDeg = Math.min(innerW / spanX, innerH / spanY)
    const ox = x + w / 2, oy = y + padTop + innerH / 2
    const proj = (wp: Waypoint) => ({
      x: ox + (wp.lng - cLng) * cosLat * pxPerDeg,
      y: oy - (wp.lat - cLat) * pxPerDeg,
      wp
    })

    const multiDay = days.length > 1
    const placedLabels: { x: number; y: number; w: number; h: number }[] = []

    // Draw each day's GPS track
    days.forEach((day, dIdx) => {
      const pts = day.waypoints.map(proj)
      if (!pts.length) return
      const col = multiDay ? DAY_COLORS[dIdx % DAY_COLORS.length] : '#A855F7'

      if (pts.length > 1) {
        c.save(); c.lineCap = c.lineJoin = 'round'
        // Outer neon glow
        traceSmooth(c, pts)
        c.shadowColor = col; c.shadowBlur = 26
        c.strokeStyle = dark ? 'rgba(168,85,247,.34)' : 'rgba(124,58,237,.22)'
        c.lineWidth = 22; c.stroke()
        c.shadowBlur = 0

        // Dark contrast halo
        c.strokeStyle = dark ? 'rgba(8,11,18,.9)' : 'rgba(255,255,255,.92)'
        c.lineWidth = 14; c.stroke()

        // Main running-app gradient stroke
        const grad = c.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y)
        if (multiDay) {
          grad.addColorStop(0, col); grad.addColorStop(1, col)
        } else {
          grad.addColorStop(0, '#34D399')
          grad.addColorStop(0.5, '#A855F7')
          grad.addColorStop(1, '#38BDF8')
        }
        c.strokeStyle = grad; c.lineWidth = 8; c.stroke()

        // Inner bright highlight core
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.stroke()
        c.restore()
      }

      // Draw waypoint dots & non-overlapping labels
      pts.forEach((pt, idx) => {
        const isFirst = idx === 0, isLast = idx === pts.length - 1 && pts.length > 1
        const dotColor = isFirst ? '#10B981' : isLast ? '#FB7185' : col

        c.save()
        if (isFirst || isLast) {
          c.beginPath(); c.arc(pt.x, pt.y, 24, 0, Math.PI * 2)
          c.fillStyle = isFirst ? 'rgba(16,185,129,.22)' : 'rgba(251,113,133,.22)'; c.fill()
        }
        c.beginPath(); c.arc(pt.x, pt.y, isFirst || isLast ? 15 : 12.5, 0, Math.PI * 2)
        c.fillStyle = dotColor; c.fill()
        c.lineWidth = 3; c.strokeStyle = dark ? '#0B101B' : '#FFFFFF'; c.stroke()

        c.fillStyle = '#FFFFFF'; c.font = `800 ${isFirst || isLast ? 14 : 13}px ${MONO}`; c.textAlign = 'center'
        c.fillText(String(idx + 1), pt.x, pt.y + 5)
        c.restore()

        // Smart compact label pill (prioritize start/end, skip overlaps)
        const shortName = pt.wp.name.length > 8 ? `${pt.wp.name.slice(0, 7)}…` : pt.wp.name
        c.font = `700 17px ${SANS}`
        const lw = Math.ceil(c.measureText(shortName).width) + 22, lh = 28
        const candidates = [
          { lx: pt.x - lw / 2, ly: pt.y - 44 },
          { lx: pt.x - lw / 2, ly: pt.y + 20 },
          { lx: pt.x + 20, ly: pt.y - lh / 2 },
          { lx: pt.x - lw - 20, ly: pt.y - lh / 2 }
        ]
        for (const cand of candidates) {
          const lx = Math.max(x + 24, Math.min(x + w - lw - 24, cand.lx))
          const ly = Math.max(y + 62, Math.min(y + h - lh - 68, cand.ly))
          const overlaps = placedLabels.some(b => !(lx + lw + 6 < b.x || lx > b.x + b.w + 6 || ly + lh + 4 < b.y || ly > b.y + b.h + 4))
          if (!overlaps) {
            placedLabels.push({ x: lx, y: ly, w: lw, h: lh })
            rr(c, lx, ly, lw, lh, 14)
            c.fillStyle = dark ? 'rgba(11,16,27,.82)' : 'rgba(255,255,255,.9)'; c.fill()
            c.strokeStyle = dark ? 'rgba(255,255,255,.16)' : 'rgba(15,23,42,.12)'; c.lineWidth = 1.2; c.stroke()
            c.fillStyle = dark ? '#F8FAFC' : '#0F172A'; c.textAlign = 'center'
            c.fillText(shortName, lx + lw / 2, ly + 19.5)
            c.textAlign = 'left'
            break
          }
        }
      })
    })

    // Bottom-left scale bar & north indicator
    const sb = pickScaleBar(pxPerDeg)
    const sbx = x + 32, sby = y + h - 34
    c.save()
    c.strokeStyle = dark ? 'rgba(248,250,252,.55)' : 'rgba(15,23,42,.5)'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(sbx, sby - 6); c.lineTo(sbx, sby); c.lineTo(sbx + sb.px, sby); c.lineTo(sbx + sb.px, sby - 6)
    c.stroke()
    c.fillStyle = dark ? 'rgba(248,250,252,.65)' : 'rgba(15,23,42,.62)'
    c.font = `700 15px ${MONO}`; c.fillText(sb.label, sbx + sb.px + 10, sby + 2)
    c.restore()
  }

  // Top-left city & track badge (or day color legend in multi-day mode)
  rr(c, x + 26, y + 22, 168, 36, 18)
  c.fillStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(15,23,42,.07)'; c.fill()
  c.fillStyle = '#34D399'; c.beginPath(); c.arc(x + 46, y + 40, 5, 0, Math.PI * 2); c.fill()
  c.fillStyle = dark ? '#F8FAFC' : '#0F172A'; c.font = `700 17px ${SANS}`
  c.fillText(`${city} · 路线轨迹`, x + 60, y + 46, 122)

  if (days.length > 1) {
    let lx = x + 206
    c.font = `700 15px ${MONO}`
    days.slice(0, 5).forEach((d, i) => {
      const col = DAY_COLORS[i % DAY_COLORS.length]
      c.fillStyle = col; c.beginPath(); c.arc(lx + 6, y + 40, 5, 0, Math.PI * 2); c.fill()
      c.fillStyle = dark ? 'rgba(248,250,252,.78)' : 'rgba(15,23,42,.74)'
      c.fillText(`D${d.dayIndex}`, lx + 17, y + 45)
      lx += 54
    })
  }

  // Top-right compass N
  c.fillStyle = dark ? 'rgba(248,250,252,.45)' : 'rgba(15,23,42,.42)'
  c.font = `800 16px ${MONO}`; c.textAlign = 'right'
  c.fillText('N ▲', x + w - 28, y + 45)

  // Bottom-right running-app style big distance stat
  c.textAlign = 'right'
  c.fillStyle = dark ? '#F8FAFC' : '#0F172A'; c.font = `900 44px ${MONO}`
  c.fillText(totalKm, x + w - 88, y + h - 26)
  c.fillStyle = '#A855F7'; c.font = `800 20px ${MONO}`
  c.fillText('KM', x + w - 30, y + h - 28)
  c.textAlign = 'left'

  c.restore()

  // Crisp outer border on top of clipped thumbnail
  rr(c, x, y, w, h, 30)
  c.strokeStyle = dark ? 'rgba(192,132,252,.32)' : 'rgba(124,58,237,.22)'
  c.lineWidth = 2; c.stroke()
}

export async function generateMissionPosterDataUrl(opt: {
  trip: Trip; stop: RegionStop; mode: 'single' | 'all'; activeDay: DayPlan; theme: 'dark' | 'light'
}): Promise<string> {
  const { trip, stop, mode, activeDay, theme } = opt
  const dark = theme === 'dark'
  const days = mode === 'single' ? [activeDay] : stop.days
  const pts = days.reduce((s, d) => s + d.waypoints.length, 0)
  const W = 1080, headH = 248, thumbH = 480, dayH = 92, rowH = 152
  const H = Math.max(mode === 'single' ? 1740 : 1920, headH + thumbH + 170 + days.length * dayH + Math.max(pts, 2) * rowH + 80)

  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const c = cv.getContext('2d')!

  const g = c.createLinearGradient(0, 0, W, H)
  const stops = dark ? ['#0D1117', '#121824', '#090C11'] : ['#EEF2F6', '#E4EBF2', '#DCE5EE']
  stops.forEach((col, i) => g.addColorStop(i * 0.5, col))
  c.fillStyle = g; c.fillRect(0, 0, W, H)

  c.strokeStyle = dark ? 'rgba(255,255,255,.04)' : 'rgba(15,23,42,.05)'; c.lineWidth = 1.5
  c.beginPath()
  for (let x = 0; x <= W; x += 64) { c.moveTo(x, 0); c.lineTo(x, H) }
  for (let y = 0; y <= H; y += 64) { c.moveTo(0, y); c.lineTo(W, y) }
  c.stroke()

  const fg = dark ? '#F8FAFC' : '#0F172A'
  const fg2 = dark ? 'rgba(248,250,252,.62)' : 'rgba(15,23,42,.62)'
  const glass = dark ? 'rgba(22,27,36,.76)' : 'rgba(255,255,255,.78)'
  const stroke = dark ? 'rgba(255,255,255,.16)' : 'rgba(15,23,42,.12)'

  // Header card
  rr(c, 56, 48, W - 112, 174, 30)
  c.fillStyle = glass; c.fill(); c.strokeStyle = stroke; c.lineWidth = 2; c.stroke()

  const headInnerW = W - 112 - 80
  c.fillStyle = '#A855F7'; c.font = `800 21px ${SANS}`
  c.fillText(`WAYPOINT · ${stop.name}${stop.scope === 'province' ? ' (省级)' : ''}`, 96, 100, headInnerW)
  c.fillStyle = fg; c.font = `800 42px ${SANS}`
  c.fillText(mode === 'single' ? `Day ${activeDay.dayIndex} · ${activeDay.title}` : (stop.title || `${stop.name}行程`), 96, 156, headInnerW)

  const totalKm = days.reduce((s, d) => s + totalRouteDistanceKm(d.waypoints), 0).toFixed(1)
  const done = days.reduce((s, d) => s + d.waypoints.filter(w => w.checkedIn).length, 0)
  const firstDate = stop.days[0]?.date || ''
  const lastDate = stop.days[stop.days.length - 1]?.date || ''
  const dateLbl =
    mode === 'single'
      ? activeDay.date
      : !lastDate || firstDate === lastDate
        ? firstDate
        : firstDate.slice(0, 4) === lastDate.slice(0, 4)
          ? `${firstDate} ~ ${lastDate.slice(5)}`
          : `${firstDate} ~ ${lastDate}`
  const metaLine = `${dateLbl}  ·  ${pts} 个地点  ·  ${totalKm} km  ·  已打卡 ${done}/${pts}`
  let metaSize = 22
  c.fillStyle = fg2
  c.font = `600 ${metaSize}px ${SANS}`
  while (metaSize > 16 && c.measureText(metaLine).width > headInnerW) {
    metaSize -= 1
    c.font = `600 ${metaSize}px ${SANS}`
  }
  c.fillText(metaLine, 96, 198, headInnerW)

  // Running-app style GPS route thumbnail
  drawRouteThumbnail(c, { x: 56, y: headH, w: W - 112, h: thumbH }, days, stop.name, totalKm, dark)

  const imgs = new Map<string, HTMLImageElement>()
  await Promise.all(
    days.flatMap(d => d.waypoints).map(async wp => {
      const k = `${wp.iconKey}_${+wp.checkedIn}`
      if (!imgs.has(k)) { try { imgs.set(k, await loadSvg(wp.iconKey, wp.checkedIn)) } catch {} }
    })
  )

  let y = headH + thumbH + 34
  for (const day of days) {
    rr(c, 56, y, W - 112, 60, 20)
    c.fillStyle = dark ? 'rgba(168,85,247,.16)' : 'rgba(168,85,247,.12)'; c.fill()
    c.strokeStyle = 'rgba(168,85,247,.45)'; c.lineWidth = 2; c.stroke()
    c.fillStyle = dark ? '#E9D5FF' : '#6B21A8'; c.font = `800 25px ${SANS}`
    c.fillText(`Day ${day.dayIndex} · ${day.date} · ${day.title}`, 86, y + 39, W - 112 - 210)
    c.textAlign = 'right'; c.font = `800 24px ${MONO}`; c.fillText(`${totalRouteDistanceKm(day.waypoints)} km`, W - 86, y + 39); c.textAlign = 'left'
    y += dayH

    const cs = day.waypoints.map((wp, i) => ({ x: i % 2 ? 270 : 190, y: y + i * rowH + 60, wp }))
    if (cs.length > 1) {
      c.save(); c.lineCap = c.lineJoin = 'round'
      c.beginPath(); c.moveTo(cs[0].x, cs[0].y)
      for (let i = 0; i < cs.length - 1; i++) {
        const a = cs[i], b = cs[i + 1], my = (a.y + b.y) / 2
        c.bezierCurveTo(a.x, my, b.x, my, b.x, b.y)
      }
      c.strokeStyle = '#0A0C0F'; c.lineWidth = 16; c.stroke()
      c.strokeStyle = '#A855F7'; c.lineWidth = 9; c.stroke()
      for (let i = 0; i < cs.length - 1; i++) {
        if (cs[i].wp.checkedIn && cs[i + 1].wp.checkedIn) {
          const a = cs[i], b = cs[i + 1], my = (a.y + b.y) / 2
          c.beginPath(); c.moveTo(a.x, a.y); c.bezierCurveTo(a.x, my, b.x, my, b.x, b.y)
          c.strokeStyle = '#34D399'; c.lineWidth = 9; c.stroke()
        }
      }
      c.restore()
    }

    cs.forEach(({ x, y: py, wp }, i) => {
      c.save()
      c.beginPath(); c.arc(x, py, 40, 0, Math.PI * 2)
      c.fillStyle = wp.checkedIn ? (dark ? 'rgba(16,185,129,.22)' : 'rgba(16,185,129,.16)') : (dark ? 'rgba(15,23,42,.85)' : 'rgba(255,255,255,.92)')
      c.fill(); c.lineWidth = 4; c.strokeStyle = wp.checkedIn ? '#34D399' : '#0A0C0F'; c.stroke()
      const im = imgs.get(`${wp.iconKey}_${+wp.checkedIn}`)
      if (im) c.drawImage(im, x - 26, py - 26, 52, 52)
      c.beginPath(); c.arc(x - 30, py - 28, 15, 0, Math.PI * 2); c.fillStyle = '#0A0C0F'; c.fill()
      c.fillStyle = '#FFF'; c.font = `800 17px ${MONO}`; c.textAlign = 'center'
      c.fillText(String(i + 1), x - 30, py - 22)
      c.restore()

      const cx = 360, cw = W - cx - 56, cy = py - 52
      rr(c, cx, cy, cw, 108, 24)
      c.fillStyle = glass; c.fill(); c.strokeStyle = wp.checkedIn ? 'rgba(52,211,153,.55)' : stroke; c.lineWidth = 2; c.stroke()
      c.fillStyle = fg; c.font = `700 29px ${SANS}`; c.fillText(wp.name, cx + 26, cy + 43, cw - (wp.checkedIn ? 186 : 48))

      const meta = [(GTA_ICONS[wp.iconKey] || GTA_ICONS.custom).name, wp.isStart ? '起点' : wp.isEnd ? '终点' : '', formatTimeConstraintBadge(wp.timeConstraint), wp.note].filter(Boolean).join('  ·  ')
      c.fillStyle = fg2; c.font = `500 20px ${SANS}`
      c.fillText(meta.length > 36 ? `${meta.slice(0, 35)}…` : meta, cx + 26, cy + 82, cw - 48)

      if (wp.checkedIn) {
        const sw = 144
        rr(c, cx + cw - sw - 18, cy + 16, sw, 36, 18)
        c.fillStyle = 'rgba(16,185,129,.22)'; c.fill(); c.strokeStyle = '#34D399'; c.lineWidth = 2; c.stroke()
        c.fillStyle = dark ? '#6EE7B7' : '#047857'; c.font = `700 17px ${MONO}`; c.textAlign = 'center'
        c.fillText(`✓ ${wp.checkedInAt || '已打卡'}`, cx + cw - sw / 2 - 18, cy + 40); c.textAlign = 'left'
      }
    })
    y += day.waypoints.length * rowH + 24
  }

  c.fillStyle = fg2; c.font = `600 19px ${MONO}`; c.textAlign = 'center'
  c.fillText('GENERATED BY WAYPOINT · ROUTE POSTER', W / 2, H - 48)
  return cv.toDataURL('image/png', 1)
}
