// Isolated profiles and a loopback production preview. Block every non-local request.
import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash,generateKeyPairSync,sign } from 'node:crypto'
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
  await page.waitForSelector('.poster-img',{timeout:15000})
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
  await page.waitForSelector('.poster-img',{timeout:15000})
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
      `window.AMap={Map:class {on(){} destroy(){} getZoom(){return 12} setMapStyle(style){window.appliedStyle=style}}}; window[${JSON.stringify(name)}]()`})
  })
  await page.click('[data-tour=settings]')
  await page.fill('input[placeholder*="Web 端"]','test-amap')
  await page.getByText('高德地图',{exact:true}).click()
  await page.waitForFunction(()=>window.AMap?.Map)
  await page.getByText('完成',{exact:true}).click()
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  assert.ok(await page.evaluate(()=>Boolean(window.AMap?.Map)))
  await page.click('[title="切换深浅主题"]')
  await page.waitForFunction(()=>window.appliedStyle==='amap://styles/whitesmoke')
  await click(page,'外观')
  await pressed(page,'浅色')
  await click(page,'深色')
  await page.waitForFunction(()=>window.appliedStyle==='amap://styles/grey')
  await close(page)
  await page.getByText(/AMAP 深色地图/).waitFor()
})

const button = (page,name) => page.getByRole('button',{name,exact:typeof name === 'string'})
const click = (page,name) => button(page,name).click()
const close = page => page.keyboard.press('Escape')
const saved = page => page.evaluate(()=>JSON.parse(localStorage.getItem('roadbook_appearance_v1')))
const pressed = async (page,name) => assert.equal(await button(page,name).getAttribute('aria-pressed'),'true')
async function download(page,name) {
  const [file] = await Promise.all([page.waitForEvent('download'), click(page,name)])
  assert.equal(await file.failure(),null)
  return readFile(await file.path())
}

test('Appearance fits long stop names and restores keyboard focus across screen sizes', async t=>{
  const page = await visit(t)
  await upload(page,Buffer.from('# 很长的行程名称\n> 站点: 呼和浩特大草原与阿拉善沙漠旅行 [市级] 2026-12-01\n## Day 1 - 2026-12-01 旅行\n- [ ] 景点 (111.70,40.84)'))
  await page.waitForSelector('.modal-backdrop',{state:'detached'})
  for (const [width,height] of [[1280,800],[320,568],[375,667],[667,375],[844,390]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    for (const name of ['外观','设置']) {
      assert.ok(await button(page,name).evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0 && r.right<=innerWidth && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }),name+width)
    }
    await button(page,'外观').press('Enter')
    await button(page,'恢复默认搭配').scrollIntoViewIfNeeded()
    assert.ok(await button(page,'恢复默认搭配').evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.bottom<=innerHeight && r.right<=innerWidth && el.parentElement.scrollWidth<=el.parentElement.clientWidth
    }))
    await close(page)
    await page.waitForFunction(()=>document.activeElement.title==='外观')
  }
})

test('Free choices, individual resets, system brightness, and settings drafts are independent',async t=>{
  const page = await visit(t,{mock:()=>localStorage.setItem('waypoint_gta_settings_v1','{"mapTheme":"light"}')})
  const secrets = () => page.evaluate(()=>localStorage.getItem('waypoint_gta_secrets_v1'))
  const before = await secrets()
  await click(page,'设置')
  await page.getByLabel('DeepSeek API Key').fill('not-saved')
  assert.equal(await page.getByText(/底图主题|浏览图标包/).count(),0)
  await click(page,'前往外观')
  await pressed(page,'浅色')
  await click(page,'应用落日海岸整套')
  await click(page,'重置主题')
  assert.deepEqual(await saved(page),{mode:'light',theme:'city',pack:'stamps'})
  await click(page,/^落日海岸/)
  await click(page,'重置图标包')
  assert.deepEqual(await saved(page),{mode:'light',theme:'coast',pack:'icons'})
  await click(page,'恢复默认搭配')
  await click(page,'跟随系统')
  const brightness = mode => page.waitForFunction(m=>document.documentElement.dataset.theme===m,mode)
  await page.emulateMedia({colorScheme:'dark'})
  await brightness('dark')
  await page.emulateMedia({colorScheme:'light'})
  await brightness('light')
  await close(page)
  await page.waitForFunction(()=>document.activeElement.textContent==='前往外观')
  assert.equal(await page.getByLabel('DeepSeek API Key').inputValue(),'not-saved')
  await click(page,'取消')
  await click(page,'切换深浅主题')
  await brightness('dark')
  await page.emulateMedia({colorScheme:'dark'})
  await page.emulateMedia({colorScheme:'light'})
  await click(page,'外观')
  await pressed(page,'深色')
  await click(page,/^沿途印章/)
  await close(page)
  await page.reload()
  await brightness('dark')
  assert.deepEqual(await saved(page),{mode:'dark',theme:'city',pack:'stamps'})
  assert.equal(await secrets(),before)
  await page.getByText(/离线地图/).waitFor()
})

