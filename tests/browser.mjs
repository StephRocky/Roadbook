// Isolated profiles and a loopback production preview. Block every non-local request.
import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'

let server, browser, url
before(async () => {
  server = await preview({preview:{host:'127.0.0.1',port:0}})
  url = server.resolvedUrls.local[0]
  browser = await chromium.launch({ channel:'chrome' })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

async function visit(t, {width=1280,height=800,mock,reducedMotion='reduce',base=url} = {}) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(4500)
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort())
  if (mock) await page.addInitScript(mock)
  await page.goto(base)
  await page.waitForSelector('.blip-node.visible[transform]')
  return page
}

async function upload(page, content) {
  await page.click('[data-tour=markdown]')
  await page.setInputFiles('input[type=file]', content instanceof Buffer
    ? {name:'route.md',mimeType:'text/markdown',buffer:content} : content)
}

test('A missing panel chunk leaves a working exit', async t => {
  const page = await visit(t)
  await page.route('**/SettingsModal-*.js', r => r.abort())
  await page.click('[data-tour=settings]')
  await page.getByText(/加载失败，请检查网络/).waitFor()
  await page.getByRole('button',{name:'关闭'}).click()
  await page.click('.tabs>div:nth-child(2) button')
  await page.waitForFunction(()=>document.querySelectorAll('.row').length===6)
})

test('Dialog focus, nested confirmation, and map marker identity after deletion',async t => {
  const page = await visit(t)
  await page.click('[title="导出海报"]')
  await page.waitForSelector('.poster-img')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  await page.waitForFunction(()=>document.activeElement.title==='导出海报')
  const rows = page.locator('.row')
  await rows.nth(3).hover()
  const remove = () => rows.nth(3).locator('[title="删除地点"]').click()
  await remove()
  await page.keyboard.press('Shift+Tab')
  assert.ok(await page.locator('.confirm-actions button:last-child').evaluate(el => el===document.activeElement))
  await page.keyboard.press('Escape')
  assert.equal(await rows.count(),7)
  await remove()
  await page.click('.confirm-actions button:last-child')
  await page.waitForFunction(()=>document.querySelectorAll('.blip-node').length===6)
  const following = page.locator('.blip-node').nth(3)
  const initial = await following.getAttribute('transform')
  await page.click('[title="放大"]')
  await page.waitForFunction(old=>document.querySelectorAll('.blip-node')[3].getAttribute('transform')!==old,initial)
  await page.click('[data-tour=settings]')
  await page.getByText('重看演示引导').click()
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.modal-backdrop').count(),1)
  await page.keyboard.press('Escape')
  assert.equal(await rows.count(),6)
})

test('Repeated mobile selection opens the same details above the tray', async t => {
  const page = await visit(t,{width:390,height:844})
  await page.tap('.place')
  await page.tap('.cover')
  await page.tap('.cover')
  await page.tap('.place')
  const details = await page.locator('.selected-popover').boundingBox()
  const tray = await page.locator('.planner').boundingBox()
  assert.ok(details.y+details.height <= tray.y)
})

function fakeSearch() {
  localStorage.setItem('waypoint_gta_secrets_v1',JSON.stringify({amapKey:'local-mock'}))
  window.AMap = { PlaceSearch:class {
    search(q,cb) {
      const pois = Array.from({length:5},(_,i)=>({
        name:'景点'+(i+1), location:{lng:116.38+.01*i,lat:39.91}, cityname:'北京市',address:'朝阳区'
      }))
      const finish = () => cb('complete',{poiList:{pois}})
      if (q === '延迟结果') window.finishSearch = finish
      else finish()
    }
  }}
}
for(const [width,height] of [[375,667],[390,844],[667,375],[844,390]]) {
  test('POI results can be tapped at '+width+'×'+height, async t => {
    const page = await visit(t,{width,height,mock:fakeSearch,reducedMotion:'no-preference'})
    await upload(page,'docs/北京边界值测试行程.md')
    await page.waitForSelector('.modal-backdrop',{state:'detached'})
    if (await page.locator('.collapsed').count()) await page.tap('.cover')
    await page.tap('.tabs>div:nth-child(2) button')
    await page.fill('.qa-input','景点')
    await page.press('.qa-input','Enter')
    await page.waitForSelector('.qa-item')
    assert.equal(await page.locator('.qa-item').count(),5)
    await page.locator('.planner').evaluate(el => Promise.all(el.getAnimations().map(a=>a.finished)))
    for (const selector of ['.qa-close','.qa-item']) {
      const visible = await page.locator(selector).first().evaluate(el=>{
        const r=el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      })
      assert.ok(visible,selector)
    }
    await page.tap('.qa-item')
    await page.locator('.pop-title').filter({hasText:'景点1'}).waitFor()
  })
}

