import { Miniflare } from 'miniflare'
import { build } from 'esbuild'
import { keyring,secret } from './keys.mjs'
import { existsSync, readFileSync,writeFileSync,readdirSync,unlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { home,ports,origin } from './paths.mjs'

export async function migrate(db,limit=Infinity){
  await db.prepare('CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)').run()
  const folder='workers/support-api/migrations/'
  for(const name of readdirSync(folder).filter(n=>n.endsWith('.sql')).sort().slice(0,limit)){
    if(await db.prepare('SELECT 1 FROM migrations WHERE name=?').bind(name).first())continue
    const steps=readFileSync(folder+name,'utf8').split(';').map(s=>s.trim()).filter(Boolean)
    await db.batch([...steps.map(s=>db.prepare(s)),db.prepare('INSERT INTO migrations VALUES(?)').bind(name)])
  }
}
export async function runtime(dir=home,p=ports,limit){
  const keys=keyring(dir)
  const lock=dir+'/using'
  if(existsSync(lock)){
    const pid=Number(readFileSync(lock,'utf8'))
    try{process.kill(pid,0);throw Error('本地数据库正在使用，请先停止对应服务')}
    catch(e){if(e.code!=='ESRCH')throw e}
    unlinkSync(lock)
  }
  writeFileSync(lock,String(process.pid),{flag:'wx'})
  const origins=[p.support,p.admin,p.simulator].map(origin)
  const access={ADMIN:secret(),SIM:secret()}
  const gate=secret()
  let mf
  async function close(){
    try{await mf?.dispose()}finally{unlinkSync(lock)}
  }
  try {
    const bundle=await build({entryPoints:['workers/support-api/index.ts'],bundle:true,format:'esm',write:false,target:'es2022'})
    mf=new Miniflare({cf:false,modules:true,script:bundle.outputFiles[0].text,host:'127.0.0.1',compatibilityDate:'2025-09-01',
      d1Databases:{DB:'local-roadbook'},d1Persist:dir+'/d1',bindings:{...keys,...access,STAGE:'local',GATE:gate,ORIGINS:origins.join(',')}})
    const db=await mf.getD1Database('DB')
    await migrate(db,limit)
    async function guard(){
      const {generation}=await db.prepare('SELECT generation FROM settings').first()
      writeFileSync(dir+'/generation',generation,{mode:0o600})
    }
    await guard()
    let queue=Promise.resolve()
    // One local writer, including timers and callbacks. The guard is internal to workerd.
    function dispatch(path,body='{}',headers={}){
      const run=async()=>{
        const sensitive=['/change','/erase','/sim/run','/admin/act','/tick','/query'].includes(path)
        if(sensitive)writeFileSync(dir+'/generation','')
        const result=await mf.dispatchFetch('http://local'+path,{method:'POST',body,headers:{...headers,'x-gate':gate}})
        const response={status:result.status,body:await result.text()}
        if(sensitive)await guard()
        return response
      }
      const response=queue.then(run)
      queue=response.catch(()=>{})
      return response
    }
    return {keys,db,origins,access,dispatch,close,guard}
  }catch(e){await close();throw e}
}
export async function serve(dir=home,p=ports){
  const rt=await runtime(dir,p)
  const server=createServer(async(req,res)=>{
    const {origin:from,host,authorization=''}=req.headers
    const reject=()=>{res.writeHead(403);res.end()}
    if(host!=='127.0.0.1:'+p.api||!rt.origins.includes(from))return reject()
    res.setHeader('Access-Control-Allow-Origin',from)
    res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods','POST')
    res.setHeader('Cache-Control','no-store')
    if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||!/^\/[a-z/]+$/.test(req.url))return reject()
    try{
      let raw=''
      req.setEncoding('utf8')
      for await(const chunk of req){raw+=chunk;if(raw.length>4096)return reject()}
      const {status,body}=await rt.dispatch(req.url,raw,{origin:from,authorization,'x-source':req.socket.remoteAddress})
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(body)
    }catch{res.writeHead(503);res.end()}
  })
  try{await new Promise((ok,fail)=>server.once('error',fail).listen(p.api,'127.0.0.1',ok))}
  catch(e){await rt.close();throw e}
  writeFileSync(dir+'/access.json',JSON.stringify(rt.access),{mode:0o600})
  const timer=setInterval(()=>rt.dispatch('/tick').catch(()=>{}),10000)
  return {...rt,close:async()=>{
    clearInterval(timer)
    await new Promise(done=>server.close(done))
    unlinkSync(dir+'/access.json')
    await rt.close()
  }}
}
