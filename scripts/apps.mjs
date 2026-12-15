import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
import { ports,origin,site } from './paths.mjs'
const roots={support:'support',admin:'apps/admin',simulator:'tools/simulator'}
export async function bundle(name,local=false,p=ports){
  const root=resolve(roots[name])
  const input={index:resolve(root,'index.html')}
  if(local&&name==='support')input.bridge=resolve(root,'bridge.html')
  const result=await build({root,configFile:false,envFile:false,publicDir:false,plugins:[vue()],
    resolve:{alias:{'@':resolve('src'),...(!local&&name==='support'?{'./App.vue':resolve('support/Preview.vue')}:{})}},define:{__RB__:JSON.stringify(local?p:null)},
    logLevel:local?'error':'info',build:{target:'es2022',write:!local,rollupOptions:{input}}})
  return result.output
}
export async function launch(name,p=ports){
  const files=await bundle(name,true,p)
  const server=createServer((req,res)=>{
    const url=req.url.split('?')[0]
    const file=files.find(f=>'/'+f.fileName===(url==='/'?'/index.html':url))
    if(!file||req.headers.host!=='127.0.0.1:'+p[name]){res.writeHead(404);return res.end()}
    res.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':'text/html; charset=utf-8')
    res.setHeader('Content-Security-Policy',["default-src 'none'","script-src 'self'","style-src 'self' 'unsafe-inline'","img-src 'self' blob: data:","connect-src "+origin(p.api),"base-uri 'none'","form-action 'none'","frame-ancestors "+(url==='/bridge.html'?origin(p.main):"'none'")].join('; '))
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.end(file.code??file.source)
  })
  await new Promise((ok,fail)=>server.once('error',fail).listen(p[name],'127.0.0.1',ok))
  return {close:()=>new Promise(done=>server.close(done))}
}
export async function reuse(p=ports){
  try{
    const response=await fetch(origin(p.main)+'/__roadbook_site',{signal:AbortSignal.timeout(1500)})
    if(await response.text()!==site)throw Error('5173 不是同一主目录与数据环境，检查已有服务后再启动')
    return true
  }catch(e){if(e.cause?.code==='ECONNREFUSED')return false;throw e}
}