test('Editing a note preserves the route and check-in time',async t=>{
  const page=await visit(t)
  await page.click('.place')
  await page.click('.pop-actions button:nth-child(2)')
  await page.fill('.wp-form-modal textarea','只改备注')
  await page.getByText('保存修改').click()
  await page.getByText('路线里程').waitFor()
  await page.getByText('09:34',{exact:true}).first().waitFor({state:'attached'})
})

test('Late POI completion updates the imported reactive trip',async t=>{
  const page = await visit(t,{mock:fakeSearch})
  await upload(page,Buffer.from('# 混合测试\n> 站点: 北京 [市级] 2026-12-01\n## Day 1 - 2026-12-01 旅行\n- [ ] 延迟结果\n> 站点: 洛圣都 [市级] 2026-12-02\n## Day 1 - 2026-12-02 虚构\n- [ ] 好麦坞 (-118.3215,34.1341)'))
  await page.waitForFunction(()=>window.finishSearch)
  await page.click('.place')
  await page.click('.pop-actions button:nth-child(2)')
  await page.fill('.wp-form-modal textarea','打开表单后才收到坐标')
  await page.evaluate(()=>window.finishSearch())
  await page.waitForFunction(()=>document.querySelector('.wp-form-modal .readonly-field').value==='116.38')
  await page.getByText('保存修改').click()
  await page.waitForFunction(()=>{
    const wp = JSON.parse(localStorage.getItem('waypoint_gta_trip_v4'))?.stops[0].days[0].waypoints[0]
    return wp?.lng===116.38 && wp.address.includes('朝阳区') && wp.note==='打开表单后才收到坐标'
  })
})

test('Importing a real-city markdown from tactical mode auto-switches to AMap and preserves demo trip', async t => {
  const page = await visit(t,{mock:fakeSearch})
  await upload(page,Buffer.from('# 北京\n> 站点: 北京 [市级] 2026-12-01\n## Day 1 - 2026-12-01 旅行\n- [ ] 天安门 (116.3974,39.9093)'))
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  await page.waitForFunction(()=>{
    const settings = JSON.parse(localStorage.getItem('waypoint_gta_settings_v1') || '{}')
    const amapTrip = JSON.parse(localStorage.getItem('waypoint_amap_trip_v2') || 'null')
    const tacTrip = JSON.parse(localStorage.getItem('waypoint_gta_trip_v4') || 'null')
    return settings.mapMode === 'amap'
      && localStorage.getItem('roadbook_onboarding_v1') === 'done'
      && amapTrip?.stops?.length === 1 && amapTrip.stops[0].name === '北京'
      && tacTrip?.stops?.[0]?.name === '洛圣都'
  })
})

test('Adding a real city stop from tactical demo auto-switches to AMap without mixing Los Santos', async t => {
  const page = await visit(t,{mock:fakeSearch})
  await page.click('[data-tour=add-stop]')
  await page.fill('.city-search-row input','成都')
  await page.getByRole('button',{name:'＋ 添加站点'}).click()
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  await page.waitForFunction(()=>{
    const settings = JSON.parse(localStorage.getItem('waypoint_gta_settings_v1') || '{}')
    const amapTrip = JSON.parse(localStorage.getItem('waypoint_amap_trip_v2') || 'null')
    const tacTrip = JSON.parse(localStorage.getItem('waypoint_gta_trip_v4') || 'null')
    return settings.mapMode === 'amap'
      && localStorage.getItem('roadbook_onboarding_v1') === 'done'
      && amapTrip?.stops?.length === 1 && amapTrip.stops[0].name === '成都'
      && tacTrip?.stops?.[0]?.name === '洛圣都'
  })
})