test('Production ignores copied demo credentials and restricts preview-only resources', async t=>{
  const page = await visit(t,{mock:()=>{
    localStorage.setItem('roadbook_support_demo_v1','{"coast":true,"stamps":true}')
    localStorage.setItem('roadbook_support_demo_v2','road')
    if (!localStorage.getItem('roadbook_appearance_v1')) localStorage.setItem('roadbook_appearance_v1','{"theme":"road","pack":"badges","mode":"dark"}')
    window.copies=[]
    navigator.clipboard.writeText=async value=>window.copies.push(value)
  }})
  await click(page,'设置')
  await page.getByText('支持者专属 · 敬请期待').waitFor()
  assert.equal(await button(page,/模拟支持|重置模拟支持/).count(),0)
  await close(page)
  await click(page,'外观')
  await pressed(page,/^经典都市/)
  await pressed(page,/^城市地标/)
  await click(page,/^荒野公路/)
  await pressed(page,/^城市地标/)
  await click(page,/^沿途印章/)
  await pressed(page,/^荒野公路/)
  await click(page,'退出预览')
  await pressed(page,/^经典都市/)
  await click(page,/^荒野徽章/)
  await pressed(page,/^经典都市/)
  await click(page,/^浏览全部图标/)
  await click(page,'交通枢纽')
  await page.getByLabel('搜索图标').fill('airport')
  await click(page,'未打卡')
  await pressed(page,'未打卡')
  const locked = button(page,/仅供预览/)
  assert.equal(await locked.count(),1)
  assert.ok(await locked.isDisabled())
  assert.ok(await button(page,/导出图标包/).isDisabled())
  await button(page,'关闭').press('Tab')
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.evaluate(()=>window.copies),[])
  await page.getByRole('heading',{name:/沿途印章/}).waitFor()
  await checkGallery(page,/stroke-dasharray/)
  await close(page)
  await close(page)
  await page.reload()
  await page.waitForSelector('.blip-node.visible[transform]')
  assert.equal(await button(page,'退出预览').count(),0)
  await click(page,'外观')
  await pressed(page,/^沿途印章/)
})

async function checkGallery(page,pattern) {
  await button(page,/复制 SVG/).first().press('Enter')
  const copy = await page.evaluate(()=>window.copies.at(-1))
  assert.match(copy,pattern)
  const icons = JSON.parse(await download(page,/导出图标包/))
  assert.equal(new Set(icons.map(i=>i.key)).size,20)
  assert.ok(icons.every(i=>pattern.test(i.svgChecked) && i.svgChecked!==i.svgUnchecked))
  assert.ok(icons.some(i=>[i.svgChecked,i.svgUnchecked].includes(copy)))
}

