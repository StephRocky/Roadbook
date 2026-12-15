import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright-core'
import { createServer,preview } from 'vite'
import { serve } from '../../scripts/runtime.mjs'
import { launch } from '../../scripts/apps.mjs'
import { origin } from '../../scripts/paths.mjs'

const ports={main:15271,support:15272,simulator:15273,admin:15274,api:15275}
const link=k=>origin(ports[k])
const click=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
const text=(page,value)=>page.getByText(value,{exact:typeof value==='string'}).first().waitFor()
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('roadbook_appearance_v1')))
const granted=(page,active=true)=>page.waitForFunction(on=>!!localStorage.getItem('roadbook_signed_local_v1')===on,active)
const samples='docs/wip/2026-12-14-voluntary-support/screens/'
const account='traveler@example.test'
async function setup(t){
  const dir=mkdtempSync(tmpdir()+'/rb-browser-')
  const rt=await serve(dir,ports)
  t.after(()=>rt.close())
  for(const k of ['support','simulator','admin']){
    const instance=await launch(k,ports)
    t.after(()=>instance.close())
  }
  process.env.NODE_ENV='development'
  const main=await createServer({define:{__RB_MAIN__:JSON.stringify({...ports,publicKey:rt.keys.publicKey})},
    server:{host:'127.0.0.1',hmr:false,strictPort:true,port:ports.main}})
  await main.listen()
  t.after(()=>main.close())
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const failures=[]
  t.after(()=>assert.deepEqual(failures,[]))
  async function context(){
    const ctx=await browser.newContext({viewport:{width:1360,height:930},reducedMotion:'reduce'})
    ctx.setDefaultTimeout(7000)
    ctx.on('page',page=>page.on('pageerror',e=>failures.push(e.message)))
    await ctx.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url())
      if(url.hostname!=='127.0.0.1'){failures.push(url.hostname);return r.abort()}
      if(url.port===String(ports.api)){
        assert.doesNotMatch(req.postData()||'',/waypoint|local-mock|洛圣都|lng|lat|tripName/)
        assert.ok(!req.headers().referer)
      }
      return r.continue()
    })
    return ctx
  }
  const ctx=await context()
  async function page(name){
    const tab=await ctx.newPage()
    await tab.goto(link(name))
    return tab
  }
  const sim=async(action,body={},status=200)=>{
    const result=await rt.dispatch(action?'/sim/run':'/sim/list',JSON.stringify({action,...body}),{origin:link('simulator'),authorization:'Bearer '+rt.access.SIM})
    assert.equal(result.status,status)
    return JSON.parse(result.body)
  }
  async function shot(tab,file){
    assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,file)
    if(!process.env.RB_SCREENSHOTS)return
    mkdirSync(samples,{recursive:true})
    await tab.bringToFront()
    await tab.evaluate(()=>document.fonts.ready)
    const original=tab.viewportSize()
    if(file!=='03-landscape'){
      await tab.evaluate(()=>scrollTo(0,0))
      for(let i=0;i<3;i++){
        const height=await tab.evaluate(()=>document.documentElement.scrollHeight)
        if(height<=tab.viewportSize().height)break
        await tab.setViewportSize({...original,height})
      }
    }
    await tab.screenshot({path:samples+file+'.png',fullPage:false})
    await tab.setViewportSize(original)
  }
  async function verify(tab,address=account){
    await tab.getByLabel('备份邮箱',{exact:true}).fill(address)
    await click(tab,'发送验证码')
    await text(tab,/已发送至模拟收件箱/)
    const code=(await sim()).inbox[0].text.match(/\d{6}/)[0]
    await tab.getByLabel('邮箱验证码').fill(code)
    await click(tab,'验证邮箱')
    await text(tab,/已验证/)
  }
  return {page,context,ctx,sim,verify,shot,rt}
}

