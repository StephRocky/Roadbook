import { createServer } from 'vite'
import { origin,ports } from './paths.mjs'
import { launch,reuse } from './apps.mjs'
import { serve } from './runtime.mjs'
const tasks=process.argv[2]==='full'?['main','api','support','admin','simulator']:[process.argv[2]]
const owned=[]
async function stop(){
  await Promise.all(owned.splice(0).map(service=>service.close()))
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
try {
  for(const name of tasks){
    let reused=false
    if(name==='main'){
      reused=await reuse()
      if(!reused){
        const vite=await createServer({server:{host:'127.0.0.1',port:ports.main,strictPort:true}})
        owned.push(vite)
        await vite.listen()
      }
    }else owned.push(await (name==='api'?serve():launch(name)))
    console.log(name,origin(ports[name]),reused?'复用':'本机')
  }
  console.log('仅本地演练。用 npm run local:access -- admin 或 sim 复制本次访问凭据。')
}catch(e){await stop();throw e}
