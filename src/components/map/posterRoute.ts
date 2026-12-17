import type { DayPlan, Waypoint } from '@/core/types'

type Point = { x: number; y: number }
type Box = Point & { w: number; h: number }
const typeface = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif'
const daylight = ['#c44426','#006469','#7353a4','#996013','#a33263','#2055a0','#386634']
const moonlight = ['#ffae73','#63e5d3','#c0a3ff','#f6db75','#ff94c1','#8ac5ff','#acce73']

export function dayColor(index:number, night:boolean) {
  const palette = night ? moonlight : daylight
  return palette[index] ?? `hsl(${index*137.5},58%,${night ? 73 : 35}%)`
}

// Fit all days in a common north-up projection. Cut the longitude axis in its
// largest empty gap so routes crossing the antimeridian still fit the page.
function project(points: Waypoint[]) {
  if (!points.length) return []
  const sorted = points.map(w=>w.lng).sort((a,b)=>a-b)
  let origin = sorted[0], gap = origin + 360 - sorted[sorted.length-1]
  for (let i=1;i<sorted.length;i++) {
    if (sorted[i]-sorted[i-1] > gap) {
      gap = sorted[i]-sorted[i-1]
      origin = sorted[i]
    }
  }
  const latitude = points.reduce((sum,w)=>sum+w.lat,0)/points.length
  const cos = Math.cos(latitude*Math.PI/180)
  return points.map(w=>({x:(w.lng-origin+(w.lng<origin?360:0))*cos, y:-w.lat}))
}

function fit(points:Point[], box:Box) {
  if (!points.length) return {points:[],scale:0}
  const xs = points.map(p=>p.x), ys = points.map(p=>p.y)
  const left = Math.min(...xs), top = Math.min(...ys)
  const dx = Math.max(...xs)-left, dy = Math.max(...ys)-top
  const scale = 1 / Math.max(dx/box.w,dy/box.h,1e-10)
  return {
    scale:dx || dy ? scale : 0,
    points:points.map(p=>({
      x:box.x + box.w/2 + (p.x-left-dx/2)*scale,
      y:box.y + box.h/2 + (p.y-top-dy/2)*scale
    }))
  }
}

export function projectRoute(points:Waypoint[], size:number) {
  return fit(project(points),{x:0,y:0,w:size,h:size}).points
}

// Only displace the numbers. The underlying route retains every original coordinate.
export function placeNumbers(points: Point[], area:number | Box, spacing=36) {
  const bounds = typeof area === 'number' ? {x:0,y:0,w:area,h:area} : area
  const placed: typeof points = []
  for (const point of points) {
    let best = point, distance = Infinity
    function consider(x:number, y:number) {
      const d = Math.hypot(x-point.x,y-point.y)
      if (d >= distance || placed.some(p => Math.hypot(p.x-x,p.y-y)<spacing)) return
      best = {x,y}
      distance = d
    }
    consider(point.x,point.y)
    if (distance > 0) {
      for (let x=bounds.x; x<=bounds.x+bounds.w; x+=spacing/6) {
        for (let y=bounds.y; y<=bounds.y+bounds.h; y+=spacing/6) consider(x,y)
      }
    }
    placed.push(best)
  }
  return placed
}

export function overviewLayout(days:DayPlan[]) {
  const all = project(days.flatMap(d=>d.waypoints))
  const xs = all.map(p=>p.x), ys = all.map(p=>p.y)
  const wide = all.length>1 && Math.max(...xs)-Math.min(...xs) > 2.25*(Math.max(...ys)-Math.min(...ys))
  const frame = wide ? {x:162,y:354,w:874,h:250} : {x:510,y:190,w:515,h:418}
  const {points,scale} = fit(all,frame)
  let offset = 0
  const routes = days.map(d => {
    const route = points.slice(offset,offset+d.waypoints.length)
    offset += route.length
    return route
  })
  return {routes,wide,scale}
}

