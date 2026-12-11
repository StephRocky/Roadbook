import { buildStandaloneSvgString, GTA_ICONS } from '@/assets/gta-icons/icons'
import { formatTimeConstraintBadge } from '@/core/markdownParser'
import { totalRouteDistanceKm } from '@/core/routeOptimizer'
import type { DayPlan, GtaIconKey, Trip, Waypoint } from '@/core/types'

function loadSvgImage(iconKey: GtaIconKey, checked: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const svg = buildStandaloneSvgString(iconKey, checked, 64)
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawTacticalGridBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  dark: boolean
) {
  const grad = ctx.createLinearGradient(0, 0, W, H)
  if (dark) {
    grad.addColorStop(0, '#0D1117')
    grad.addColorStop(0.5, '#121824')
    grad.addColorStop(1, '#090C11')
  } else {
    grad.addColorStop(0, '#EEF2F6')
    grad.addColorStop(0.5, '#E4EBF2')
    grad.addColorStop(1, '#DCE5EE')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Tactical radar grid
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.055)'
  ctx.lineWidth = 1.5
  const step = 64
  for (let x = 0; x <= W; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = 0; y <= H; y += step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }

  // Stylized road arteries
  ctx.strokeStyle = dark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.08)'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(-40, H * 0.22)
  ctx.bezierCurveTo(W * 0.35, H * 0.16, W * 0.65, H * 0.34, W + 40, H * 0.28)
  ctx.moveTo(-40, H * 0.72)
  ctx.bezierCurveTo(W * 0.4, H * 0.62, W * 0.7, H * 0.82, W + 40, H * 0.76)
  ctx.stroke()
}

