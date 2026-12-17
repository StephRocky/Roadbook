import { displayIcon } from '@/assets/gta-icons/icons'
import { haversineKm } from '@/core/geo'
import type { DayPlan, GtaIconKey, RegionStop } from '@/core/types'
import { dayColor, paintOverview, placeNumbers, projectRoute } from './posterRoute'

export interface PosterOptions {
  stop: RegionStop
  days: DayPlan[]
  night: boolean
  postcard?: boolean
  stamps?: boolean
  notes: boolean
  checkins: boolean
}

const width = 1200, margin = 70, right = width - margin
const sans = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif'
const serif = 'Georgia,"Songti SC","Noto Serif CJK SC","Source Han Serif SC",serif'
const mono = '"SF Mono",ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace'
const pad = (n:number) => String(n).padStart(2,'0')
const date = (iso:string) => iso.replace(/-/g,'.')
const km = (n:number) => n.toLocaleString('en-US',{maximumFractionDigits:1})
function formatCoords(days:DayPlan[]) {
  const pts = days.flatMap(d => d.waypoints).filter(w => Number.isFinite(w.lng) && Number.isFinite(w.lat))
  if (!pts.length) return ''
  const lat = pts.reduce((s,w) => s + w.lat, 0) / pts.length
  const lng = pts.reduce((s,w) => s + w.lng, 0) / pts.length
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}  ·  ${Math.abs(lng).toFixed(2)}°${lng >= 0 ? 'E' : 'W'}`
}

export function posterStats(days:DayPlan[]) {
  const points = days.flatMap(d => d.waypoints)
  const segments = days.map(({waypoints}) =>
    waypoints.slice(1).map((point, i) => haversineKm(waypoints[i], point)))
  const dayKm = segments.map(distances => distances.reduce((sum, n) => sum+n, 0))
  return {
    count: points.length,
    checked: points.filter(w => w.checkedIn).length,
    scheduled: points.filter(w => w.timeConstraint.type !== 'none').length,
    longest: Math.max(0, ...segments.flat()),
    segments,
    dayKm,
    total: dayKm.reduce((sum, n) => sum+n, 0)
  }
}

async function iconImage(key:GtaIconKey, color:string, stamps:boolean) {
  const body = displayIcon(key, stamps).svgBody
    .replace(/stroke="#0A0C0F"/g,'stroke="none"')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44" width="88" height="88" style="color:${color}">${body}</svg>`
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  try { await image.decode(); return image } catch { return null }
}

// Draw the illustrated letterhead above the route, outside its label collision bounds.
function coastLetterhead(c: CanvasRenderingContext2D) {
  c.save()
  c.fillStyle='#193f46'
  c.fillRect(0,0,width,160)
  c.fillStyle='#ffe4bd'
  c.font='600 45px '+serif
  c.fillText('海 岸 邮 笺',margin,74)
  c.font='550 20px '+sans
  c.fillText('R O A D B O O K    /    A I R   M A I L',margin,120)
  c.translate(960,16)
  c.fillRect(0,0,170,126)
  c.fillStyle='#ef8051'
  c.beginPath(); c.arc(104,54,35,0,2*Math.PI); c.fill()
  c.fillStyle='#43767a'
  c.fill(new Path2D('M7 79L48 42 109 88 163 59V119H7Z'))
  c.fillStyle='#193f46'
  c.fill(new Path2D('M7 89Q44 75 89 91T163 85V119H7Z'))
  c.strokeStyle='#193f46'; c.lineWidth=5; c.setLineDash([7,4]); c.strokeRect(0,0,170,126)
  c.strokeStyle='#ffdbab'; c.lineWidth=2; c.setLineDash([])
  for(let i=0; i<4; i++) {
    c.beginPath(); c.moveTo(-237,43+i*14)
    c.bezierCurveTo(-160,0+i*14,-143,86+i*14,-60,43+i*14); c.stroke()
  }
  c.beginPath(); c.arc(-45,63,49,0,Math.PI*2); c.stroke()
  c.restore()
}