// The bands are a graphic echo of the actual paths, not simulated roads or terrain.
function routePrint(c:CanvasRenderingContext2D, paths:Path2D, night:boolean, wide:boolean) {
  const paper = night ? '#0c1628' : '#f6f2e9'
  const colors = night ? ['#1b2d52','#1e3e63','#185472','#166f7d','#288488']
    : ['#f0d2a6','#e6ba8e','#93c6b7','#55a29a','#2f7c80']
  c.fillStyle = colors[4]
  c.fillRect(0,108,1200,590)
  c.lineJoin = c.lineCap = 'round'
  for(let layer=24;layer>=0;layer--) {
    const radius = 16 + layer*14
    c.lineWidth = 2*radius
    c.strokeStyle = night ? '#7ad4c8' : '#256869'
    c.stroke(paths)
    c.lineWidth -= layer%5 === 0 ? 3 : 1.5
    c.strokeStyle = colors[Math.floor(layer/5)]
    c.stroke(paths)
  }
  const fade = wide ? c.createLinearGradient(0,125,0,525) : c.createLinearGradient(255,0,985,0)
  fade.addColorStop(0,paper)
  fade.addColorStop(.48,paper+'b5')
  fade.addColorStop(1,paper+'42')
  c.fillStyle = fade
  c.fillRect(0,108,1200,590)
  if (night) {
    // Subtle celestial astrolabe rings and deterministic starlight in Nocturne mode
    const cx = wide ? 600 : 770, cy = wide ? 470 : 400
    c.save()
    c.strokeStyle = 'rgba(234,216,174,0.14)'
    c.lineWidth = 1.4
    c.setLineDash([4,7])
    c.beginPath(); c.arc(cx, cy, 245, 0, Math.PI*2); c.stroke()
    c.setLineDash([])
    c.strokeStyle = 'rgba(234,216,174,0.1)'
    c.beginPath(); c.arc(cx, cy, 150, 0, Math.PI*2); c.stroke()
    c.fillStyle = 'rgba(234,216,174,0.38)'
    for (let i = 0; i < 18; i++) {
      const sx = 90 + ((i * 193) % 1020)
      const sy = 148 + ((i * 137) % 500)
      c.beginPath(); c.arc(sx, sy, i % 3 === 0 ? 2 : 1.3, 0, Math.PI*2); c.fill()
    }
    c.restore()
  }
  c.fillStyle = night ? 'rgba(234,216,174,0.22)' : 'rgba(22,55,56,0.22)'
  for(let x=60;x<1200;x+=60) for(let y=140;y<697;y+=60) {
    c.fillRect(x-4,y,9,1)
    c.fillRect(x,y-4,1,9)
  }
}

const intersects = (a:Box,b:Box) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y

