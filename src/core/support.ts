import { ref } from 'vue'
import { localOrigin, type Grant } from '../../packages/gifts/contract'

declare const __RB_MAIN__:null|{main:number;support:number;publicKey?:string}
export function canPreviewSupport(dev: boolean, hostname: string) {
  return dev && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)
}
const config=import.meta.env.DEV && typeof location!=='undefined' && canPreviewSupport(true,location.hostname)
  && __RB_MAIN__ && location.origin===localOrigin(__RB_MAIN__.main) ? __RB_MAIN__:null
export const supportUrl=config?localOrigin(config.support):''
export const supportPreview=!!supportUrl
export const unlocked=ref(false)
export const authorizationError=ref('')
const key='roadbook_signed_local_v1'
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
interface Update {grant:Grant|null;apply:boolean;stamp:string}
async function verify(value:Grant){
  if(!config)return false
  const k=await crypto.subtle.importKey('spki',bytes(config.publicKey||document.querySelector<HTMLMetaElement>('meta[name=rb-verifier]')?.content||''),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  const payload=JSON.parse(value.data)
  return payload.series==='road'&&payload.stage==='local'&&
    crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,bytes(value.signature),new TextEncoder().encode(value.data))
}
export async function connectSupport(update:(apply:boolean,initial:boolean)=>void){
  if(!config)return
  let stamp='',version=0
  navigator.serviceWorker?.addEventListener('message',e=>{
    if(e.data==='roadbook.cached')document.documentElement.dataset.offlineShell='ready'
    if(e.data==='roadbook.incomplete')authorizationError.value='离线资源未全部保存，请联网刷新。'
  })
  async function accept(msg:Update|null,initial=false,save=false){
    if(msg?.stamp&&msg.stamp===stamp)return
    const seq=++version
    try{
      const valid=!!msg?.grant&&await verify(msg.grant)
      if(seq!==version)return
      if(msg?.grant&&!valid)throw Error()
      stamp=msg?.stamp||''
      authorizationError.value=''
      if(valid&&!unlocked.value&&'serviceWorker' in navigator){
        void navigator.serviceWorker.register('/roadbook-offline.js').then(async()=>{
          const ready=await navigator.serviceWorker.ready
          await Promise.allSettled([
            import('../components/glass/AppearancePanel.vue'),
            import('../components/glass/IconGalleryModal.vue'),
            import('../components/glass/IconPickerModal.vue')
          ])
          ready.active?.postMessage([location.origin+'/',...performance.getEntriesByType('resource').map(r=>r.name)])
        }).catch(()=>{})
      }
      unlocked.value=valid
      if(save){
        try{
          if(valid)localStorage.setItem(key,JSON.stringify({...msg,apply:false}))
          else localStorage.removeItem(key)
        }catch{authorizationError.value='本机授权状态未能保存，请检查浏览器存储。'}
      }
      if(!initial||valid)update(valid&&!!msg?.apply,initial)
    }catch{authorizationError.value='本机授权校验失败，请刷新主站后通过邮箱恢复。'}
  }
  try{await accept(JSON.parse(localStorage.getItem(key)||'null'),true)}
  catch{authorizationError.value='本机存储不可用，可继续规划。'}
  const frame=document.createElement('iframe')
  frame.hidden=true
  frame.referrerPolicy='no-referrer'
  frame.title='同步本机外观资格'
  frame.src=supportUrl+'/bridge.html'
  let connected=false
  addEventListener('message',e=>{
    if(e.origin!==supportUrl||e.source!==frame.contentWindow)return
    if(e.data==='ready')connected=true
    if(e.data?.type==='roadbook.authorization')void accept(e.data,false,true)
  })
  addEventListener('storage',e=>{
    if(e.key===key||e.key===null){
      try{void accept(JSON.parse(e.newValue||'null'))}catch{void accept(null)}
    }
  })
  function reconnect(){
    if(connected)frame.contentWindow?.postMessage('check',supportUrl)
    else if(navigator.onLine)frame.src=supportUrl+'/bridge.html'
  }
  addEventListener('focus',reconnect)
  addEventListener('online',reconnect)
  document.body.append(frame)
}