async function posters(page,templates=['晴昼','月夜','海岸邮笺']) {
  await page.click('[title="导出海报"]')
  const images=[],files=new Set()
  for(const name of templates) {
    await click(page,name)
    await page.waitForSelector('.poster-img',{timeout:15000})
    const preview = await page.locator('.poster-img').evaluate(async el=>{
      await el.decode()
      const blob=await (await fetch(el.src)).arrayBuffer()
      return {hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',blob))),size:[el.naturalWidth,el.naturalHeight]}
    })
    const bytes = await download(page,'下载 PNG')
    const hash = createHash('sha256').update(bytes).digest()
    assert.deepEqual([...hash],preview.hash)
    files.add(hash.toString('hex'))
    const result = await page.evaluate(async ({data,name})=>{
      const bitmap=await createImageBitmap(new Blob([Uint8Array.fromBase64(data)],{type:'image/png'}))
      const size=[bitmap.width,bitmap.height]
      const c = new OffscreenCanvas(...size).getContext('2d',{willReadFrequently:true})
      c.drawImage(bitmap,0,0)
      bitmap.close()
      // Compare the actual icon column on demo Day 1. Separate renders can round
      // anti-aliased title pixels differently. The postcard adds a 240 px letterhead.
      const icons=c.getImageData(646,(name==='海岸邮笺'?240:0)+1549,61,900).data
      return {size, icons:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',icons)))}
    },{data:bytes.toString('base64'),name})
    assert.deepEqual(result.size,preview.size)
    images.push(result.icons.join(','))
  }
  await close(page)
  assert.equal(files.size,templates.length)
  return images
}

test('Trial badges reach the list, map and picker but all three PNGs keep saved stamps',async t=>{
  const page = await visit(t)
  await click(page,'外观')
  await click(page,/^沿途印章/)
  await close(page)
  const baseline = await posters(page)
  await click(page,'外观')
  await click(page,'预览荒野公路整套')
  await close(page)
  for(const selector of ['.symbol','.blip-node']) assert.ok(await page.locator(selector+' path[fill-rule=evenodd]').count())
  await page.click('[title=更换图标]')
  await page.getByRole('heading',{name:/选择图标/}).waitFor()
  assert.equal(await page.getByRole('dialog').locator('path[fill-rule=evenodd]').count(),20)
  await close(page)
  assert.deepEqual(await posters(page),baseline)
  assert.deepEqual(await saved(page),{mode:'dark',theme:'city',pack:'stamps'})
  await page.reload()
  await page.waitForSelector('.blip-node.visible circle[stroke-dasharray]')
  assert.equal(await button(page,'退出预览').count(),0)
})

test('Local gift unlock is optional, can be mixed, and resets only exclusive choices',async t=>{
  const previous=process.env.NODE_ENV
  process.env.NODE_ENV='development'
  t.after(()=>{process.env.NODE_ENV=previous})
  // A separate throwaway issuer exercises the same offline verifier without a payment server.
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
  const main=15171,support=15172
  const config={main,support,publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64')}
  const dev=await createServer({define:{__RB_MAIN__:JSON.stringify(config)},server:{host:'127.0.0.1',port:main,strictPort:true,hmr:false}})
  await dev.listen()
  t.after(()=>dev.close())
  const base=dev.resolvedUrls.local[0]
  async function deliver(target,enable=true,apply=false){
    const data=JSON.stringify({stage:'local',series:'road'})
    const grant={data,signature:sign('sha256',Buffer.from(data),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')}
    await target.route('http://127.0.0.1:'+support+'/bridge.html',r=>r.fulfill({contentType:'text/html',body:'<body>relay</body>'}))
    await target.locator('iframe[hidden]').evaluate((f)=>{f.src=f.src})
    const frame=target.frameLocator('iframe[hidden]').locator('body')
    await frame.getByText('relay').waitFor({state:'attached'})
    await frame.evaluate((_,msg)=>parent.postMessage(msg,'http://127.0.0.1:15171'),
      {type:'roadbook.authorization',grant:enable?grant:null,stamp:Math.random().toString(),apply})
    await target.waitForFunction(on=>!!localStorage.getItem('roadbook_signed_local_v1')===on,enable)
  }
  const stale=await visit(t,{base,mock:()=>{
    if(self!==top)return
    if (!localStorage.getItem('roadbook_appearance_v1')) {
      localStorage.setItem('roadbook_appearance_v1','{"theme":"road","pack":"stamps","mode":"dark"}')
      localStorage.setItem('roadbook_support_demo_v2','broken')
    }
  }})
  await click(stale,'设置')
  await deliver(stale)
  await stale.reload()
  await click(stale,'外观')
  await pressed(stale,/^经典都市/)
  await pressed(stale,/^沿途印章/)
  await button(stale,'应用荒野公路整套').waitFor()
  const page=await visit(t,{base,width:375,height:780,mock:()=>{
    if(self!==top)return
    localStorage.setItem('roadbook_support_demo_v1','{"coast":true,"stamps":true}')
    window.copies=[]
    navigator.clipboard.writeText=async value=>window.copies.push(value)
  }})
  const unlock=async(apply=false)=>{
    await click(page,'设置')
    await page.getByRole('link',{name:'自愿支持'}).waitFor()
    await deliver(page,true,apply)
  }
  const reset=()=>deliver(page,false)
  await click(page,'外观')
  await click(page,'浅色')
  await click(page,'应用落日海岸整套')
  await close(page)
  const original=await saved(page)
  const baseline=await posters(page,['海岸邮笺'])
  await unlock()
  assert.deepEqual(await saved(page),original)
  await close(page)
  await page.reload()
  await click(page,'外观')
  await pressed(page,/^落日海岸/)
  await pressed(page,/^沿途印章/)
  await click(page,/^荒野徽章/)
  await click(page,/^浏览全部图标/)
  await checkGallery(page,/fill-rule="evenodd"/)
  await close(page)
  await close(page)
  assert.notDeepEqual(await posters(page,['海岸邮笺']),baseline)
  await page.setViewportSize({width:844,height:390})
  await click(page,'设置')
  await reset()
  assert.deepEqual(await saved(page),{...original,pack:'icons'})
  await close(page)
  await unlock(true)
  await close(page)
  await page.reload()
  await page.waitForSelector('.blip-node.visible path[fill-rule=evenodd]')
  assert.deepEqual(await saved(page),{mode:'light',theme:'road',pack:'badges'})
  await click(page,'外观')
  await click(page,'恢复默认搭配')
  await click(page,'应用荒野公路整套')
  await click(page,/^沿途印章/)
  await close(page)
  await click(page,'设置')
  await reset()
  assert.deepEqual(await saved(page),{...original,theme:'city'})
  assert.equal(await page.evaluate(()=>localStorage.getItem('roadbook_support_demo_v2')),null)
})

test('Broken records and unavailable storage leave usable session controls',async t=>{
  const page=await visit(t,{mock:()=>{
    localStorage.setItem('roadbook_appearance_v1','{broken')
    localStorage.setItem('roadbook_support_demo_v2','{broken')
    Storage.prototype.setItem=()=>{throw new Error('blocked')}
  }})
  await click(page,'外观')
  await pressed(page,/^经典都市/)
  await click(page,'应用落日海岸整套')
  await page.getByRole('alert').filter({hasText:/未能保存/}).waitFor()
  await pressed(page,/^沿途印章/)
  await click(page,'预览荒野公路整套')
  await close(page)
  await click(page,'退出预览')
  await page.waitForSelector('.blip-node.visible circle[stroke-dasharray]')
})

test('Appearance leaves Markdown and check-ins portable across all three sample trips',async t=>{
  const page=await visit(t,{reducedMotion:'no-preference'})
  const markdown=async()=>{
    await page.click('[data-tour=markdown]')
    const file=await download(page,'下载 .md')
    await close(page)
    return file
  }
  for(const file of ['北京边界值测试行程','厦门泉州福州三城行程','新疆省级环线行程']){
    await upload(page,'docs/'+file+'.md')
    await page.waitForSelector('.modal-backdrop',{state:'detached'})
    const before=await markdown()
    await click(page,'外观')
    await click(page,'应用落日海岸整套')
    await click(page,'预览荒野公路整套')
    await close(page)
    assert.deepEqual(await markdown(),before)
    await page.click('[title=更换图标]')
    await click(page,'出片机位 / 摄影')
    await click(page,'确定')
    await page.locator('.index').first().click()
    await click(page,'退出预览')
    const altered=await markdown()
    assert.match(altered.toString().split('\n').find(line=>line.startsWith('- ')),/#photo/)
    await upload(page,altered)
    await page.waitForSelector('.modal-backdrop',{state:'detached'})
    assert.deepEqual(await markdown(),altered)
    await page.click('[title=点亮重播]')
    await page.click('.tabs>div:nth-child(2) button')
    await page.waitForFunction(()=>document.querySelectorAll('.blip-node.visible[transform]').length===document.querySelectorAll('.row').length)
  }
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
