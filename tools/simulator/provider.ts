import { check, daily, email, id, mask, minute, Store, type Params } from '../../workers/support-api/base'
import type { PaymentChannel, MailChannel, Message, Transaction } from '../../workers/support-api/channels'
import type { Orders } from '../../workers/support-api/orders'

export class Sandbox implements PaymentChannel,MailChannel {
  merchant='local-roadbook'
  constructor(private db:Store){}
  async prepare(t:Pick<Transaction,'id'|'channel'|'amount'>){
    await this.db.sql("INSERT INTO platform(id,merchant,amount,channel,status,ref,due) VALUES(?,?,?,?,'pending',?,?)",
      t.id,this.merchant,t.amount,t.channel,'P-'+id(),this.db.now+30*minute).run()
  }
  lookup(ref:string){
    return this.db.sql('SELECT id FROM platform WHERE ref=? AND merchant=?',ref,this.merchant).first<string>('id')
  }
  async query(key:string,proof?:string){
    const db=this.db
    await db.sql("UPDATE platform SET status=CASE status WHEN 'delayed' THEN 'paid' ELSE 'expired' END,due=NULL WHERE id=? AND status IN ('pending','delayed') AND due<=?",key,db.now).run()
    const t=await db.sql('SELECT * FROM platform WHERE id=?',key).first<Transaction>()
    if(t?.status==='manual'){
      if(proof===t.ref){
        await db.sql("UPDATE platform SET status='paid' WHERE id=?",key).run()
        t.status='paid'
      }else t.status='pending'
    }
    if(t?.status==='delayed')t.status='pending'
    return t
  }
  async send(owner:string,key:string,message:Message,address?:string){
    const db=this.db
    if(await db.sql('SELECT fault FROM settings').first('fault'))throw Error('offline')
    const to=address||await db.address(owner)
    await db.sql('INSERT OR IGNORE INTO inbox VALUES(?,?,?,?,?)',key,owner,message.subject,await db.seal(JSON.stringify({...message,to:mask(to)})),db.now).run()
  }
  async snapshot(){
    const db=this.db
    const items=await db.rows<{at:number;payload:string}>('SELECT at,payload FROM inbox ORDER BY at DESC,rowid DESC LIMIT 80')
    return {inbox:await Promise.all(items.map(async item=>({at:item.at,...JSON.parse(await db.open(item.payload)) as Message & {to:string}}))),
      transactions:await db.rows<Transaction>('SELECT * FROM platform ORDER BY rowid DESC'),
      fault:!!await db.sql('SELECT fault FROM settings').first('fault'),now:db.now}
  }
  async run(b:Params,orders:Orders){
    const db=this.db, a=b.action
    if(a==='reset'){
      check(b.confirm==='RESET LOCAL','输入 RESET LOCAL 确认')
      await db.env.DB.batch(['inbox','platform','codes','sessions','sends','mail','orders','people','alerts','audit'].map(table=>db.sql('DELETE FROM '+table))
        .concat(db.sql('UPDATE settings SET fault=0,paused=0,offset=0,generation=hex(randomblob(16))')))
    }else if(a==='advance'){
      const delta=Number(b.ms)
      check(Number.isInteger(delta)&&delta>=0&&delta<=32*daily)
      await db.sql('UPDATE settings SET offset=offset+?',delta).run()
      db.now+=delta
      await orders.recheck()
    }else if(a==='fault') await db.sql('UPDATE settings SET fault=1-fault').run()
    else if(a==='seed')await orders.gift(email(b.email),'本机测试资格')
    else {
      const o=await db.order(b.key||''), t=await this.query(b.key||'')
      check(o&&t,'没有该平台订单')
      if(a==='repeat')return orders.reconcile(o.id)
      if(['partial','full'].includes(a)){
        check(t.status==='paid','请先支付')
        await db.env.DB.batch([
          db.sql('UPDATE platform SET refund=max(refund,?) WHERE id=?',a==='full'?t.amount:t.amount/2,o.id),
          db.sql('UPDATE settings SET generation=hex(randomblob(16))')
        ])
      }else{
        check(['pending','delayed'].includes(t.status)||o.state==='review','平台结果已确定')
        check(['paid','failed','cancelled','delayed','conflict','manual'].includes(a))
        await db.sql('UPDATE platform SET status=?,amount=?,due=? WHERE id=?',
          a==='conflict'?'paid':a,o.amount+Number(a==='conflict'),a==='delayed'?db.now+15000:null,t.id).run()
        if(a==='manual')return
      }
      await orders.reconcile(t.id)
    }
  }
}