export async function renderPoster({stop,days,night,notes,checkins,postcard=false,stamps=false}:PosterOptions) {
  const paper = night ? '#0c1628' : '#f6f2e9'
  const ink = night ? '#ead8ae' : '#163738'
  const muted = night ? '#9eb2cc' : '#526864'
  const rule = night ? '#2a3c59' : '#d5d2c5'
  const accent = night ? '#ffc791' : '#bf4829'
  const done = night ? '#6ee7b7' : '#0f766e'
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法创建海报画布')
  const c = ctx
  const stats = posterStats(days)
  const keys = new Set(days.flatMap(d => d.waypoints.map(w => w.iconKey)))
  const icons = new Map(await Promise.all([...keys].map(async k => [k,await iconImage(k,muted,stamps)] as const)))
  const font = (px:number,weight:number,family = sans) => { c.font = weight+' '+px+'px '+family }

  function text(value:string,x:number,y:number,px:number,weight=500,color=ink,family=sans,align:CanvasTextAlign='left') {
    font(px,weight,family)
    c.textAlign = align
    c.fillStyle = color
    c.fillText(value,x,y)
  }
  function line(x:number,y:number,x2:number,y2:number,color=rule,thickness=1.5) {
    c.strokeStyle = color; c.lineWidth = thickness
    c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2); c.stroke()
  }
  function lines(value:string,max:number,px:number,weight:number) {
    font(px,weight)
    const out:string[] = []
    let row = ''
    for(const ch of value.trim()){
      if(row && c.measureText(row+ch).width>max){out.push(row); row=''}
      row+=ch
    }
    if(row) out.push(row)
    // Balance the last two lines when wrapping would leave an orphan character.
    const end = out.length-1
    if (end>0 && Array.from(out[end]).length<4) {
      const chars = Array.from(out[end-1]+out[end])
      const split = Math.ceil(chars.length/2)
      const tail = chars.slice(split).join('')
      if (c.measureText(tail).width<=max) {
        out[end-1] = chars.slice(0,split).join('')
        out[end] = tail
      }
    }
    return out
  }
  const column = 383, nameX = column + 106
  const chapters = days.map(day => {
    const heading = lines(day.title,738,43,650)
    const rows = day.waypoints.map(w => {
      const checked = checkins && w.checkedIn
      const time = checked ? '✓ '+(w.checkedInAt || '打卡') : w.timeConstraint.label
      font(26,600)
      const timeWidth = time ? c.measureText(time).width + 24 : 0
      const name = lines(w.name,right-nameX-timeWidth,32,600)
      const note = notes && w.note ? lines(w.note,638,26,400) : []
      if(note.length>2) note[1] = Array.from(note[1]).slice(0,-1).join('')+'…'
      const info = note.slice(0,2)
      return {w,name,info,checked,time,height:46+name.length*44+info.length*36}
    })
    const diagramHeight = days.length>1 ? 505 : 215+stats.segments[0].length*46
    const rowHeight = rows.length ? rows.reduce((sum,r)=>sum+r.height,0) : 64
    const height = Math.max(rows.length>1 ? diagramHeight : 0, 91+heading.length*57+rowHeight)
    return {day,heading,rows,height}
  })
  const bodyTop = stats.count ? 898 : 560
  const letterHeight = postcard ? 160 : 0
  const height = letterHeight + bodyTop + chapters.reduce((sum,d)=>sum+d.height,0) + 112
  // Bound peak memory on long trips, including mobile devices with limited canvas area.
  const scale = Math.min(1.5, Math.sqrt(14_000_000/(width*height)), 15_900/height)
  canvas.width = Math.round(width*scale)
  canvas.height = Math.ceil(height*scale)
  c.scale(scale,scale)
  c.fillStyle = paper; c.fillRect(0,0,width+2,height+2)
  if (night && !postcard) {
    const sky = c.createRadialGradient(width*0.62, 340, 40, width*0.5, 420, 960)
    sky.addColorStop(0, '#162544')
    sky.addColorStop(1, '#0c1628')
    c.fillStyle = sky
    c.fillRect(0, 0, width+2, height+2)
  }
  if (postcard) {
    coastLetterhead(c)
    c.translate(0,letterHeight)
    c.save()
    c.beginPath(); c.rect(0,0,width,height-letterHeight); c.clip()
  }
  const map = paintOverview(c,days,night)
  if (!postcard) {
    // Double hairline editorial print frame + cardinal registration ticks
    const innerH = height - letterHeight
    c.save()
    c.strokeStyle = night ? 'rgba(234,216,174,0.28)' : 'rgba(22,55,56,0.2)'
    c.lineWidth = 1.5
    c.strokeRect(24, 24, width - 48, innerH - 48)
    c.strokeStyle = night ? 'rgba(234,216,174,0.12)' : 'rgba(22,55,56,0.09)'
    c.lineWidth = 1
    c.strokeRect(32, 32, width - 64, innerH - 64)
    c.strokeStyle = night ? 'rgba(234,216,174,0.4)' : 'rgba(22,55,56,0.28)'
    c.lineWidth = 1.5
    for (const [x1,y1,x2,y2] of [[width/2,24,width/2,38],[width/2,innerH-38,width/2,innerH-24],[24,innerH/2,38,innerH/2],[width-38,innerH/2,width-24,innerH/2]]) {
      c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke()
    }
    c.restore()
  }
  c.textBaseline='alphabetic'
  c.fillStyle=ink
  c.fill(new Path2D('M70 78L87 49H97L80 78Z M86 78L98 57L111 78H102L98 71L94 78Z'))
  text('RoadBook',120,78,34,750,ink,'Arial,sans-serif')
  if (!postcard) {
    // Traditional compact edition seal badge cleanly parked beside masthead
    c.save()
    const sx = 306, sy = 46
    c.strokeStyle = night ? 'rgba(234,216,174,0.72)' : 'rgba(191,72,41,0.82)'
    c.fillStyle = night ? 'rgba(234,216,174,0.08)' : 'rgba(191,72,41,0.09)'
    c.lineWidth = 1.8
    c.beginPath(); c.roundRect(sx, sy, 92, 36, 6); c.fill(); c.stroke()
    c.textBaseline = 'middle'
    text(night ? '月 夜 版' : '晴 昼 记', sx + 46, sy + 18, 19, 700, night ? '#ead8ae' : '#bf4829', serif, 'center')
    c.restore()
    c.textBaseline = 'alphabetic'
  }
  const first = days[0], last = days[days.length-1]
  const period = days.length === 1 ? date(first.date) : date(first.date)+'   —   '+date(last.date)
  text(period,right,77,26,600,ink,mono,'right')
  line(margin,108,right,108,night?'rgba(234,216,174,0.28)':'rgba(22,55,56,0.26)')
  const coords = formatCoords(days)
  if (coords) text(coords, margin + 4, 144, 18, 600, muted, mono)
  font(130,700,serif)
  const titleSize = Math.min(130,130*402/Math.max(1,c.measureText(stop.name).width))
  text(stop.name,margin-4,258,titleSize,700,ink,serif)
  text(stop.title,margin+4,322,35,500,muted)

  if (map) {
    const x = map.wide ? 730 : margin, y = map.wide ? 151 : 400
    if (days.length>1) {
      days.forEach((day,i) => {
        const left = x+i%3*139, top = y+Math.floor(i/3)*42
        line(left,top-7,left+26,top-7,dayColor(i,night),6)
        text('Day '+pad(day.dayIndex),left+36,top,23,600)
      })
    }
    if (map.scale && map.scale < 1e6) {
      const pxPerKm = map.scale/111.195
      const magnitude = 10**Math.floor(Math.log10(160/pxPerKm))
      const unit = [5,2,1].find(n => magnitude*n*pxPerKm<=160) || 1
      const length = unit*magnitude
      const baseline = map.wide ? 248 : 638
      const left = map.wide ? 553 : margin+66
      const end = left + length*pxPerKm
      line(left,baseline,end,baseline,ink,3)
      for(const tick of [left,end]) line(tick,baseline-7,tick,baseline+2,ink,3)
      text(length<1 ? Math.round(length*1000)+' m' : km(length)+' km',left,baseline-18,21,600)
      c.save()
      c.translate(left-46,baseline-14)
      text('N',0,-24,19,750,ink,sans,'center')
      c.fillStyle=ink
      c.fill(new Path2D('M0 -17L-11 15L0 9L11 15Z'))
      c.restore()
    }
    line(0,698,width,698,rule)
  }

  const figures = [
    ['沿途地点',String(stats.count)],
    checkins ? ['已打卡',String(stats.checked)] : ['已安排时间',String(stats.scheduled)],
    ['直线里程 · km',km(stats.total)]
  ]
  if (days.length>1) figures.unshift(['行程天数',String(days.length)])
  else figures.splice(2,0,['最长一段 · km',stats.count>1 ? km(stats.longest) : '—'])
  for (const [i,[label,value]] of figures.entries()) {
    const x = [70,312,550,851][i]
    text(label,x,bodyTop-131,26,500,muted)
    font(61,550,serif)
    const size = Math.min(61,61*277/Math.max(1,c.measureText(value).width))
    text(value,x,bodyTop-57,size,550,ink,serif)
  }
  line(margin,bodyTop-5,right,bodyTop-5,ink,2)

  function diagram(day:DayPlan,top:number,color:string) {
    const pts = projectRoute(day.waypoints,228)
    c.save()
    c.translate(margin+18,top)
    c.fillStyle = night ? 'rgba(20,35,64,0.68)' : 'rgba(22,55,56,0.04)'
    c.strokeStyle = night ? 'rgba(234,216,174,0.22)' : 'rgba(22,55,56,0.14)'
    c.lineWidth = 1.5
    c.beginPath(); c.roundRect(-16,-16,260,260,14); c.fill(); c.stroke()
    c.fillStyle=night?'#3e5368':'#c4cdc2'
    for(let x=0;x<=228;x+=19) for(let y=0;y<=228;y+=19) c.fillRect(x,y,2.6,2.6)
    c.lineJoin='round'
    c.beginPath()
    pts.forEach(p=>c.lineTo(p.x,p.y))
    c.strokeStyle=color; c.lineWidth=5; c.stroke()
    const numbers = placeNumbers(pts,228)
    for(const [i,p] of numbers.entries()) {
      const actual = pts[i]
      if (p.x!==actual.x || p.y!==actual.y) line(p.x,p.y,actual.x,actual.y,muted,2)
    }
    for(const [i,p] of numbers.entries()){
      c.fillStyle=i===0 || i===pts.length-1 ? color : ink
      c.beginPath(); c.arc(p.x,p.y,16,0,Math.PI*2); c.fill()
      text(String(i+1),p.x,p.y+7,20,650,paper,sans,'center')
    }
    c.restore()
  }

  function drawLegs(y:number) {
    text('分段距离 · km',margin,y+186,24,600,muted)
    stats.segments[0].forEach((n,i)=>{
      const top = y+233+i*46
      const isMax = n > 0 && n === stats.longest
      text(pad(i+1)+'–'+pad(i+2),margin,top,20,600,isMax?accent:muted,mono)
      c.save(); c.lineCap = 'round'
      line(margin+78,top-7,margin+182,top-7,rule,8)
      if (n>0) line(margin+78,top-7,margin+78+104*n/stats.longest,top-7,isMax?accent:ink,8)
      c.restore()
      text((isMax ? '★ ' : '') + km(n),margin+284,top,21,650,isMax?accent:ink,mono,'right')
    })
  }
  let y = bodyTop
  for (const [index,{day,heading,rows,height:chapterHeight}] of chapters.entries()) {
    const bottom = y + chapterHeight
    const color = dayColor(index,night)
    text('DAY   '+pad(day.dayIndex),margin,y+78,36,750,color)
    text(date(day.date),margin,y+124,27,500,muted)
    if(days.length===1 && rows.length>1) drawLegs(y)
    if(days.length>1 && rows.length>1) {
      diagram(day,y+168,color)
      text(km(stats.dayKm[index])+' km',margin,y+462,30,600,muted,serif)
    }
    const x = column
    for(const [i,h] of heading.entries()) text(h,x,y+80+i*57,43,650)
    let cursor = y+57+heading.length*57
    if (!rows.length) text('自由安排',x,cursor+37,28,400,muted)
    for(const [i,{w,name,info,checked,time,height:rowHeight}] of rows.entries()) {
      line(x,cursor,right,cursor)
      const baseline = cursor+56
      text(pad(i+1),x,baseline,26,600,muted)
      const icon = icons.get(w.iconKey)
      if(icon) c.drawImage(icon,x+48,baseline-34,40,40)
      name.forEach((s,j)=>text(s,nameX,baseline+j*44,32,600))
      if (time) text(time,right,baseline,26,600,checked?done:muted,sans,'right')
      info.forEach((s,j)=>text(s,nameX,baseline+name.length*44+j*36,26,400,muted))
      cursor+=rowHeight
    }
    y = bottom
    line(margin,y,right,y,ink,2)
  }
  text('R O A D B O O K    /    旅行手记',margin,y+66,22,650,muted)
  const legend = checkins && stats.checked ? '按地点顺序连线   ·   ✓ 已打卡' : '按地点顺序连线'
  if (stats.count>1) text(legend,right,y+66,23,450,muted,sans,'right')
  if (postcard) {
    c.restore()
    for(let x=-10; x<width; x+=48) {
      c.fillStyle=x%96===38 ? '#e67848' : '#26636b'
      c.fillRect(x,height-letterHeight-12,34,12)
    }
  }
  const data = await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error('海报生成失败，请尝试单日导出')), 'image/png'))
  const result = {data,width:canvas.width,height:canvas.height}
  canvas.width=canvas.height=0
  return result
}