test('A04–05 A08–12 A15 A18–22 Chrome, real Worker and D1 across isolated origins',async t=>{
  const {page,context,ctx,sim,verify,shot,rt}=await setup(t)
  const main=await page('main')
  await click(main,'外观')
  await click(main,'浅色')
  await click(main,'应用落日海岸整套')
  await main.keyboard.press('Escape')
  const before=await saved(main)
  await click(main,'设置')
  const opened=ctx.waitForEvent('page')
  await main.getByRole('link',{name:'自愿支持'}).click()
  const support=await opened
  await text(support,'选一份心意')
  assert.equal(await support.locator('.tiers [aria-pressed=true]').count(),0)
  await shot(support,'01-desktop')
  for(const [width,height,file] of [[375,812,'02-phone'],[667,375,'03-landscape'],[320,667,'04-narrow']]){
    await support.setViewportSize({width,height})
    await shot(support,file)
  }
  await support.setViewportSize({width:1280,height:900})
  await support.locator('summary').click()
  assert.equal(await support.locator('.icons svg').count(),20)
  await shot(support,'10-badges')
  await support.locator('summary').click()
  await click(support,/请作者喝咖啡/)
  await verify(support)
  await support.getByRole('checkbox').check()
  await click(support,/确认支持/)
  await text(support,/等待支付结果/)
  await support.locator('.qr').waitFor()
  const platform=await page('simulator')
  await platform.getByLabel('本次访问凭据').fill(rt.access.SIM)
  await click(platform,'进入模拟中心')
  await click(platform,'支付成功')
  await text(platform,/支持感谢/)
  await text(support,'谢谢你，旅途愉快！')
  await shot(support,'05-thanks')
  await granted(main)
  assert.deepEqual(await saved(main),before)
  const download=support.waitForEvent('download')
  await click(support,'下载纪念卡 PNG')
  const file=await download
  assert.match(file.suggestedFilename(),/^RB-[A-F0-9]{16}\.png$/)
  const png=readFileSync(await file.path())
  assert.equal(png.readUInt32BE(16),1200)
  assert.equal(png.readUInt32BE(20),760)
  const attachment=(await sim()).inbox.find(m=>m.subject==='支持感谢').attachment
  assert.ok(attachment.includes(file.suggestedFilename().slice(0,-4)))
  assert.doesNotMatch(attachment,/¥|token|@|traveler|signature|600 分/)
  assert.equal(await support.locator('section .print img').evaluate(el=>decodeURIComponent(el.src.split(',')[1])),attachment)
  if(process.env.RB_SCREENSHOTS)writeFileSync(samples+'06-card.png',png)
  await click(support,'稍后再说')
  await shot(support,'07-collection')
  assert.deepEqual(await saved(main),before)
  await support.locator('nav button').first().click()
  await click(support,/请作者吃顿漂亮饭/)
  await support.getByRole('checkbox').check()
  await click(support,/确认支持/)
  await text(support,/等待支付结果/)
  await support.close()
  const key=(await sim()).transactions[0].id
  await sim('paid',{key})
  await main.reload()
  await main.waitForFunction(()=>!!localStorage.getItem('roadbook_signed_local_v1'))
  const again=await page('support')
  await text(again,'谢谢你，旅途愉快！')
  await click(again,'立即使用')
  await main.waitForFunction(()=>JSON.parse(localStorage.getItem('roadbook_appearance_v1')).theme==='road')
  assert.deepEqual(await saved(main),{mode:'light',theme:'road',pack:'badges'})
  await text(again,/我的收藏 · 2/)
  await main.keyboard.press('Escape')
  const admin=await page('admin')
  await admin.getByLabel('本次访问凭据').fill(rt.access.ADMIN)
  await click(admin,'进入作者工作台')
  await text(admin,/已交付 2 笔/)
  await shot(admin,'08-admin')
  await click(admin,'赠送回礼')
  await admin.getByLabel('收件邮箱').fill(account)
  await admin.getByLabel(/原因或赠送备注/).fill('旅途纪念')
  await click(admin,'确认赠送')
  await text(admin,/赠送 1 笔/)
  const csv=admin.waitForEvent('download')
  await click(admin,'导出 CSV')
  const table=readFileSync(await (await csv).path(),'utf8')
  assert.ok(table.includes(key)&&!table.includes(account))
  await again.reload()
  await click(again,'我的支持')
  await click(again,'领取赠送')
  await click(again,'稍后再说')
  await text(again,/我的收藏 · 3/)
  await sim('advance',{ms:'61000'})
  const other=await context()
  const fresh=await other.newPage()
  await fresh.goto(link('main'))
  await click(fresh,'外观')
  await click(fresh,'深色')
  await fresh.keyboard.press('Escape')
  const preference=await saved(fresh)
  const restore=await other.newPage()
  await restore.goto(link('support')+'/#mine/dark/road')
  await shot(restore,'11-recover')
  await verify(restore)
  await text(restore,/我的收藏 · 3/)
  await granted(fresh)
  assert.deepEqual(await saved(fresh),preference)
  await click(restore,'退出当前设备')
  await granted(fresh,false)
  assert.deepEqual(await saved(fresh),preference)
  await restore.evaluate(()=>localStorage.clear())
  await fresh.evaluate(()=>localStorage.clear())
  await sim('advance',{ms:'61000'})
  await restore.reload()
  await verify(restore)
  await granted(fresh)
  await other.close()
  await again.locator('nav button').first().click()
  await click(again,/请作者喝咖啡/)
  await again.getByRole('checkbox').check()
  await sim('advance',{ms:String(31*86400000)})
  await click(again,/确认支持/)
  await text(again,/请重新验证邮箱/)
  await click(again,'我的支持')
  await text(again,'恢复、领取与查单')
  assert.equal(await again.evaluate(()=>localStorage.getItem('roadbook.session')),null)
  await granted(main)
  await main.reload()
  await main.waitForSelector('.blip-node.visible path[fill-rule=evenodd]')
  await main.waitForFunction(async()=>!!navigator.serviceWorker.controller && !!(await caches.match(location.origin+'/')))
  await main.waitForSelector('html[data-offline-shell=ready]')
  const misses=await main.evaluate(async()=>{
    const list=performance.getEntriesByType('resource').map(r=>r.name).filter(s=>s.startsWith(location.origin))
    return (await Promise.all(list.map(async url=>await caches.match(url,{ignoreVary:true})?null:url))).filter(Boolean)
  })
  assert.deepEqual(misses,[])
  await ctx.setOffline(true)
  await main.reload({waitUntil:'domcontentloaded'})
  await main.waitForSelector('.blip-node.visible path[fill-rule=evenodd]')
  await shot(main,'09-offline')
  await ctx.setOffline(false)
  await verify(again)
  await text(again,/我的收藏 · 3/)
  assert.equal((await sim()).transactions.length,2)
  const grant=await main.evaluate(()=>localStorage.getItem('roadbook_signed_local_v1'))
  const prod=await preview({preview:{host:'127.0.0.1',port:0}})
  t.after(()=>prod.close())
  const release=await ctx.newPage()
  await release.addInitScript(value=>{
    localStorage.setItem('roadbook_signed_local_v1',value)
    localStorage.setItem('roadbook_support_demo_v2','road')
    localStorage.setItem('roadbook_appearance_v1','{"theme":"road","pack":"badges"}')
  },grant)
  await release.goto(prod.resolvedUrls.local[0])
  await click(release,'外观')
  await release.getByRole('button',{name:'预览荒野公路整套'}).waitFor()
  for(const root of ['dist/assets','support/dist/assets']){
    for(const name of readdirSync(root).filter(n=>n.endsWith('.js'))){
      assert.doesNotMatch(readFileSync(root+'/'+name,'utf8'),/local:access|模拟支付|模拟中心|roadbook_signed_local|\/admin\/act|\/sim\/run|BEGIN PRIVATE KEY/)
    }
  }
})

