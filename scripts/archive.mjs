import { createCipheriv,createDecipheriv,randomBytes,scryptSync } from 'node:crypto'
import { mkdirSync,writeFileSync } from 'node:fs'
import { external } from './paths.mjs'
import { runtime } from './runtime.mjs'

const tables=['settings','people','orders','platform','mail','audit','alerts']
function derive(password,salt){
  if(!password||password.length<16)throw Error('备份口令至少 16 个字符')
  return scryptSync(password,salt,32,{N:65536,maxmem:128*1024*1024})
}
export function encrypt(value,password){
  const salt=randomBytes(16),iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',derive(password,salt),iv)
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()])
  return Buffer.concat([salt,iv,cipher.getAuthTag(),data])
}
export function decrypt(data,password){
  const decipher=createDecipheriv('aes-256-gcm',derive(password,data.subarray(0,16)),data.subarray(16,28))
  decipher.setAuthTag(data.subarray(28,44))
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(44)),decipher.final()]))
}
export async function snapshot(rt){
  const rows={}
  for(const table of tables)rows[table]=(await rt.db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()).results
  return {type:'roadbook-local-v1',created:Date.now(),publicKey:rt.keys.publicKey,rows}
}
export async function restore(dir,backup,keys,generation){
  if(backup.type!=='roadbook-local-v1'||backup.publicKey!==keys.publicKey)throw Error('环境或密钥不匹配')
  if(backup.created>Date.now()||Date.now()-backup.created>7*86400000)throw Error('备份已过期')
  if(!generation||backup.rows.settings[0].generation!==generation)throw Error('退款、注销、更换或重置后的旧备份禁止还原')
  external(dir)
  mkdirSync(dir,{mode:0o700})
  writeFileSync(dir+'/keys.json',JSON.stringify(keys),{flag:'wx',mode:0o600})
  const rt=await runtime(dir)
  try{
    const commands=[rt.db.prepare('DELETE FROM settings')]
    for(const table of tables){
      const cols=(await rt.db.prepare('PRAGMA table_info('+table+')').all()).results.map(c=>c.name)
      const insert=rt.db.prepare('INSERT INTO '+table+' VALUES ('+cols.map(()=>'?').join(',')+')')
      for(const row of backup.rows[table])commands.push(insert.bind(...cols.map(c=>row[c])))
    }
    await rt.db.batch(commands)
    if((await rt.db.prepare('PRAGMA foreign_key_check').all()).results.length||
       JSON.stringify((await snapshot(rt)).rows)!==JSON.stringify(backup.rows))throw Error('恢复完整性检查失败')
    await rt.guard()
    return {orders:backup.rows.orders.length,people:backup.rows.people.length}
  }finally{await rt.close()}
}
