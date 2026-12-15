import { cardFor, check, daily, effective, email, hour, id, mask, minute, Store, type Order, type Params } from './base'
import type { Delivery, MailChannel } from './channels'
import type { Portfolio } from '../../packages/gifts/contract'
interface Session {owner:string; expires:number; token:string}
interface Code {digest:string; purpose:string; issued:number; attempts:number}
export class Identity {
  constructor(private db:Store,private channel:MailChannel, private mail:Delivery){}
  async session(raw:string){
    const db=this.db
    const s=await db.sql('SELECT * FROM sessions WHERE token=? AND expires>?',await db.digest('session:'+raw),db.now).first<Session>()
    check(s,'请重新验证邮箱。已领取的本机外观可继续使用。',401)
    return s
  }
  async send(b:Params,source:string,raw:string){
    const db=this.db
    const purpose=b.purpose
    check(['login','delete','old','new'].includes(purpose))
    const s=purpose==='login'?null:await this.session(raw)
    const address=s && purpose!=='new'?await db.address(s.owner):email(b.email)
    const owner=await db.digest('email:'+address)
    check(s?.owner!==owner||purpose!=='new','新旧邮箱相同')
    const last=await db.sql('SELECT max(at) AS last FROM sends WHERE owner=?',owner).first<number>('last')
    check(!last||last<=db.now-minute,'请在 60 秒后再发',429)
    const fingerprint=await db.digest('source:'+source)
    const stats=await db.sql('SELECT count(*) AS total,sum(owner=?) AS mine,sum(source=?) AS origin FROM sends WHERE at>?',owner,fingerprint,db.now-hour).first<{total:number;mine:number;origin:number}>()
    check(stats&&stats.total<300&&stats.mine<10&&stats.origin<60,'请求过于频繁，请稍后再试',429)
    if(stats.origin>=12){
      const challenge=await db.digest('captcha:'+fingerprint+Math.floor(db.now/minute))
      const a=challenge.charCodeAt(0)%9+1, c=challenge.charCodeAt(1)%9+1
      if(b.answer!==String(a+c))return {challenge:a+' + '+c+' = ?'}
    }
    const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0')
    const scope=purpose+(s?.token||'')
    await db.env.DB.batch([
      db.sql('INSERT INTO sends VALUES(?,?,?)',owner,fingerprint,db.now),
      db.sql('INSERT OR REPLACE INTO codes VALUES(?,?,?,?,0)',owner,await db.digest(owner+scope+code),scope,db.now),
      db.sql("DELETE FROM inbox WHERE owner=? AND kind='验证码'",owner)
    ])
    try {
      await this.channel.send(owner,id(),{subject:'验证码',text:(purpose==='login'?'验证邮箱':purpose==='delete'?'确认注销':'更换邮箱')+' · '+code+' · 10 分钟有效，请勿转发。'},address)
    }catch{
      await db.sql('DELETE FROM codes WHERE owner=?',owner).run()
      await db.alert('mail','验证码发送失败')
      check(false,'未能投递，请稍后重试',503)
    }
    return {sent:true}
  }
  async verify(owner:string,purpose:string,code:string){
    const db=this.db
    const row=await db.sql('SELECT * FROM codes WHERE owner=?',owner).first<Code>()
    check(row&&row.purpose===purpose&&row.issued>db.now-10*minute&&row.attempts<5,'验证码失效，请重新获取')
    if(!/^\d{6}$/.test(code)||await db.digest(owner+purpose+code)!==row.digest){
      await db.sql('UPDATE codes SET attempts=attempts+1 WHERE owner=?',owner).run()
      check(false,row.attempts>=4?'已错 5 次，请重新获取':'验证码不正确')
    }
  }
  clear(owner:string){
    return [this.db.sql('DELETE FROM codes WHERE owner=?',owner),this.db.sql("DELETE FROM inbox WHERE owner=? AND kind='验证码'",owner)]
  }
  async start(address:string,code:string){
    const db=this.db,p=await db.person(email(address)), token=id()+id()
    await this.verify(p.owner,'login',code)
    await db.env.DB.batch([p.insert,...this.clear(p.owner),
      db.sql('INSERT INTO sessions VALUES(?,?,?)',await db.digest('session:'+token),p.owner,db.now+30*daily)])
    return {token}
  }
  async change(s:Session,b:Params){
    const db=this.db, old=s.owner, p=await db.person(email(b.email)), next=p.owner
    check(next!==old&&b.confirm==='MERGE','请确认更换及合并')
    await this.verify(old,'old'+s.token,b.code)
    await this.verify(next,'new'+s.token,b.next)
    const token=id()+id()
    await db.env.DB.batch([p.insert,...this.clear(old),...this.clear(next),
      db.sql('DELETE FROM sessions WHERE owner IN (?,?)',old,next),
      db.sql('UPDATE orders SET owner=? WHERE owner=?',next,old),
      db.sql('UPDATE mail SET owner=? WHERE owner=?',next,old),
      db.sql('DELETE FROM inbox WHERE owner=?',old),
      db.sql('INSERT INTO sessions VALUES(?,?,?)',await db.digest('session:'+token),next,db.now+30*daily),
      await this.mail.queue(next,'邮箱变更','已合并全部支持记录，原邮箱不能再恢复。'),
      db.sql('DELETE FROM people WHERE id=?',old),
      db.sql('UPDATE settings SET generation=hex(randomblob(16))')])
    return {token}
  }
  async erase(s:Session,b:Params){
    const db=this.db, owner=s.owner
    check(b.confirm==='DELETE','请确认注销')
    await this.verify(owner,'delete'+s.token,b.code)
    check(!await db.sql("SELECT 1 FROM orders WHERE owner=? AND state IN ('pending','review')",owner).first(),'尚有未核实订单，请先查单')
    await db.env.DB.batch([...this.clear(owner),
      db.sql('DELETE FROM sessions WHERE owner=?',owner),
      db.sql('DELETE FROM inbox WHERE owner=?',owner),
      db.sql('DELETE FROM mail WHERE owner=?',owner),
      db.sql('DELETE FROM sends WHERE owner=?',owner),
      db.sql("DELETE FROM orders WHERE owner=? AND channel='gift'",owner),
      db.sql("DELETE FROM platform WHERE id IN (SELECT id FROM orders WHERE owner=? AND ref IS NULL)",owner),
      db.sql('DELETE FROM orders WHERE owner=? AND ref IS NULL',owner),
      db.sql('UPDATE orders SET owner=NULL,note=NULL,card=NULL,claimed=NULL WHERE owner=?',owner),
      db.sql('DELETE FROM people WHERE id=?',owner),
      db.sql('UPDATE settings SET generation=hex(randomblob(16))')])
  }
  async portfolio(s:Session):Promise<Portfolio>{
    const db=this.db
    const orders=await db.rows<Order>('SELECT * FROM orders WHERE owner=? ORDER BY coalesce(issued,created) DESC,rowid DESC',s.owner)
    return {address:mask(await db.address(s.owner)),paused:!!await db.sql('SELECT paused FROM settings').first('paused'),expires:s.expires,
      orders:orders.map(({id,channel,amount,state,created,refund,claimed,...rest})=>({
        id,channel,amount,state,created,refund,claimed,card:cardFor({...rest,id,channel,amount,state,created,refund,claimed})
      })),grant:orders.some(effective)?await db.sign():undefined}
  }
  async clean(){
    const db=this.db
    await db.env.DB.batch([
      db.sql('DELETE FROM codes WHERE issued<=?',db.now-10*minute),
      db.sql('DELETE FROM sends WHERE at<=?',db.now-hour),
      db.sql('DELETE FROM sessions WHERE expires<=?',db.now),
      db.sql("DELETE FROM inbox WHERE at<? OR (kind='验证码' AND at<=?)",db.now-7*daily,db.now-10*minute),
      db.sql("DELETE FROM platform WHERE id IN (SELECT id FROM orders WHERE state IN ('failed','cancelled','expired') AND created<?)",db.now-7*daily),
      db.sql("DELETE FROM orders WHERE state IN ('failed','cancelled','expired') AND created<?",db.now-7*daily),
      db.sql('DELETE FROM mail WHERE sent IS NOT NULL AND sent<?',db.now-30*daily),
      db.sql('DELETE FROM people WHERE NOT EXISTS(SELECT 1 FROM sessions WHERE owner=people.id) AND NOT EXISTS(SELECT 1 FROM orders WHERE owner=people.id) AND NOT EXISTS(SELECT 1 FROM mail WHERE owner=people.id)')
    ])
  }
}
