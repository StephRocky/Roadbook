import { tiers } from '../../packages/gifts/contract'
import { cardFor, check, effective, id, minute, Store, type Order, type Params } from './base'
import type { Delivery, PaymentChannel } from './channels'

export class Orders {
  constructor(private db:Store, private pay:PaymentChannel, private mail:Delivery){}
  async requestKey(intent:string){
    check(typeof intent==='string'&&/^[a-f0-9]{32}$/.test(intent),'请求编号无效')
    const digest=await this.db.digest('intent:'+intent)
    return 'L-'+digest.slice(0,27).replaceAll('/','_').replaceAll('+','-')
  }
  async create(owner:string,b:Params) {
    const db=this.db, amount=Number(b.amount), channel=b.channel
    check(tiers.some(t=>t.amount===amount)&&['微信','支付宝'].includes(channel),'请选择支持金额和支付渠道')
    check(b.accept==='yes','请先阅读并确认说明')
    const key=await this.requestKey(b.intent)
    const previous=await db.order(key)
    if(previous){
      check(previous.owner===owner&&previous.amount===amount&&previous.channel===channel,'请求冲突')
      return key
    }
    check(!await db.sql('SELECT paused FROM settings').first('paused'),'暂停新支持，已有订单仍可查询')
    check(!await db.sql("SELECT 1 FROM orders WHERE owner=? AND state IN ('pending','review')",owner).first(),'请先查询上笔订单，勿重复支付')
    await db.sql("INSERT INTO orders(id,owner,amount,channel,created,state) VALUES(?,?,?,?,?,'pending')",key,owner,amount,channel,db.now).run()
    try{await this.pay.prepare({id:key,amount,channel})}
    catch{await db.alert(key,'支付通道创建结果未知')}
    return key
  }
  async issue(o:Order, ref:string|null){
    const db=this.db
    check(o.owner,'订单已脱离邮箱')
    const gift=o.channel==='gift'
    const card=o.card||'RB-'+id().slice(0,16).toUpperCase()
    const issued=o.issued||db.now
    const state=gift?'gift':'paid'
    const item=cardFor({...o,card,issued})
    await db.env.DB.batch([
      db.sql('UPDATE orders SET ref=?,state=?,card=?,issued=? WHERE id=?',ref,state,card,issued,o.id),
      await this.mail.queue(o.owner,gift?'作者赠送':'支持感谢',gift?'请验证此邮箱，在我的支持领取荒野公路。':'谢谢你的支持！已交付荒野公路，验证此邮箱即可恢复。',item,o.id,'deliver:'+o.id)
    ])
  }
  async gift(address:string,note:string) {
    const db=this.db, person=await db.person(address), key='G-'+id()
    await db.env.DB.batch([person.insert,
      db.sql("INSERT INTO orders(id,owner,amount,channel,created,state,note) VALUES(?,?,0,'gift',?,'gift',?)",key,person.owner,db.now,note)])
    await this.issue((await db.order(key))!,null)
    return key
  }
  async reconcile(key:string,proof?:string){
    const db=this.db, o=await db.order(key)
    check(o && o.channel!=='gift','找不到支持订单')
    const t=await this.pay.query(key,proof)
    if(proof!==undefined) check(t && t.status==='paid' && t.ref===proof && proof,'请核对平台已付流水')
    if(!t||t.status==='pending') {
      if(db.now-o.created>45*minute)await db.alert(key,'支付结果持续未知')
      return
    }
    if(t.id!==key||t.merchant!==this.pay.merchant||t.channel!==o.channel||t.amount!==o.amount||!t.ref||
        (o.ref && o.ref!==t.ref)||await db.sql('SELECT 1 FROM orders WHERE ref=? AND id<>?',t.ref,key).first()){
      if(!o.ref) await db.sql("UPDATE orders SET state='review' WHERE id=?",key).run()
      await db.alert(key,'金额、流水或商户冲突')
      check(false,'交易信息冲突，等待人工核实',409)
    }
    if(t.status!=='paid'){
      if(!o.ref && ['failed','cancelled','expired'].includes(t.status)) await db.sql('UPDATE orders SET state=? WHERE id=?',t.status,key).run()
      return
    }
    if(!Number.isInteger(t.refund)||t.refund<o.refund||t.refund>o.amount){
      await db.alert(key,'退款异常')
      check(false,'退款金额异常',409)
    }
    if(!o.owner && !o.ref){
      await db.alert(key,'付款未关联邮箱')
      check(false,'需人工查单')
    }
    if(t.refund===o.amount){
      if(o.state==='refunded')return
      const statements=[db.sql("UPDATE orders SET state='refunded',ref=?,refund=amount,issued=coalesce(issued,?) WHERE id=?",t.ref,db.now,key)]
      statements.push(
        db.sql('UPDATE settings SET generation=hex(randomblob(16))'),
        db.sql('DELETE FROM alerts WHERE target IN (SELECT id FROM mail WHERE target=?)',key),
        db.sql('DELETE FROM mail WHERE target=? AND sent IS NULL',key)
      )
      if(o.owner) statements.push(await this.mail.queue(o.owner,'权益变更','订单已全额退款，不再用于恢复。',null,key,'refund:'+key))
      await db.env.DB.batch(statements)
      return
    }
    if(!o.ref||(!o.card&&o.owner)) {
      try{await this.issue(o,t.ref)}catch(e){await db.alert(key,'交付失败');throw e}
    }
    if(t.refund>o.refund)await db.env.DB.batch([
      db.sql('UPDATE orders SET refund=? WHERE id=?',t.refund,key),
      db.sql('UPDATE settings SET generation=hex(randomblob(16))')
    ])
  }
  async recheck(){
    const db=this.db
    for(const o of await db.rows<Order>("SELECT * FROM orders WHERE state IN ('pending','review') ORDER BY created")){
      try{await this.reconcile(o.id)}catch{if(db.now-o.created>15*minute)await db.alert(o.id,'持续无法核实交易')}
    }
  }
  async repair(o:Order) {
    check(o.owner && (effective(o)||o.state==='gift'),'该订单不具备交付资格')
    if(o.channel==='gift')await this.issue(o,null)
    else await this.reconcile(o.id)
    const fresh=(await this.db.order(o.id))!
    check(fresh.card&&fresh.state!=='refunded','该订单不具备交付资格')
    await (await this.mail.queue(o.owner,'回礼补发',fresh.state==='gift'?'验证邮箱后领取赠送。':'验证邮箱后可重新获取本机授权。',cardFor(fresh),o.id)).run()
  }
}