test('Wide time labels do not overlap long names in the exported PNG', async t=>{
  const page = await visit(t,{mock:()=>{
    const draw = CanvasRenderingContext2D.prototype.fillText
    window.rows = []
    CanvasRenderingContext2D.prototype.fillText = function(s,x,y,...args) {
      if (this.canvas.width===1800) window.rows.push({s,x,y,w:this.measureText(s).width})
      return draw.call(this,s,x,y,...args)
    }
  }})
  await upload(page,Buffer.from('# 北京\n> 站点: 北京 [市级] 2026-12-01\n## Day 1 - 2026-12-01 旅行\n- [ ] 国家博物馆西门广场中央大厅预约入馆集合点东侧一号安检通道口处 @上午九点到十二点之间 #museum (116.4013,39.9052)'))
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  await page.click('[title="导出海报"]')
  await page.waitForSelector('.poster-img')
  const rows = await page.evaluate(()=>window.rows)
  const name=rows.find(r=>r.s.startsWith('国家博物馆') && r.y>800)
  const time=rows.find(r=>r.s==='上午九点到十二点之间')
  assert.ok(name && time && name.y===time.y && name.x+name.w < time.x-time.w)
})

test('Closing an in-flight AMap import cancels it and prevents concurrent replacements', async t => {
  const page = await visit(t, {mock:fakeSearch})
  await page.click('[data-tour=settings]')
  await page.getByText('高德地图',{exact:true}).click()
  await page.getByText('完成',{exact:true}).click()
  await page.waitForSelector('.empty')
  await upload(page,Buffer.from('# 北京\n> 站点: 北京 [市级] 2026-12-01\n## Day 1 - 2026-12-01 旅行\n- [ ] 延迟结果'))
  await page.waitForFunction(()=>window.finishSearch)
  for (const selector of ['input[type=file]', '.toolbar button:first-child','.toolbar button:nth-child(2)']) {
    assert.ok(await page.isDisabled(selector))
  }
  await page.keyboard.press('Escape')
  await page.click('[data-tour=settings]')
  await page.getByText('模拟地图',{exact:true}).click()
  await page.getByText('完成',{exact:true}).click()
  await page.evaluate(()=>window.finishSearch())
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('waypoint_gta_trip_v4'))?.stops[0].name==='洛圣都')
  await page.reload()
  await page.getByRole('heading',{name:'洛圣都48H漫游档案'}).waitFor()
})

test('AI tools from an earlier day cannot mutate the new day',async t=>{
  const page = await visit(t,{mock:()=>{
    localStorage.setItem('waypoint_gta_secrets_v1',JSON.stringify({deepseekApiKey:'local-demo'}))
    const request = window.fetch
    window.fetch = (url,opts) => {
      if (!String(url).endsWith('/chat/completions')) return request(url,opts)
      return new Promise(resolve=>{
        window.answer = () => resolve(Response.json({choices:[{message:{tool_calls:[
          {id:'one',function:{name:'add_waypoint',arguments:'{"name":"跨日误写"}'}}
        ]}}]}))
      })
    }
  }})
  await page.click('.assistant')
  await page.click('.chip-btn')
  await page.waitForFunction(()=>window.answer)
  await page.click('.tabs>div:nth-child(2) button')
  await page.evaluate(()=>window.answer())
  await page.getByText(/日程已切换/).waitFor()
  assert.equal(await page.getByText('跨日误写',{exact:true}).count(),0)
})

test('Day change cancels replay timers and a repeated tap reveals the details with motion enabled',async t=>{
  const page = await visit(t,{width:390,height:844,reducedMotion:'no-preference'})
  await page.tap('.replay')
  await page.waitForFunction(()=>document.querySelectorAll('.blip-node.visible').length===1)
  await page.tap('.tabs>div:nth-child(2) button')
  await page.waitForFunction(()=>document.querySelectorAll('.blip-node.visible[transform]').length===6)
  async function settle() {
    await page.locator('.planner').evaluate(el => Promise.all(el.getAnimations().map(a=>a.finished)))
  }
  await page.tap('.place')
  await settle()
  for (let i=0;i<2;i++) {
    await page.tap('.cover')
    await settle()
  }
  await page.tap('.place')
  await settle()
  assert.equal(await page.locator('.blip-node.visible').count(),6)
  assert.ok((await page.locator('.planner').boundingBox()).height<=94)
})

