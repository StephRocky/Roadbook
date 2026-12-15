import { readFileSync } from 'node:fs'
import { home } from './paths.mjs'
import { spawnSync } from 'node:child_process'
const role=process.argv[2]
if(!['admin','sim'].includes(role))throw Error('请选择 admin 或 sim')
const access=JSON.parse(readFileSync(home+'/access.json','utf8'))
const result=spawnSync('pbcopy',{input:access[role.toUpperCase()]})
if(result.status!==0)throw Error('本机剪贴板不可用')
console.log('已复制本次服务的 '+role+' 访问凭据，仅在对应本地页面粘贴。服务重启失效。')