export function paintOverview(c:CanvasRenderingContext2D, days:DayPlan[], night:boolean) {
  const {routes,wide,scale} = overviewLayout(days)
  const multi = days.length>1
  const ink = night ? '#ead8ae' : '#163738'
  const paper = night ? '#0c1628' : '#f6f2e9'
  const icons = routes.flatMap((route,d) => route.map((p,i)=>({
    ...p, i, d, wp:days[d].waypoints[i], end:i===0 || i===route.length-1
  })))
  if (!icons.length) return
  c.save()
  c.beginPath()
  c.rect(0,108,1200,590)
  c.clip()
  const outlines = new Path2D()
  const paths = routes.map(points=>{
    const path = new Path2D()
    if (points.length) {
      path.moveTo(points[0].x,points[0].y)
      for(const p of points) path.lineTo(p.x,p.y)
      if (points.every(p=>p.x===points[0].x && p.y===points[0].y)) {
        // A lone stop still has a print motif, with no implied travel segment.
        outlines.moveTo(points[0].x,points[0].y)
        outlines.lineTo(points[0].x+.1,points[0].y)
      } else outlines.addPath(path)
    }
    return path
  })
  routePrint(c,outlines,night,wide)
  const avoid:Box[] = wide ? [{x:0,y:108,w:1200,h:224}] : [
    {x:0,y:108,w:480,h:238},
    {x:0,y:552,w:315,h:130}
  ]
  if (multi && !wide) avoid.push({x:40,y:355,w:Math.min(3,days.length)*139+34,h:Math.ceil(days.length/3)*42+32})
  const width = icons.length>40 ? 5 : 9
  const arrows:Point[] = []
  for(const [d,path] of paths.entries()) {
    c.lineWidth = width+7
    c.strokeStyle = paper
    c.stroke(path)
    c.lineWidth = width
    c.strokeStyle = dayColor(d,night)
    c.stroke(path)
    const route = routes[d]
    for(let i=1;i<route.length;i++) {
      const a = route[i-1], b = route[i], dx=b.x-a.x, dy=b.y-a.y
      const length = Math.hypot(dx,dy)
      for(let step=0;step<length;step+=12) {
        avoid.push({x:a.x+dx*step/length-10,y:a.y+dy*step/length-10,w:20,h:20})
      }
      const mid = {x:a.x+dx/2, y:a.y+dy/2}
      if (length<112 || icons.length>35 || arrows.some(p=>Math.hypot(p.x-mid.x,p.y-mid.y)<32)) continue
      arrows.push(mid)
      c.save()
      c.translate(mid.x,mid.y)
      c.rotate(Math.atan2(dy,dx))
      c.lineWidth=4
      c.strokeStyle=paper
      c.stroke(new Path2D('M-6 -7L2 0L-6 7'))
      c.restore()
    }
  }

  // Keep nearby names out of the title, route strokes and previously drawn labels.
  const labels:typeof icons = []
  const radius = multi ? (icons.length>25 ? 7 : 12) : 20
  c.textBaseline='middle'
  c.textAlign='center'
  const bounds = wide ? {x:75,y:365,w:1050,h:280} : {x:516,y:158,w:618,h:484}
  const locations = multi ? icons : placeNumbers(icons,bounds,48)
  for(const [i,p] of locations.entries()) {
    const actual = icons[i]
    if (p.x===actual.x && p.y===actual.y) continue
    c.beginPath(); c.moveTo(actual.x,actual.y); c.lineTo(p.x,p.y)
    c.strokeStyle=ink; c.lineWidth=2; c.stroke()
  }
  for(const [index,wp] of icons.entries()) {
    const p = {...wp,...locations[index]}
    // On multi-day overviews, the individual day diagrams below carry the full numbering.
    const small = multi && labels.some(a=>Math.hypot(a.x-p.x,a.y-p.y)<radius*2+5)
    if (!small) labels.push(p)
    const r = small ? 5 : radius
    avoid.push({x:p.x-r-6,y:p.y-r-6,w:r*2+12,h:r*2+12})
    c.fillStyle = dayColor(p.d,night)
    c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2)
    c.lineWidth=4; c.strokeStyle=paper; c.stroke()
    c.fill()
    if (!multi) {
      c.font='700 23px '+typeface
      c.fillStyle=paper
      c.fillText(String(p.i+1),p.x,p.y+1)
    } else if (!p.end && !small) {
      c.beginPath();c.arc(p.x,p.y,radius*.53,0,2*Math.PI)
      c.fillStyle=paper;c.fill()
    }
  }

  c.textAlign='left'
  c.font='600 24px '+typeface
  let printed = 0
  labels.sort((a,b) => Number(b.end)-Number(a.end) || b.wp.name.length-a.wp.name.length)
  for(const p of labels) {
    if(printed>=8) break
    const raw = p.wp.name.split(/[(（]| & /)[0].trim() || p.wp.name
    const chars = Array.from(raw)
    const name = chars.length>10 ? chars.slice(0,9).join('')+'…' : raw
    const w = c.measureText(name).width+14, h=38, gap=radius+10
    const offsets = [[gap,-h/2],[-w-gap,-h/2],[-w/2,-h-gap],[-w/2,gap],
      [gap,-h-gap/2],[-w-gap,-h-gap/2],[gap,gap/2],[-w-gap,gap/2],[-w*.25,-h-gap],[-w*.75,-h-gap],[-w-gap-24,-h/2],[gap+24,-h/2]]
    for(const [dx,dy] of offsets) {
      const box={x:p.x+dx,y:p.y+dy,w,h}
      if(box.x<36 || box.x+w>1164 || box.y<122 || box.y+h>684 || avoid.some(b=>intersects(box,b))) continue
      avoid.push(box)
      c.lineJoin='round'
      c.strokeStyle=paper;c.lineWidth=8
      c.strokeText(name,box.x+7,box.y+h/2)
      c.fillStyle=ink;c.fillText(name,box.x+7,box.y+h/2)
      printed++
      break
    }
  }
  c.restore()
  return {scale,wide}
}
