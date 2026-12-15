import { localOrigin } from './contract'
export class ApiError extends Error {
  constructor(message:string,public status:number){super(message)}
}
export async function api<T>(path:string,body:Record<string,string>={},token=''):Promise<T>{
  if(!__RB__) throw Error('尚未开放支持')
  let res:Response
  try{
    res=await fetch(localOrigin(__RB__.api)+path,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)})
  }catch{throw Error('暂时连不上支持服务。若已付款请勿重复支付，可稍后再查。')}
  const data=await res.json()
  if(!res.ok)throw new ApiError(data.error||'暂时不可用',res.status)
  return data
}
export function download(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
