import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

function createStorage() {
  const map = new Map()
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)) },
    removeItem: k => { map.delete(k) },
    clear: () => { map.clear() }
  }
}

const ls = createStorage()
const ss = createStorage()
globalThis.localStorage = ls
globalThis.sessionStorage = ss
globalThis.document = {
  documentElement: { setAttribute() {} },
  createElement: () => ({})
}
globalThis.window = {
  addEventListener() {},
  setTimeout: (...args) => setTimeout(...args),
  clearTimeout: id => clearTimeout(id)
}

const vite = await createServer({
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true }
})
after(() => vite.close())

let store, caseId = 0

const K_TAC = 'waypoint_gta_trip_v4'
const K_AMAP = 'waypoint_amap_trip_v2'

async function flushDebounce() {
  await new Promise(r => setTimeout(r, 320))
}

beforeEach(async () => {
  if (store) await flushDebounce()
  ls.clear()
  ss.clear()
  const { useTripStore } = await vite.ssrLoadModule('/src/core/store.ts?case=' + (++caseId))
  store = useTripStore()
  store.state.settings.amapKey = 'test-amap-key'
  store.state.settings.amapSecurityCode = ''
  store.restartOnboarding()
})

test('Importing a real-city markdown from tactical demo auto-switches to amap and preserves tactical trip', async () => {
  assert.equal(store.state.settings.mapMode, 'tactical')
  assert.equal(store.state.onboardingStatus, 'pending')

  const res = await store.importMarkdown(
    '# 北京周末\n> 站点: 北京 [市级] 2026-05-01\n## Day 1 - 2026-05-01 打卡\n- [ ] 天安门 (116.3974,39.9093)'
  )
  assert.equal(res.ok, true)
  assert.equal(store.state.settings.mapMode, 'amap')
  assert.equal(store.state.onboardingStatus, 'done')
  assert.deepEqual(store.state.trip.stops.map(s => s.name), ['北京'])

  await flushDebounce()
  assert.equal(JSON.parse(ls.getItem(K_AMAP)).stops[0].name, '北京')
  assert.equal(JSON.parse(ls.getItem(K_TAC)).stops[0].name, '洛圣都')
})

test('Adding a real city stop from tactical demo auto-switches to amap and replaces Los Santos cleanly', async () => {
  const ok = await store.addStop('成都', 'city', '2026-05-01')
  assert.equal(ok, true)
  assert.equal(store.state.settings.mapMode, 'amap')
  assert.equal(store.state.onboardingStatus, 'done')
  assert.deepEqual(store.state.trip.stops.map(s => s.name), ['成都'])
  assert.equal(store.state.trip.stops[0].days[0].date, '2026-05-01')

  await flushDebounce()
  assert.deepEqual(JSON.parse(ls.getItem(K_AMAP)).stops.map(s => s.name), ['成都'])
  assert.equal(JSON.parse(ls.getItem(K_TAC)).stops[0].name, '洛圣都')
})

test('Adding a fictional city stop in tactical mode stays in tactical mode', async () => {
  const ok = await store.addStop('夜之城', 'city', '2026-12-14')
  assert.equal(ok, true)
  assert.equal(store.state.settings.mapMode, 'tactical')
  assert.deepEqual(store.state.trip.stops.map(s => s.name), ['洛圣都', '夜之城'])
})

test('Editing demo stop to a real city auto-switches to amap and keeps original demo in tactical storage', async () => {
  const demoStopId = store.state.trip.stops[0].id
  const ok = await store.updateStop(demoStopId, { name: '厦门', scope: 'city', startDate: '2026-06-01' })
  assert.equal(ok, true)
  assert.equal(store.state.settings.mapMode, 'amap')
  assert.equal(store.state.onboardingStatus, 'done')
  assert.deepEqual(store.state.trip.stops.map(s => s.name), ['厦门'])

  await flushDebounce()
  assert.equal(JSON.parse(ls.getItem(K_AMAP)).stops[0].name, '厦门')
  assert.equal(JSON.parse(ls.getItem(K_TAC)).stops[0].name, '洛圣都')
})

test('Creating a blank real-city trip from tactical mode auto-switches to amap', async () => {
  const ok = await store.createBlankCityTrip('杭州', 2, '杭州两日游', '2026-07-01')
  assert.equal(ok, true)
  assert.equal(store.state.settings.mapMode, 'amap')
  assert.equal(store.state.onboardingStatus, 'done')
  assert.deepEqual(store.state.trip.stops.map(s => s.name), ['杭州'])

  await flushDebounce()
  assert.equal(JSON.parse(ls.getItem(K_AMAP)).stops[0].name, '杭州')
  assert.equal(JSON.parse(ls.getItem(K_TAC)).stops[0].name, '洛圣都')
})

test('Real-city import and stop creation stay in tactical mode when AMap is unavailable', async () => {
  store.state.settings.amapKey = ''
  store.state.settings.amapSecurityCode = ''
  if (store.hasAmapAvailable.value) return // skip if public proxy env is configured

  const okImport = await store.importMarkdown(
    '# 上海\n> 站点: 上海 [市级] 2026-08-01\n## Day 1 - 2026-08-01 打卡\n- [ ] 外滩 (121.4903,31.2397)'
  )
  assert.equal(okImport.ok, true)
  assert.equal(store.state.settings.mapMode, 'tactical')

  const okStop = await store.addStop('苏州', 'city', '2026-08-02')
  assert.equal(okStop, true)
  assert.equal(store.state.settings.mapMode, 'tactical')
})

test('Route diff supports undo and clears when waypoints, anchors, or map mode change', async () => {
  const triggerDiff = async () => {
    const wps = store.activeDay.value.waypoints
    ;[wps[2], wps[5]] = [wps[5], wps[2]]
    const before = wps.map(w => w.id)
    await store.optimizeCurrentDay()
    assert.ok(store.state.routeDiff?.changed)
    assert.equal(store.state.routeDiff?.showGhost, true)
    return before
  }

  const before = await triggerDiff()
  store.undoLastOptimization()
  assert.equal(store.state.routeDiff, null)
  assert.deepEqual(store.activeDay.value.waypoints.map(w => w.id), before)

  await triggerDiff()
  store.setStartWaypoint(store.activeDay.value.waypoints[1].id)
  assert.equal(store.state.routeDiff, null)

  store.restartOnboarding()
  await triggerDiff()
  store.removeWaypoint(store.activeDay.value.waypoints[2].id)
  assert.equal(store.state.routeDiff, null)

  store.restartOnboarding()
  await triggerDiff()
  assert.equal(store.setMapMode('amap'), true)
  assert.equal(store.state.routeDiff, null)
})
