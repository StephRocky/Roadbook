import { randomBytes,generateKeyPairSync } from 'node:crypto'
import { existsSync,readFileSync,writeFileSync,mkdirSync,lstatSync } from 'node:fs'
import { external } from './paths.mjs'
export const secret=()=>randomBytes(32).toString('base64')
export function privateDir(dir){
  external(dir)
  mkdirSync(dir,{mode:0o700,recursive:true})
  const info=lstatSync(dir)
  if(!info.isDirectory()||info.uid!==process.getuid()||(info.mode&0o077))throw Error('本地数据目录必须为当前用户私有')
}
export function keyring(dir){
  privateDir(dir)
  const path=dir+'/keys.json'
  if(!existsSync(path)){
    if(existsSync(dir+'/d1'))throw Error('缺少原密钥，需独立恢复')
    const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
    const keys={HASH:secret(),SEAL:secret(),SIGN:privateKey.export({type:'pkcs8',format:'der'}).toString('base64'),
      publicKey:publicKey.export({type:'spki',format:'der'}).toString('base64')}
    writeFileSync(path,JSON.stringify(keys),{mode:0o600,flag:'wx'})
  }
  const keys=JSON.parse(readFileSync(path,'utf8'))
  const verification=dir+'/verify.spki'
  if(!existsSync(verification))writeFileSync(verification,keys.publicKey,{flag:'wx',mode:0o600})
  if(readFileSync(verification,'utf8')!==keys.publicKey)throw Error('授权公钥与密钥不匹配')
  return keys
}
