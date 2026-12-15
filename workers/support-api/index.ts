import { check, Failure, Store, type Env, type Params } from './base'
import { Delivery } from './channels'
import { Orders } from './orders'
import { Identity } from './identity'
import { dashboard, operate } from './operator'
import { Sandbox } from '../../tools/simulator/provider'

async function route(req:Request,env:Env) {
  check(env.STAGE==='local' && env.GATE && req.headers.get('x-gate')===env.GATE,'禁止访问',403)
  const db=new Store(env)
  const [user,admin,sim]=env.ORIGINS.split(',')
  const origin=req.headers.get('origin')
  const path=new URL(req.url).pathname
  const token=req.headers.get('authorization')?.replace(/^Bearer /,'')||''
  const b=await req.json() as Params
  check(b && typeof b==='object' && !Array.isArray(b) && Object.values(b).every(x=>typeof x==='string'&&x.length<=512))
  const provider=new Sandbox(db), delivery=new Delivery(db,provider)
  const identity=new Identity(db,provider,delivery), orders=new Orders(db,provider,delivery)
  db.now+=Number(await db.sql('SELECT offset FROM settings').first('offset'))
  async function handle(){
    if(path==='/tick'&&!origin){
      await orders.recheck()
      await identity.clean()
      return {}
    }
    if(path.startsWith('/sim/')){
      check(origin===sim&&env.SIM&&token===env.SIM,'模拟中心未授权',403)
      if(path==='/sim/run'){await provider.run(b,orders);await identity.clean();return {}}
      check(path==='/sim/list')
      return provider.snapshot()
    }
    if(path.startsWith('/admin/')){
      check(origin===admin&&env.ADMIN&&token===env.ADMIN,'管理端未授权',403)
      if(path==='/admin/act')return operate(db,orders,b)
      check(path==='/admin/list')
      return dashboard(db,provider,b.query)
    }
    check(origin===user,'来源不允许',403)
    if(path==='/status')return {paused:!!await db.sql('SELECT paused FROM settings').first('paused')}
    if(path==='/send')return identity.send(b,req.headers.get('x-source')||'local',token)
    if(path==='/verify')return identity.start(b.email,b.code)
    const session=await identity.session(token)
    if(path==='/change')return identity.change(session,b)
    if(path==='/erase'){await identity.erase(session,b);return {}}
    if(path==='/logout'){await db.sql('DELETE FROM sessions WHERE token=?',session.token).run();return {}}
    if(path==='/lookup'){
      const order=await db.order(await orders.requestKey(b.intent))
      return {key:order?.owner===session.owner?order.id:null}
    }
    if(path==='/create')return {key:await orders.create(session.owner,b)}
    if(path==='/claim'||path==='/query'){
      const o=await db.order(b.key||'')
      check(o&&o.owner===session.owner,'没有该订单',404)
      if(path==='/claim'){
        check(o.state==='gift'&&o.card,'没有待领取的赠送')
        await db.sql('UPDATE orders SET claimed=coalesce(claimed,?) WHERE id=?',db.now,o.id).run()
      }else await orders.reconcile(o.id)
    }else check(path==='/me','找不到接口',404)
    return identity.portfolio(session)
  }
  const data=await handle()
  if(!['/me','/admin/list','/sim/list','/status'].includes(path))await delivery.flush()
  return data
}
export default {
  async fetch(req:Request,env:Env){
    try{return Response.json(await route(req,env))}
    catch(e){
      return e instanceof Failure?Response.json({error:e.message},{status:e.status}):
        Response.json({error:'支持服务暂时不可用，若已付款请勿重复支付。'},{status:503})
    }
  }
}