test('review: lost order response, first closed tab, passive browser, first offline use and reconnect',async t=>{
  const {page,sim,verify,context}=await setup(t)
  const main=await page('main')
  const a=await page('support')
  await click(a,/请作者喝咖啡/)
  await verify(a)
  const ctx=await context()
  const passive=await ctx.newPage()
  await passive.goto(link('main'))
  const b=await ctx.newPage()
  await b.goto(link('support')+'/#mine')
  await sim('advance',{ms:'61000'})
  await verify(b)
  await a.route(link('api')+'/create',async route=>{
    assert.equal((await route.fetch()).status(),200)
    await route.abort()
  })
  await a.getByRole('checkbox').check()
  await click(a,/确认支持/)
  await text(a,/暂时连不上/)
  assert.equal(await a.getByRole('button',{name:/确认支持/}).count(),0)
  await click(a,'重新查单')
  await text(a,/等待支付结果/)
  const orders=(await sim()).transactions
  assert.equal(orders.length,1)
  await a.close()
  await sim('paid',{key:orders[0].id})
  await main.reload()
  await granted(main)
  await b.reload()
  await text(b,/我的收藏 · 1/)
  assert.equal(await b.evaluate(()=>localStorage.getItem('roadbook.device')),null)
  await granted(passive,false)
  await click(b,'恢复到本机')
  await granted(passive)
  await passive.waitForFunction(async()=>{
    const cache=await caches.open('roadbook-shell-v1')
    const urls=(await cache.keys()).map(k=>k.url).join(' ')
    return !!navigator.serviceWorker.controller&&!!(await cache.match(location.origin+'/'))&&urls.includes('IconGalleryModal.vue')&&urls.includes('AppearancePanel.vue')
  })
  await passive.waitForSelector('html[data-offline-shell=ready]')
  await ctx.setOffline(true)
  await passive.reload({waitUntil:'domcontentloaded'})
  await click(passive,'外观')
  await click(passive,'应用荒野公路整套')
  await click(passive,/浏览全部图标/)
  await passive.getByRole('dialog').getByRole('button',{name:/导出.*JSON/}).first().waitFor()
  await ctx.setOffline(false)
  await click(b,'退出当前设备')
  await granted(passive,false)
  assert.equal((await saved(passive)).theme,'city')
  const again=await page('support')
  await text(again,'谢谢你，旅途愉快！')
  await click(again,'稍后再说')
  await again.locator('nav button').first().click()
  await click(again,/支持作者持续开发/)
  await again.getByRole('checkbox').check()
  await click(again,/确认支持/)
  await text(again,/等待支付结果/)
  const key=(await sim()).transactions[0].id
  await sim('conflict',{key},409)
  await click(again,'重新查询')
  await text(again,/待人工核实/)
  assert.equal(await again.locator('.qr').count(),0)
  assert.equal(await again.getByRole('link',{name:/前往模拟支付/}).count(),0)
})

