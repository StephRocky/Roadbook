import { api,ApiError } from '../packages/gifts/client'
import type { Portfolio, Grant } from '../packages/gifts/contract'

export const signal='roadbook.device'
export const session='roadbook.session'
export const intentKey='roadbook.intent'
export const pending='roadbook.pending'
export const token=()=>localStorage.getItem(session)||''
export function publish(grant:Grant|null,apply=false){
  localStorage.setItem(signal,JSON.stringify({grant,apply,stamp:crypto.randomUUID()}))
}
export function signOut(){
  localStorage.removeItem(intentKey)
  localStorage.removeItem(session)
  localStorage.removeItem(pending)
  publish(null)
}
export async function refresh(path='/me',key='',force=false,background=false){
  const current=token()
  let data:Portfolio
  try{data=await api<Portfolio>(path,{key},current)}
  catch(e){
    if(e instanceof ApiError&&e.status===401&&current===token())localStorage.removeItem(session)
    throw e
  }
  if(current!==token())throw Error('会话已变更，请刷新页面')
  const last=localStorage.getItem(pending)
  const completed=data.orders.some(o=>o.id===last&&o.state==='paid')
  if(data.grant&&(force||completed))publish(data.grant)
  if(!background&&last&&data.orders.some(o=>o.id===last&&!['pending','review'].includes(o.state)))localStorage.removeItem(pending)
  return data
}