test('Saving settings after a successful mode change preserves the loaded map SDK', async t => {
  const page = await visit(t)
  await page.route('https://webapi.amap.com/maps**', route=>{
    const name = new URL(route.request().url()).searchParams.get('callback')
    return route.fulfill({contentType:'application/javascript',body:
      `window.AMap={Map:class {on(){} destroy(){} getZoom(){return 12}}}; window[${JSON.stringify(name)}]()`})
  })
  await page.click('[data-tour=settings]')
  await page.fill('input[placeholder*="Web 端"]','test-amap')
  await page.getByText('高德地图',{exact:true}).click()
  await page.waitForFunction(()=>window.AMap?.Map)
  await page.getByText('完成',{exact:true}).click()
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  assert.ok(await page.evaluate(()=>Boolean(window.AMap?.Map)))
})

test('Production ignores copied preview settings', async t => {
  const page = await visit(t,{mock:()=>localStorage.setItem('roadbook_support_demo_v1','{"coast":true,"stamps":true}')})
  assert.equal(await page.locator('.app-root.coast, .symbol .stamp').count(),0)
  await page.click('[data-tour=settings]')
  await page.waitForSelector('.pref-list')
  assert.equal(await page.locator('.support').count(),0)
  await page.keyboard.press('Escape')
  await page.click('[title="导出海报"]')
  await page.waitForSelector('.poster-img')
  assert.equal(await page.getByText('海岸邮笺').count(),0)
})

test('Local support preview toggles, persists, exports and restores without payment',async t=>{
  // Vite preview sets NODE_ENV=production for this process.
  const previous = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  t.after(()=>{ process.env.NODE_ENV = previous })
  const dev = await createServer({server:{host:'127.0.0.1',port:0,hmr:false}})
  await dev.listen()
  const base = dev.resolvedUrls.local[0]
  t.after(()=>dev.close())
  const page=await visit(t,{base,width:375,height:780})
  const open=async()=>{
    await page.click('[data-tour=settings]')
    await page.click('.support summary')
  }
  await open()
  await page.getByText('模拟支持，体验回礼').click()
  await page.waitForSelector('.app-root.coast .symbol .stamp')
  await page.getByRole('switch',{name:/落日海岸/}).click()
  assert.equal(await page.locator('.app-root.coast').count(),0)
  await page.getByRole('switch',{name:/落日海岸/}).click()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.waitForSelector('.app-root.coast .blip-node.visible circle[stroke-dasharray]')
  await page.click('[title="导出海报"]')
  const img = page.locator('.poster-img')
  const before = await img.evaluate(el=>el.decode().then(()=>el.naturalHeight))
  await page.getByText('海岸邮笺').click()
  await page.waitForFunction(h=>document.querySelector('.poster-img')?.naturalHeight>h,before)
  const file = page.waitForEvent('download')
  await page.getByText('下载 PNG').click()
  const png = await file
  assert.match(png.suggestedFilename(),/\.png$/)
  assert.equal(await png.failure(),null)
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:844,height:390})
  await open()
  await page.getByRole('switch',{name:/沿途印章/}).click()
  assert.equal(await page.locator('.symbol .stamp').count(),0)
  await page.getByText('结束体验，恢复默认外观').click()
  assert.equal(await page.evaluate(()=>localStorage.getItem('roadbook_support_demo_v1')),null)
  assert.equal(await page.locator('.app-root.coast').count(),0)
})

