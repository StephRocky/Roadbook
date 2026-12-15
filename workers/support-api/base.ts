import type { D1Database } from '@cloudflare/workers-types'
import type { Grant, Receipt } from '../../packages/gifts/contract'
import { day } from '../../packages/gifts/contract'

export interface Env {
  DB:D1Database; SIGN:string; HASH:string; SEAL:string; STAGE:string
  GATE:string; ADMIN:string; SIM:string; ORIGINS:string
}
export interface Order extends Omit<Receipt,'card'> {
  owner:string|null; card:string|null; issued:number|null; ref:string|null; note:string|null
}
export type Params = Record<string,string>
export class Failure extends Error {
  constructor(message:string, public status=400) { super(message) }
}
export function check(ok:unknown, message='请求无效', status=400): asserts ok {
  if(!ok) throw new Failure(message,status)
}
export function email(value:string) {
  const v=String(value||'').trim().toLowerCase()
  check(v.length<=254 && /^[a-z0-9_+%.-]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(v) && !v.includes('..'),'请检查邮箱地址')
  return v
}
export const mask=(address:string)=>address.slice(0,1)+'•••@'+address.split('@')[1].slice(0,1)+'•••'
export const id=()=>crypto.randomUUID().replaceAll('-','')
export const cardFor=(o:Order)=>o.card && o.issued ? {number:o.card,date:day(o.issued),gift:o.channel==='gift'} : null
export const effective=(o:Order)=>o.state==='paid'||(o.state==='gift'&&!!o.claimed)
export const minute=60_000, hour=60*minute, daily=24*hour
const encode=(s:string)=>new TextEncoder().encode(s)
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const b64=(data:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(data)))
const algorithm={name:'ECDSA',namedCurve:'P-256'}
export class Store {
  now=Date.now()
  constructor(readonly env:Env){}
  sql(query:string,...args:(string|number|null)[]) {return this.env.DB.prepare(query).bind(...args)}
  async rows<T>(query:string,...args:(string|number|null)[]) {return (await this.sql(query,...args).all<T>()).results}
  order(key:string){return this.sql('SELECT * FROM orders WHERE id=?',key).first<Order>()}
  alert(target:string,kind:string){
    return this.sql('INSERT INTO alerts(target,kind,at) VALUES(?,?,?) ON CONFLICT(target,kind) DO UPDATE SET at=excluded.at,count=count+1',target,kind,this.now).run()
  }
  async digest(value:string){
    const key=await crypto.subtle.importKey('raw',bytes(this.env.HASH),{name:'HMAC',hash:'SHA-256'},false,['sign'])
    return b64(await crypto.subtle.sign('HMAC',key,encode(value)))
  }
  async cipher(){
    return crypto.subtle.importKey('raw',bytes(this.env.SEAL),'AES-GCM',false,['encrypt','decrypt'])
  }
  async seal(value:string) {
    const iv=crypto.getRandomValues(new Uint8Array(12))
    return b64(iv.buffer)+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},await this.cipher(),encode(value)))
  }
  async open(value:string) {
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(value.slice(0,16))},await this.cipher(),bytes(value.slice(16))))
  }
  async address(owner:string) {
    const sealed=await this.sql('SELECT address FROM people WHERE id=?',owner).first<string>('address')
    check(sealed,'邮箱已解除关联')
    return this.open(sealed)
  }
  async person(address:string) {
    const owner=await this.digest('email:'+address)
    return {owner,insert:this.sql('INSERT OR IGNORE INTO people VALUES(?,?,?)',owner,await this.seal(address),this.now)}
  }
  async sign():Promise<Grant>{
    const key=await crypto.subtle.importKey('pkcs8',bytes(this.env.SIGN),algorithm,false,['sign'])
    const data=JSON.stringify({series:'road',stage:this.env.STAGE,nonce:id()})
    return {data,signature:b64(await crypto.subtle.sign({...algorithm,hash:'SHA-256'},key,encode(data)))}
  }
}
