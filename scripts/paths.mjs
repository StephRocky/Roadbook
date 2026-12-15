import { tmpdir } from 'node:os'
import { dirname,join,resolve } from 'node:path'
import { existsSync,realpathSync,statSync,readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

export const home=process.env.RB_LOCAL_HOME?resolve(process.env.RB_LOCAL_HOME):join(tmpdir(),'roadbook-support-v1')
export const ports={main:5173,support:5174,admin:5175,simulator:5176,api:8787}
export const origin=p=>'http://127.0.0.1:'+p
export const site=createHash('sha256').update(realpathSync(process.cwd())+'\n'+home).digest('hex')
export function external(path){
  const root=statSync(process.cwd())
  let folder=resolve(path)
  while(!existsSync(folder)){
    if(dirname(folder)===folder)throw Error('无法检查目录')
    folder=dirname(folder)
  }
  folder=realpathSync(folder)
  while(true){
    const info=statSync(folder)
    if(info.dev===root.dev&&info.ino===root.ino)throw Error('敏感数据必须保存在仓库外')
    if(dirname(folder)===folder)break
    folder=dirname(folder)
  }
}
export function publicKey(){
  try{
    external(home)
    const value=readFileSync(home+'/verify.spki','utf8')
    if(/^[a-zA-Z0-9+/=]{124}$/.test(value))return value
  }catch{/* The trip app also runs without the support service. */}
  return ''
}