test('Offline budget separates free limits, monthly cost, cash and overage',async t=>{
  const page=await browser.newPage({viewport:{width:375,height:780}})
  t.after(()=>page.close())
  await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort())
  await page.goto(new URL('../docs/operations/budget.html',import.meta.url).href)
  const number=async id=>Number((await page.textContent('#'+id)).replace(/[^0-9.-]/g,''))
  const set=(key,n)=>page.fill('[name='+key+']',String(n))
  assert.equal(await number('cost'),4202.67)
  assert.equal(await number('cash'),-36)
  await set('paidNow',50000)
  await set('search',600000)
  await set('writes',2000000)
  await set('orders',10)
  assert.equal(await number('cash'),-50312)
  assert.equal(await number('balance'),-4478.67)
  await page.selectOption('[name=plan]','free')
  assert.match(await page.textContent('#warning'),/KV 日写超限/)
  assert.equal(await number('cost'),4466.67)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await set('rate',0)
  assert.equal(await page.textContent('#cost'),'—')
  await page.click('[type=reset]')
  await page.waitForFunction(()=>document.querySelector('#cost').textContent!=='—')
  assert.equal(await number('cost'),4202.67)
})

test('Optimization diff avoids mobile onboarding pill, supports undo, and clears after edits', async t => {
  const page = await visit(t, { width: 375, height: 780 })
  await upload(page, Buffer.from(
    '# 洛圣都测试\n> 站点: 洛圣都 [市级] 2026-12-01\n## Day 1 - 2026-12-01 顺序测试\n' +
    '- [ ] 起点海滩 [起点] (-118.4912,34.0195)\n' +
    '- [ ] 东侧高地 (-118.2500,34.0500)\n' +
    '- [ ] 西侧码头 (-118.4600,34.0250)\n' +
    '- [ ] 终点市中心 [终点] (-118.2200,34.0550)\n'
  ))
  await page.waitForSelector('.modal-backdrop', { state: 'detached' })
  await page.waitForFunction(() => document.querySelectorAll('.row').length === 4)
  const names = () => page.locator('.row .place b').evaluateAll(els => els.map(el => el.firstChild?.textContent?.trim()))
  const originalOrder = await names()
  assert.deepEqual(originalOrder, ['起点海滩', '东侧高地', '西侧码头', '终点市中心'])
  await page.tap('[data-tour=optimize]')
  await page.waitForSelector('.route-diff-banner')
  await page.waitForFunction(() => {
    const el = document.querySelector('.route-diff-banner')
    return el && !el.classList.contains('fade-down-enter-from') && !el.classList.contains('fade-down-enter-active')
  })
  assert.deepEqual(await names(), ['起点海滩', '西侧码头', '东侧高地', '终点市中心'])
  const guide = await page.locator('.tour .guide').boundingBox()
  const badge = await page.locator('.map-hud-badge').boundingBox()
  const banner = await page.locator('.route-diff-banner').boundingBox()
  assert.ok(guide && banner && guide.y + guide.height <= banner.y, `guide=${JSON.stringify(guide)} banner=${JSON.stringify(banner)}`)
  assert.ok(!badge || badge.y + badge.height <= banner.y, `badge=${JSON.stringify(badge)} banner=${JSON.stringify(banner)}`)
  assert.equal(await page.locator('.toast').count(), 0)
  await page.tap('.diff-undo')
  await page.waitForSelector('.route-diff-banner', { state: 'detached' })
  assert.deepEqual(await names(), originalOrder)
  await page.tap('[data-tour=optimize]')
  await page.waitForSelector('.route-diff-banner')
  await page.fill('.qa-input', '新增景点测试清理')
  await page.press('.qa-input', 'Enter')
  await page.waitForSelector('.route-diff-banner', { state: 'detached' })
})

const tripKey = 'waypoint_gta_trip_v4'
const conflictPrefix = 'roadbook_trip_conflict_v1:'
const checkIn = (page, row) => page.locator('.row').nth(row).locator('.index')
const storedWaypoint = (page, id) => page.evaluate(({ key, id }) =>
  JSON.parse(localStorage.getItem(key)).stops.flatMap(s=>s.days.flatMap(d=>d.waypoints)).find(w=>w.id===id),
  {key:tripKey,id})