export async function generateMissionPosterDataUrl(options: {
  trip: Trip
  mode: 'single' | 'all'
  activeDay: DayPlan
  theme: 'dark' | 'light'
}): Promise<string> {
  const { trip, mode, activeDay, theme } = options
  const dark = theme === 'dark'
  const daysToRender = mode === 'single' ? [activeDay] : trip.days
  const totalPoints = daysToRender.reduce((acc, d) => acc + d.waypoints.length, 0)

  const W = 1080
  const headerH = 260
  const footerH = 150
  const dayHeaderH = 96
  const rowH = 158
  const computedH =
    headerH +
    footerH +
    daysToRender.length * dayHeaderH +
    Math.max(totalPoints, 3) * rowH +
    80
  const H = mode === 'single' ? Math.max(1620, computedH) : Math.max(1800, computedH)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  drawTacticalGridBackground(ctx, W, H, dark)

  const textPrimary = dark ? '#F8FAFC' : '#0F172A'
  const textSecondary = dark ? 'rgba(248,250,252,0.62)' : 'rgba(15,23,42,0.62)'
  const glassFill = dark ? 'rgba(22, 27, 36, 0.76)' : 'rgba(255, 255, 255, 0.78)'
  const glassStroke = dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.12)'

  // Top Header Glass Card
  drawRoundedRect(ctx, 56, 52, W - 112, 180, 32)
  ctx.fillStyle = glassFill
  ctx.fill()
  ctx.strokeStyle = glassStroke
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#A855F7'
  ctx.font = '800 22px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(`WAYPOINT // MISSION ROUTE MAP · ${trip.city.toUpperCase()}`, 96, 108)

  ctx.fillStyle = textPrimary
  ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  const headline = mode === 'single' ? `DAY ${activeDay.dayIndex} · ${activeDay.title}` : trip.title
  ctx.fillText(headline, 96, 166)

  const totalKm = daysToRender
    .reduce((sum, d) => sum + totalRouteDistanceKm(d.waypoints), 0)
    .toFixed(1)
  const doneCount = daysToRender.reduce(
    (sum, d) => sum + d.waypoints.filter((w) => w.checkedIn).length,
    0
  )

  ctx.fillStyle = textSecondary
  ctx.font = '600 24px "SF Mono", Menlo, monospace'
  const dateLabel =
    mode === 'single'
      ? activeDay.date
      : `${trip.days[0]?.date || ''} ~ ${trip.days[trip.days.length - 1]?.date || ''}`
  ctx.fillText(
    `${dateLabel}   |   ${totalPoints} WAYPOINTS   |   ${totalKm} KM   |   CHECKED ${doneCount}/${totalPoints}`,
    96,
    208
  )

  // Preload all needed SVG images
  const uniqueKeys = new Map<string, HTMLImageElement>()
  for (const d of daysToRender) {
    for (const wp of d.waypoints) {
      const cacheKey = `${wp.iconKey}_${wp.checkedIn ? 1 : 0}`
      if (!uniqueKeys.has(cacheKey)) {
        try {
          const img = await loadSvgImage(wp.iconKey, wp.checkedIn)
          uniqueKeys.set(cacheKey, img)
        } catch {
          // ignore
        }
      }
    }
  }

  let cursorY = headerH + 24

  for (const day of daysToRender) {
    // Day Section Divider Pill
    drawRoundedRect(ctx, 56, cursorY, W - 112, 64, 20)
    ctx.fillStyle = dark ? 'rgba(168,85,247,0.16)' : 'rgba(168,85,247,0.12)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(168,85,247,0.45)'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = dark ? '#E9D5FF' : '#6B21A8'
    ctx.font = '800 26px "SF Mono", Menlo, sans-serif'
    ctx.fillText(`DAY 0${day.dayIndex} // ${day.date} · ${day.title}`, 88, cursorY + 41)

    const dayKm = totalRouteDistanceKm(day.waypoints)
    ctx.textAlign = 'right'
    ctx.fillText(`${dayKm} KM`, W - 88, cursorY + 41)
    ctx.textAlign = 'left'

    cursorY += dayHeaderH

    // Compute stylized meandering X positions (amusement / tactical S-curve!)
    const coords: { x: number; y: number; wp: Waypoint }[] = day.waypoints.map((wp, idx) => {
      const wave = idx % 2 === 0 ? 220 : 320
      return {
        x: wave,
        y: cursorY + idx * rowH + 62,
        wp
      }
    })

    // Draw GTA GPS purple winding curve connecting waypoints
    if (coords.length > 1) {
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'

      // Outer dark casing
      ctx.beginPath()
      ctx.moveTo(coords[0].x, coords[0].y)
      for (let i = 0; i < coords.length - 1; i++) {
        const curr = coords[i]
        const next = coords[i + 1]
        const midY = (curr.y + next.y) / 2
        ctx.bezierCurveTo(curr.x, midY, next.x, midY, next.x, next.y)
      }
      ctx.strokeStyle = '#0A0C0F'
      ctx.lineWidth = 18
      ctx.stroke()

      // Main GTA GPS purple line
      ctx.strokeStyle = '#A855F7'
      ctx.lineWidth = 10
      ctx.stroke()

      // Highlight completed segments in emerald
      for (let i = 0; i < coords.length - 1; i++) {
        if (coords[i].wp.checkedIn && coords[i + 1].wp.checkedIn) {
          const curr = coords[i]
          const next = coords[i + 1]
          const midY = (curr.y + next.y) / 2
          ctx.beginPath()
          ctx.moveTo(curr.x, curr.y)
          ctx.bezierCurveTo(curr.x, midY, next.x, midY, next.x, next.y)
          ctx.strokeStyle = '#34D399'
          ctx.lineWidth = 10
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    // Draw each waypoint blip + Liquid Glass info card
    for (let i = 0; i < coords.length; i++) {
      const { x, y, wp } = coords[i]
      const spec = GTA_ICONS[wp.iconKey] || GTA_ICONS.custom

      // Blip pedestal
      ctx.save()
      ctx.beginPath()
      ctx.arc(x, y, 42, 0, Math.PI * 2)
      ctx.fillStyle = wp.checkedIn
        ? dark
          ? 'rgba(16, 185, 129, 0.22)'
          : 'rgba(16, 185, 129, 0.16)'
        : dark
        ? 'rgba(15, 23, 42, 0.85)'
        : 'rgba(255, 255, 255, 0.92)'
      ctx.fill()
      ctx.lineWidth = 4
      ctx.strokeStyle = wp.checkedIn ? '#34D399' : '#0A0C0F'
      ctx.stroke()

      const img = uniqueKeys.get(`${wp.iconKey}_${wp.checkedIn ? 1 : 0}`)
      if (img) {
        ctx.drawImage(img, x - 28, y - 28, 56, 56)
      }
      ctx.restore()

      // Sequence number tag
      ctx.save()
      ctx.beginPath()
      ctx.arc(x - 32, y - 30, 16, 0, Math.PI * 2)
      ctx.fillStyle = '#0A0C0F'
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      ctx.font = '800 18px "SF Mono", Menlo, monospace'
      ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), x - 32, y - 24)
      ctx.restore()

      // Info Card on right side
      const cardX = 408
      const cardW = W - cardX - 56
      const cardY = y - 54
      const cardH = 112

      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24)
      ctx.fillStyle = glassFill
      ctx.fill()
      ctx.strokeStyle = wp.checkedIn ? 'rgba(52, 211, 153, 0.55)' : glassStroke
      ctx.lineWidth = 2
      ctx.stroke()

      // Waypoint name
      ctx.fillStyle = textPrimary
      ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
      ctx.fillText(wp.name, cardX + 26, cardY + 44)

      // Metadata tags row
      const badge = formatTimeConstraintBadge(wp.timeConstraint)
      const role = wp.isStart ? '起点' : wp.isEnd ? '终点' : ''
      const metaParts = [spec.name, role, badge, wp.note].filter(Boolean)
      ctx.fillStyle = textSecondary
      ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
      const metaText = metaParts.join('  ·  ')
      ctx.fillText(metaText.length > 34 ? `${metaText.slice(0, 33)}…` : metaText, cardX + 26, cardY + 84)

      // Check-in Stamp
      if (wp.checkedIn) {
        const stampW = 148
        drawRoundedRect(ctx, cardX + cardW - stampW - 20, cardY + 18, stampW, 38, 19)
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)'
        ctx.fill()
        ctx.strokeStyle = '#34D399'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = dark ? '#6EE7B7' : '#047857'
        ctx.font = '700 18px "SF Mono", Menlo, monospace'
        ctx.textAlign = 'center'
        ctx.fillText(`✓ ${wp.checkedInAt || 'DONE'}`, cardX + cardW - stampW / 2 - 20, cardY + 43)
        ctx.textAlign = 'left'
      }
    }

    cursorY += day.waypoints.length * rowH + 26
  }

  // Footer Brand Strip
  ctx.fillStyle = textSecondary
  ctx.font = '600 20px "SF Mono", Menlo, monospace'
  ctx.textAlign = 'center'
  ctx.fillText(
    'GENERATED BY WAYPOINT · LIQUID GLASS × GTA TACTICAL ROUTE PLANNER',
    W / 2,
    H - 56
  )

  return canvas.toDataURL('image/png', 1.0)
}
