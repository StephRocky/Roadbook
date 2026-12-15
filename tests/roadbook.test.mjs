import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const vite = await createServer({
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true }
})
after(() => vite.close())
const core = name => vite.ssrLoadModule('/src/core/' + name + '.ts')
const { createDemoTrip } = await core('demoData')
const { optimizeDayWaypoints } = await core('routeOptimizer')
const { parseMarkdownToTripResult, exportTripToMarkdown } = await core('markdownParser')
const { buildCityVectorMap } = await core('cityMapData')
const { overviewLayout, projectRoute, placeNumbers } = await vite.ssrLoadModule('/src/components/map/posterRoute.ts')
const { posterStats } = await vite.ssrLoadModule('/src/components/map/posterExporter.ts')

test('Both demo days share the cached, bounded coastal map', () => {
  const { days, name } = createDemoTrip().stops[0]
  const map = buildCityVectorMap(name, days[0].waypoints)
  assert.equal(typeof map.paint, 'function')
  assert.equal(map, buildCityVectorMap(name, days[1].waypoints))
  const b = map.bounds
  for (const {lng,lat} of days.flatMap(d => d.waypoints)) {
    assert.ok(lng > b.minLng && lng < b.maxLng && lat > b.minLat && lat < b.maxLat)
  }
})

test('Optimization preserves anchors, identities and check-in records', () => {
  for (const { waypoints } of createDemoTrip().stops[0].days) {
    const records = list => list.map(w => [w.id, w.checkedIn, w.checkedInAt]).sort()
    const before = records(waypoints)
    const { optimized } = optimizeDayWaypoints(waypoints)
    assert.ok(optimized[0].isStart && optimized.at(-1).isEnd)
    assert.deepEqual(records(optimized), before)
  }
})

for (const [file, names, lengths] of [
  ['北京边界值测试行程', ['北京'], [3]],
  ['新疆省级环线行程', ['新疆'], [3]],
  ['厦门泉州福州三城行程', ['厦门','泉州','福州'], [2,1,2]]
]) {
  test('Import and re-export ' + file, async () => {
    const source = await readFile(new URL('../docs/' + file + '.md', import.meta.url), 'utf8')
    const result = parseMarkdownToTripResult(source)
    assert.ok(result.ok, result.error)
    const { stops } = result.trip
    assert.deepEqual(stops.map(s => s.name), names)
    assert.deepEqual(stops.map(s => s.days.length), lengths)
    const roundTrip = parseMarkdownToTripResult(exportTripToMarkdown(result.trip))
    assert.ok(roundTrip.ok, roundTrip.error)
    const summary = list => list.map(s => [s.scope, s.name, s.days.map(d => [d.date,
      d.waypoints.map(w => [w.name,w.lng.toFixed(4),w.lat.toFixed(4),w.iconKey,w.checkedIn,w.checkedInAt,!!w.isStart,!!w.isEnd])
    ])])
    assert.deepEqual(summary(roundTrip.trip.stops), summary(stops))
  })
}

test('Poster totals exclude travel between days and distinguish planned and actual visits', () => {
  const point = lng => ({ lat: 0, lng, timeConstraint: { type: 'none' } })
  const stats = posterStats([
    { waypoints: [{ ...point(0), checkedIn: true }, point(1)] },
    { waypoints: [point(100), { ...point(102), timeConstraint: { type: 'soft' } }] }
  ])
  assert.deepEqual([stats.count, stats.checked, stats.scheduled], [4, 1, 1])
  assert.deepEqual(stats.dayKm.map(Math.round), [111, 222])
  assert.equal(Math.round(stats.total), 334)
  assert.equal(Math.round(stats.longest), 222)
})

test('Empty days and single locations render without synthetic distances', () => {
  const one = [{ lat: 23, lng: 113, timeConstraint: { type: 'none' } }]
  const stats = posterStats([{waypoints: []}, {waypoints: one}])
  assert.equal(stats.total, 0)
  assert.equal(stats.longest, 0)
  assert.deepEqual(projectRoute([], 228), [])
  assert.deepEqual(projectRoute(one, 228), [{x:114, y:114}])
})