async function multiTab(t, {seed=false, mock} = {}) {
  const context = await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  t.after(()=>context.close())
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
  await context.addInitScript(()=>{localStorage.setItem('roadbook_onboarding_v1','skipped')})
  if (mock) await context.addInitScript(mock)
  async function open() {
    const page = await context.newPage()
    await page.goto(url)
    await page.waitForSelector('.row')
    return page
  }
  const a = await open()
  if (seed) {
    await checkIn(a, 2).click()
    await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.stops[0].days[0].waypoints[2].checkedIn===true,tripKey)
    await checkIn(a, 2).click()
    await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.stops[0].days[0].waypoints[2].checkedIn===false,tripKey)
  }
  const b = await open()
  // A real user gesture in B, but no mutation of the itinerary.
  await b.locator('.row').nth(2).locator('.place').click()
  await checkIn(a, 2).click()
  await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.stops[0].days[0].waypoints[2].checkedIn===true,tripKey)
  return {a,b,open}
}

for (const seed of [false,true]) test('Idle tab unload preserves another tab’s saved check-in (seeded='+seed+')',async t=>{
  const {a,b,open}=await multiTab(t,{seed})
  const saved=await storedWaypoint(a,'wp_ls_103')
  assert.equal(await checkIn(b,2).getAttribute('aria-pressed'),'false')
  await b.goto('about:blank')
  assert.deepEqual(await storedWaypoint(a,'wp_ls_103'),saved)
  const c=await open()
  assert.equal(await checkIn(c,2).getAttribute('aria-pressed'),'true')
})

test('A stale edited tab keeps its own recovery draft without replacing a newer saved trip',async t=>{
  const {a,b,open}=await multiTab(t)
  const saved=await storedWaypoint(a,'wp_ls_103')
  await checkIn(b,3).click()
  await b.getByRole('alert').filter({hasText:'已单独保存为冲突草稿'}).waitFor()
  assert.deepEqual(await storedWaypoint(a,'wp_ls_103'),saved)
  assert.equal((await storedWaypoint(a,'wp_ls_104')).checkedIn,false)
  const keys=await b.evaluate(prefix=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)),conflictPrefix)
  assert.equal(keys.length,1)
  const draft=await b.evaluate(key=>JSON.parse(localStorage.getItem(key)),keys[0])
  const point=draft.stops[0].days[0].waypoints.find(w=>w.id==='wp_ls_104')
  assert.equal(point.checkedIn,true)
  assert.ok(point.checkedInAt)
  // The draft remains discoverable in a new tab and downloadable after B leaves.
  b.on('dialog',d=>d.accept())
  await b.goto('about:blank')
  const c=await open()
  assert.equal(await checkIn(c,2).getAttribute('aria-pressed'),'true')
  await c.getByText('冲突草稿（1）').click()
  const downloadPromise=c.waitForEvent('download')
  await c.getByRole('button',{name:'JSON 备份'}).click()
  const download=await downloadPromise
  const {readFile}=await import('node:fs/promises')
  const recovered=JSON.parse(await readFile(await download.path(),'utf8'))
  assert.deepEqual(recovered,draft)
})

test('A clean stale tab switching map mode cannot overwrite the latest tactical trip',async t=>{
  const {a,b}=await multiTab(t,{mock:fakeSearch})
  const saved=await storedWaypoint(a,'wp_ls_103')
  await b.click('[data-tour=settings]')
  await b.getByText('高德地图',{exact:true}).click()
  await b.getByText('完成',{exact:true}).click()
  assert.deepEqual(await storedWaypoint(a,'wp_ls_103'),saved)
})

test('A fresh pending edit is flushed on navigation before the debounce fires',async t=>{
  const context=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  t.after(()=>context.close())
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
  await context.addInitScript(()=>{
    localStorage.setItem('roadbook_onboarding_v1','skipped')
    const native=window.setTimeout.bind(window)
    window.setTimeout=(fn,ms,...args)=>native(fn,ms===250?10000:ms,...args)
  })
  const a=await context.newPage()
  await a.goto(url)
  await a.waitForSelector('.row')
  await checkIn(a,2).click()
  assert.equal(await a.evaluate(key=>localStorage.getItem(key),tripKey),null)
  await a.goto('about:blank')
  const b=await context.newPage()
  await b.goto(url)
  await b.waitForSelector('.row')
  assert.equal((await storedWaypoint(b,'wp_ls_103')).checkedIn,true)
  assert.equal(await checkIn(b,2).getAttribute('aria-pressed'),'true')
})
