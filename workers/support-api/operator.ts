import { check, email, mask, Store, type Order, type Params } from './base'
import type { PaymentChannel } from './channels'
import type { Orders } from './orders'
import { day, tiers } from '../../packages/gifts/contract'

export async function dashboard(db:Store, pay:PaymentChannel, query=''){
  const match=query.trim()
  const byOwner=match.includes('@')?await db.digest('email:'+email(match)):''
  const all=await db.rows<Order>('SELECT * FROM orders ORDER BY created DESC,rowid DESC')
  const associated=match&&!byOwner?await pay.lookup(match):null
  const found=all.filter(o=>o.id===associated||!match||o.id===match||o.ref===match||o.card===match||o.owner===byOwner)
  const rows=await Promise.all(found.map(async ({owner,...o})=>({...o,address:owner?mask(await db.address(owner)):'已注销'})))
  const today=day(db.now)
  const totals=['今日','本月','累计'].map((label,i)=>{
    const range=all.filter(o=>o.issued&&o.ref&&day(o.issued).startsWith(today.slice(0,[10,7,0][i])))
    return {label,amount:range.reduce((n,o)=>n+o.amount-o.refund,0),count:range.filter(o=>o.state==='paid').length,
      refunds:range.reduce((n,o)=>n+o.refund,0),tiers:tiers.map(t=>range.filter(o=>o.state==='paid'&&o.amount===t.amount).length)}
  })
  const jobs=await db.rows<{id:string;kind:string;target:string;sent:number;due:number;attempts:number}>('SELECT id,kind,target,sent,due,attempts FROM mail ORDER BY created DESC')
  const audit=await db.rows<{at:number;action:string;target:string;reason:string;result:string}>('SELECT * FROM audit ORDER BY id DESC')
  return {rows,totals,audit:audit.filter(a=>!match||found.some(o=>o.id===a.target)||a.target===match),
    jobs:jobs.filter(j=>!match||found.some(o=>o.id===j.target)),
    alerts:await db.rows<{kind:string;target:string;at:number;count:number}>('SELECT * FROM alerts ORDER BY at DESC'),
    delivered:all.filter(o=>o.issued&&o.ref&&o.card).length,gifts:all.filter(o=>o.channel==='gift').length,
    paused:!!await db.sql('SELECT paused FROM settings').first('paused')}
}
export async function operate(db:Store, orders:Orders,b:Params) {
  const action=b.action
  check(['赠送','暂停','恢复','重查','人工确认','补交付','重发邮件','投诉','处理异常'].includes(action))
  const reason=b.reason?.trim()
  check(b.confirm===action&&reason&&reason.length<=160&&!/[@\r\n]|\d{6}/.test(reason),'需再次确认并填写原因，勿含邮箱、长数字或换行')
  let target='系统', result='失败'
  try{
    if(action==='赠送')target=await orders.gift(email(b.email),reason)
    else if(['暂停','恢复'].includes(action))await db.sql('UPDATE settings SET paused=?',Number(action==='暂停')).run()
    else if(action==='重发邮件'){
      const job=await db.sql('SELECT id,target,kind FROM mail WHERE id=?',b.key).first<{id:string;target:string|null;kind:string}>()
      check(job,'邮件已清理')
      target=job.target||job.id
      if(job.target&&job.kind!=='权益变更'){
        const order=await db.order(job.target)
        check(order&&['paid','gift'].includes(order.state),'原回礼已失效')
      }
      await db.sql('UPDATE mail SET attempts=0,due=?,sent=NULL,id=lower(hex(randomblob(16))) WHERE id=?',db.now,job.id).run()
      await db.sql('DELETE FROM alerts WHERE target=?',job.id).run()
    }else if(action==='处理异常'){
      const alert=await db.sql('SELECT target FROM alerts WHERE target=? AND kind=?',b.key,b.kind).first<string>('target')
      check(alert,'异常已处理')
      target=alert
      await db.sql('DELETE FROM alerts WHERE target=? AND kind=?',target,b.kind).run()
    }else{
      const o=await db.order(b.key||'')
      check(o,'没有该订单')
      target=o.id
      if(action==='投诉') await db.alert(target,'投诉待处理')
      if(action==='补交付') await orders.repair(o)
      if(action==='重查') await orders.reconcile(target)
      if(action==='人工确认'){
        check(!o.ref&&b.proof,'需未交付订单及平台流水')
        await orders.reconcile(target,b.proof)
        check((await db.order(target))?.state==='paid','未查到有效实付')
      }
    }
    result='已处理'
    return {target}
  }finally{
    await db.sql('INSERT INTO audit(at,action,target,reason,result) VALUES(?,?,?,?,?)',db.now,action,target,reason,result).run()
  }
}
