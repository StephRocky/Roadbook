import type { Card } from '../../packages/gifts/contract'
import { postcard } from '../../packages/gifts/postcard'
import { Store, id, minute, type Order } from './base'

export interface Transaction {
  id:string; merchant:string; channel:string; ref:string; amount:number; refund:number; status:string; due:number|null
}
export interface PaymentChannel {
  merchant:string
  prepare(order:Pick<Order,'id'|'amount'|'channel'>):Promise<void>
  lookup(ref:string):Promise<string|null>
  query(key:string, proof?:string):Promise<Transaction|null>
}
export interface Message { subject:string; text:string; attachment?:string }
export interface MailChannel {
  send(owner:string, key:string, message:Message,address?:string):Promise<void>
}
interface Job { id:string; owner:string; attempts:number; payload:string }
export class Delivery {
  constructor(private db:Store,private channel:MailChannel){}
  async queue(owner:string,subject:string,text:string,card?:Card|null,target:string|null=null,key=id()){
    const payload=await this.db.seal(JSON.stringify({subject,text,attachment:card?postcard(card):undefined}))
    return this.db.sql('INSERT OR IGNORE INTO mail(id,owner,kind,target,payload,created,due) VALUES(?,?,?,?,?,?,?)',key,owner,subject,target,payload,this.db.now,this.db.now)
  }
  async flush(){
    const db=this.db
    const jobs=await db.rows<Job>('SELECT * FROM mail WHERE sent IS NULL AND due<=? ORDER BY due LIMIT 20',db.now)
    for(const job of jobs){
      try{
        await this.channel.send(job.owner,job.id,JSON.parse(await db.open(job.payload)))
        await db.sql('UPDATE mail SET sent=?,due=NULL,attempts=attempts+1 WHERE id=?',db.now,job.id).run()
      }catch{
        const retry=job.attempts<3 ? db.now+minute*2**job.attempts : null
        await db.sql('UPDATE mail SET attempts=attempts+1,due=? WHERE id=?',retry,job.id).run()
        if(!retry) await db.alert(job.id,'邮件重试耗尽')
      }
    }
  }
}