test('review: merge two pending orders, choose each exact payment, then erase',async t=>{
  const {page,sim,verify,context}=await setup(t)
  const a=await page('support')
  const other=await context(),b=await other.newPage()
  await b.goto(link('support'))
  const target='next@example.test'
  for(const [tab,address,name] of [[a,account,/请作者喝咖啡/],[b,target,/支持作者持续开发/]]){
    await click(tab,name)
    await verify(tab,address)
    await tab.getByRole('checkbox').check()
    await click(tab,/确认支持/)
    await text(tab,/等待支付结果/)
  }
  const entries=(await sim()).transactions
  assert.equal(entries.length,2)
  await other.close()
  await sim('advance',{ms:'61000'})
  await click(a,'我的支持')
  await click(a,'更换邮箱')
  await a.getByLabel('新邮箱',{exact:true}).fill(target)
  async function fillCode(label){
    const field=a.getByLabel(label,{exact:true})
    const group=field.locator('../..')
    await click(group,'发送验证码')
    await group.getByRole('button',{name:/秒后重发/}).waitFor()
    const code=(await sim()).inbox[0].text.match(/\d{6}/)[0]
    await field.fill(code)
  }
  await fillCode('当前邮箱验证码')
  await fillCode('新邮箱验证码')
  await click(a,'确认更换并合并')
  await text(a,/已更换邮箱/)
  for(const entry of entries){
    const card=a.locator('.record').filter({hasText:entry.id})
    await click(card,'查看支付进度')
    assert.equal(await a.getByRole('link',{name:/前往模拟支付/}).getAttribute('href'),link('simulator')+'/#'+entry.id)
    await text(a,'等待支付结果 · ¥'+entry.amount/100)
    await click(a,'我的支持')
  }
  for(const entry of entries)await sim('cancelled',{key:entry.id})
  await sim('advance',{ms:'61000'})
  await click(a,'注销')
  await fillCode('当前邮箱验证码')
  a.once('dialog',dialog=>dialog.accept())
  await click(a,'确认永久注销')
  await text(a,'已注销。')
  assert.equal((await sim()).transactions.length,0)
})
