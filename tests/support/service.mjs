import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { runtime } from '../../scripts/runtime.mjs'

test('Local Worker, D1 and scoped origins',async t=>{
  const r=await runtime(mkdtempSync(tmpdir()+'/rb-service-'))
  t.after(()=>r.close())
  const request=async(path,b={},auth='',n=0,status=200)=>{
    const res=await r.dispatch(path,JSON.stringify(b),{origin:r.origins[n],authorization:'Bearer '+auth})
    assert.equal(res.status,status,path+' '+(res.status===status?'':JSON.parse(res.body).error))
    return JSON.parse(res.body)
  }
  assert.equal((await request('/status')).paused,false)
  await request('/admin/list',{},r.access.ADMIN,0,403)
  await request('/admin/list',{},r.access.SIM,1,403)
  await request('/sim/list',{},'',2,403)
  await request('/me',{},'',0,401)
})

import { createPublicKey,verify } from 'node:crypto'
import { migrate } from '../../scripts/runtime.mjs'
import { snapshot, encrypt, decrypt, restore } from '../../scripts/archive.mjs'
function clients(r){
  async function call(path,b={},auth='',n=0,status=200){
    const res=await r.dispatch(path,JSON.stringify(b),{origin:r.origins[n],authorization:'Bearer '+auth})
    assert.equal(res.status,status,path+' '+(res.status===status?'':JSON.parse(res.body).error))
    return JSON.parse(res.body)
  }
  const sim=(action,body={},status)=>call(action?'/sim/run':'/sim/list',{action,...body},r.access.SIM,2,status)
  const admin=(action,body={},status)=>call(action?'/admin/act':'/admin/list',{action,confirm:action,reason:'模拟平台核实',...body},r.access.ADMIN,1,status)
  const advance=ms=>sim('advance',{ms:String(ms)})
  async function send(email,purpose='login',token=''){
    const res=await call('/send',{email,purpose},token)
    if(res.challenge){
      const [a,b]=res.challenge.split(' + ')
      await call('/send',{email,purpose,answer:String(+a+parseInt(b))},token)
    }
    return (await sim()).inbox[0].text.match(/\d{6}/)[0]
  }
  const login=async email=>(await call('/verify',{email,code:await send(email)})).token
  const order=async(token,amount=600,channel='微信',intent=crypto.randomUUID().replaceAll('-',''))=>
    (await call('/create',{amount:String(amount),channel,accept:'yes',intent},token)).key
  return {call,sim,admin,advance,send,login,order}
}
async function init(t){
  const r=await runtime(mkdtempSync(tmpdir()+'/rb-local-'))
  t.after(()=>r.close())
  return {...clients(r),r}
}
const email='traveler@example.test'
test('A03 OTP expiry, resend, one use, five failures, limits and cleanup',async t=>{
  const {call,send,advance,r}=await init(t)
  const verify=(code,status)=>call('/verify',{email,code},'',0,status)
  const first=await send(email)
  await call('/send',{email,purpose:'login'},'',0,429)
  const wrong=first==='000000'?'000001':'000000'
  for(let i=0;i<5;i++)await verify(wrong,400)
  await verify(first,400)
  await advance(61000)
  const second=await send(email)
  await advance(601000)
  await verify(second,400)
  const third=await send(email)
  await advance(61000)
  const next=await send(email)
  if(third!==next)await verify(third,400)
  const {token}=await verify(next)
  await verify(next,400)
  assert.ok(!(await r.db.prepare('SELECT address FROM people').first()).address.includes(email))
  await advance(31*86400000)
  await call('/me',{},token,0,401)
  for(const table of ['people','codes','sends','sessions','inbox'])assert.equal(await r.db.prepare('SELECT 1 FROM '+table).first(),null)
})
test('A02 A04 A06–08 A14 A16 A22 channel evidence, delivery, duplicates, pause and refunds',async t=>{
  const {call,sim,admin,login,order,advance,r}=await init(t)
  const a=await login(email),b=await login('other@example.test')
  const me=()=>call('/me',{},a)
  const create={intent:crypto.randomUUID().replaceAll('-',''),channel:'微信',accept:'yes',amount:'600'}
  await call('/create',{...create,amount:'601'},a,0,400)
  for(const action of ['failed','cancelled','delayed']){
    const key=await order(a)
    await call('/query',{key},b,0,404)
    await call('/create',create,a,0,400)
    await sim(action,{key})
    if(action!=='delayed'){assert.equal((await me()).orders[0].state,action);continue}
    assert.equal((await me()).grant,undefined)
    await admin('暂停')
    await call('/create',create,b,0,400)
    await advance(16000)
    assert.ok((await me()).grant)
    await admin('恢复')
    await sim('full',{key})
    assert.equal((await me()).grant,undefined)
  }
  const keys=[]
  for(const amount of [600,1800,3000]){
    const key=await order(a,amount,amount===1800?'支付宝':'微信')
    keys.push(key)
    await sim('paid',{key})
    await Promise.all([sim('repeat',{key}),sim('repeat',{key}),call('/query',{key},a)])
    const {grant}=await me()
    assert.equal(JSON.parse(grant.data).series,'road')
    const pub=createPublicKey({key:Buffer.from(r.keys.publicKey,'base64'),type:'spki',format:'der'})
    assert.ok(verify('sha256',Buffer.from(grant.data),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(grant.signature,'base64')))
  }
  const msgs=(await sim()).inbox.filter(m=>m.subject==='支持感谢')
  assert.equal(msgs.length,4)
  assert.equal(new Set(msgs.map(m=>m.attachment)).size,4)
  assert.ok(msgs.every(m=>/RB-[A-F0-9]{16}/.test(m.attachment)&&!/example|@|¥|signature|token/.test(m.attachment)))
  assert.deepEqual((await admin()).totals[0].tiers,[1,1,1])
  await sim('partial',{key:keys[0]})
  for(const key of keys.slice(1))await sim('full',{key})
  assert.ok((await me()).grant)
  assert.equal((await admin()).totals[2].amount,300)
  await sim('full',{key:keys[0]})
  assert.equal((await me()).grant,undefined)
  assert.equal((await admin()).totals[2].count,0)
  assert.ok(!(await call('/me',{},b)).orders.length)
})
test('A13 A15 A22 gift, audited intervention, alerts, exhausted mail, merge and erasure',async t=>{
  const {admin,sim,call,advance,order,login,send,r}=await init(t)
  const other='receiver@example.test'
  const a=await login(email),b=await login(other)
  const key=await order(a)
  await admin('人工确认',{key,proof:'wrong'},400)
  await sim('conflict',{key},409)
  assert.equal((await call('/me',{},a)).grant,undefined)
  assert.ok((await admin()).alerts.length)
  await sim('fault')
  await sim('manual',{key})
  const proof=(await sim()).transactions[0].ref
  assert.equal((await admin('',{query:proof})).rows[0].id,key)
  await admin('人工确认',{key,proof})
  await admin('人工确认',{key,proof},400)
  for(const minutes of [2,3,5])await advance(minutes*60000)
  assert.ok((await admin()).alerts.some(x=>x.kind==='邮件重试耗尽'))
  assert.ok((await call('/me',{},a)).grant)
  await sim('fault')
  await admin('重发邮件',{key:(await admin()).jobs[0].id})
  await admin('补交付',{key})
  await admin('投诉',{key})
  await admin('处理异常',{key,kind:'投诉待处理'})
  const {target}=await admin('赠送',{email:other})
  assert.equal((await call('/me',{},b)).grant,undefined)
  await call('/claim',{key:target},a,0,404)
  assert.ok((await call('/claim',{key:target},b)).grant)
  const report=await admin()
  assert.equal(report.totals[0].amount,600)
  assert.equal(report.gifts,1)
  assert.ok(report.audit.some(x=>x.result==='失败'))
  assert.ok(!JSON.stringify(report).includes(email))
  for(const query of [key,proof,email,report.rows.find(o=>o.id===key).card])assert.equal((await admin('',{query})).rows.length,1)
  const code=await send(email,'old',a)
  const next=await send(other,'new',a)
  const change={email:other,code,next,confirm:'MERGE'}
  await call('/change',{...change,next:'wrong'},a,0,400)
  const {token}=await call('/change',change,a)
  for(const old of [a,b])await call('/me',{},old,0,401)
  assert.equal((await call('/me',{},token)).orders.length,2)
  await advance(61000)
  assert.equal((await call('/me',{},await login(email))).grant,undefined)
  const del=await send(other,'delete',token)
  await call('/erase',{code:del},token,0,400)
  await call('/erase',{code:del,confirm:'DELETE'},token)
  await call('/me',{},token,0,401)
  const tx=await r.db.prepare('SELECT * FROM orders').first()
  assert.equal(tx.owner,null);assert.equal(tx.card,null)
  assert.equal((await call('/me',{},await login(other))).grant,undefined)
  await sim('reset',{},400)
})
test('A17 migrations, authenticated snapshots, rotation barrier and fresh D1 restoration',async t=>{
  const dir=mkdtempSync(tmpdir()+'/rb-backup-')
  const rt=await runtime(dir,undefined,1)
  t.after(()=>rt.close())
  const {login,order,sim,call,advance,send}=clients(rt)
  const token=await login(email),key=await order(token)
  await sim('paid',{key})
  await migrate(rt.db)
  await migrate(rt.db)
  assert.equal((await rt.db.prepare('SELECT count(*) n FROM migrations').first()).n,2)
  const snap=await snapshot(rt)
  assert.ok(!JSON.stringify(snap).includes(email))
  const pass='synthetic backup password',kp='separate key password'
  const backup=encrypt(snap,pass),keys=decrypt(encrypt(rt.keys,kp),kp)
  const generation=snap.rows.settings[0].generation
  const dest=dir+'/restore'
  assert.throws(()=>decrypt(backup,kp))
  assert.deepEqual(await restore(dest,decrypt(backup,pass),keys,generation),{orders:1,people:1})
  const copy=await runtime(dest)
  try{
    const c=clients(copy)
    await c.call('/me',{},token,0,401)
    const who=await c.login(email)
    assert.equal((await c.call('/me',{},who)).orders[0].card.number,snap.rows.orders[0].card)
  }finally{await copy.close()}
  backup[50]^=1
  assert.throws(()=>decrypt(backup,pass))
  await assert.rejects(restore(dir+'/expired',{...snap,created:0},keys,generation),/过期/)
  await advance(61000)
  await call('/erase',{code:await send(email,'delete',token),confirm:'DELETE'},token)
  const current=(await snapshot(rt)).rows.settings[0].generation
  await assert.rejects(restore(dir+'/deleted',snap,keys,current),/旧备份/)
})

