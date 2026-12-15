import { readFileSync,writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runtime } from './runtime.mjs'
import { home,external } from './paths.mjs'
import { existsSync } from 'node:fs'
import { snapshot,encrypt,decrypt,restore } from './archive.mjs'

const [action,file,keyfile,destination]=process.argv.slice(2)
if(!['export','keys','restore'].includes(action)||!file)throw Error('用法见 docs/support.md')
for(const path of [home,file,keyfile,destination].filter(Boolean))external(path)
if(existsSync(home+'/using'))throw Error('请先停止本地支持服务')
const rt=action==='restore'?null:await runtime()
try{
  if(action==='restore'){
    const backup=decrypt(readFileSync(file),process.env.RB_BACKUP)
    const keys=decrypt(readFileSync(keyfile),process.env.RB_KEYS)
    const generation=readFileSync(home+'/generation','utf8')
    console.log('已验证隔离恢复',await restore(resolve(destination),backup,keys,generation))
  }else{
    const data=action==='keys'?rt.keys:await snapshot(rt)
    writeFileSync(file,encrypt(data,action==='keys'?process.env.RB_KEYS:process.env.RB_BACKUP),{mode:0o600,flag:'wx'})
    console.log('已加密导出',action)
  }
}finally{await rt?.close()}