test('Duplicate map coordinates keep ten distinct labels inside the print area', () => {
  const points = Array.from({length:10}, () => ({x:0, y:0}))
  const positions = placeNumbers(points, 228)
  assert.equal(positions.length, points.length)
  for (const [i,p] of positions.entries()) {
    assert.ok(p.x >= 0 && p.x <= 228 && p.y >= 0 && p.y <= 228)
    for (const other of positions.slice(0,i)) {
      assert.ok(Math.hypot(other.x-p.x,other.y-p.y) >= 36)
    }
  }
  assert.ok(points.every(p => p.x === 0 && p.y === 0))
})

test('Overview shares one projection across days without joining day boundaries', () => {
  const first = {lng:118,lat:32}, shared = {lng:119,lat:33}
  const days = [{waypoints:[first,shared]}, {waypoints:[]}, {waypoints:[shared,{lng:120,lat:34}]}]
  const { routes } = overviewLayout(days)
  assert.deepEqual(routes.map(r=>r.length),[2,0,2])
  assert.deepEqual(routes[0][1],routes[2][0])
  assert.ok(routes[0][0].x < routes[0][1].x && routes[0][0].y > routes[0][1].y)
  assert.notDeepEqual(overviewLayout([days[0]]).routes[0],routes[0])
})

test('The map follows itinerary order and fits east-west trips across the date line', () => {
  const waypoints = [{lng:179,lat:2},{lng:-180,lat:2},{lng:-179,lat:2}]
  const {wide,routes:[points]} = overviewLayout([{waypoints}])
  assert.ok(wide)
  assert.ok(points[0].x < points[1].x && points[1].x < points[2].x)
  const reversed = overviewLayout([{waypoints:[...waypoints].reverse()}])
  assert.deepEqual(reversed.routes[0], [...points].reverse())
})

test('An empty or stationary itinerary does not invent a distance scale', () => {
  const point = {lng:120,lat:30}
  for (const waypoints of [[],[point],[point,point]]) {
    const {scale,routes} = overviewLayout([{waypoints}])
    assert.equal(scale,0)
    assert.equal(routes[0].length,waypoints.length)
    assert.ok(routes[0].every(p => Number.isFinite(p.x+p.y)))
  }
})

test('Gifts are restricted to loopback development and keep all 20 portable icon keys', async () => {
  const { canPreviewSupport } = await core('support')
  for (const host of ['localhost','127.0.0.1','[::1]']) {
    assert.equal(canPreviewSupport(true, host),true)
    assert.equal(canPreviewSupport(false, host),false)
  }
  for (const host of ['localhost.example.org','192.168.1.1','roadbook.net.cn']) {
    assert.equal(canPreviewSupport(true, host),false)
  }
  const { GTA_ICON_LIST, buildStandaloneSvgString } = await vite.ssrLoadModule('/src/assets/gta-icons/icons.ts')
  const all = new Set()
  assert.equal(GTA_ICON_LIST.length,20)
  for (const { key, svgBody } of GTA_ICON_LIST) {
    for (const id of ['icons','stamps','badges']) {
      const svg = buildStandaloneSvgString(key,true,44,id)
      if (id === 'icons') assert.ok(svg.includes(svgBody))
      if (id === 'stamps') assert.match(svg,/stroke-dasharray/)
      if (id === 'badges') assert.match(svg,/fill-rule="evenodd"/)
      assert.doesNotMatch(svg,/undefined/)
      assert.notEqual(svg,buildStandaloneSvgString(key,false,44,id))
      all.add(svg)
    }
  }
  assert.equal(all.size,60)
})

test('Appearance fallback checks each dimension independently',async()=>{
  const { resolveAppearance, themes, packs, partner } = await core('appearanceCatalog')
  assert.deepEqual(resolveAppearance(null,false,'light'),{mode:'light',theme:'city',pack:'icons'})
  assert.deepEqual(resolveAppearance({theme:'coast',mode:'no',pack:'constructor'},true),{mode:'dark',theme:'coast',pack:'icons'})
  for(const t of themes) {
    assert.equal(partner(t).series,t.series)
    for(const p of packs) for(const mode of ['light','dark','system']) {
      const choice={mode,theme:t.id,pack:p.id}
      assert.deepEqual(resolveAppearance(choice,true),choice)
      assert.deepEqual(resolveAppearance(choice,false),{
        mode,theme:t.id==='road'?'city':t.id,pack:p.id==='badges'?'icons':p.id
      })
    }
  }
})