import { symlinkSync,readFileSync } from 'node:fs'
import { external } from '../../scripts/paths.mjs'

test('review: real paths, refund barrier, suppressed stale mail, idempotent creation',async t=>{
  const dir=mkdtempSync(tmpdir()+'/rb-barrier-')
  symlinkSync(process.cwd(),dir+'/alias')
  assert.throws(()=>external(dir+'/alias/public/outside/keys.json'),/仓库外/)
  const r=await runtime(dir)
  t.after(()=>r.close())
  const {call,sim,login,admin,order,advance}=clients(r)
  const token=await login(email)
  const intent=crypto.randomUUID().replaceAll('-','')
  const key=await order(token,600,'微信',intent)
  await sim('fault')
  await sim('paid',{key})
  assert.equal(await order(token,600,'微信',intent),key)
  assert.equal((await call('/lookup',{intent},token)).key,key)
  await admin('补交付',{key})
  const jobs=(await admin()).jobs
  assert.equal(jobs.length,2)
  const before=await snapshot(r)
  await sim('full',{key})
  const barrier=readFileSync(dir+'/generation','utf8')
  assert.notEqual(barrier,before.rows.settings[0].generation)
  await assert.rejects(restore(dir+'/bad',before,r.keys,barrier),/旧备份/)
  for(const job of jobs)await admin('重发邮件',{key:job.id},400)
  await sim('fault')
  await advance(61000)
  assert.deepEqual((await sim()).inbox.map(m=>m.subject),['权益变更'])
  const after=await snapshot(r)
  await restore(dir+'/safe',after,r.keys,barrier)
  assert.equal(readFileSync(dir+'/safe/generation','utf8'),barrier)
  const key2=await order(token)
  await sim('paid',{key:key2})
  const sent=(await admin()).jobs.find(j=>j.target===key2)
  await sim('full',{key:key2})
  await admin('重发邮件',{key:sent.id},400)
})
