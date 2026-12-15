import { mkdtempSync,copyFileSync,mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
const dir=mkdtempSync(tmpdir()+'/rb-ci-')
for(const file of ['package-lock.json','package.json','apps/admin/package.json','tools/simulator/package.json','support/package.json','packages/gifts/package.json','workers/support-api/package.json']){
  mkdirSync(dirname(dir+'/'+file),{recursive:true})
  copyFileSync(file,dir+'/'+file)
}
execFileSync('npm',['ci','--no-fund','--no-audit','--offline'],{cwd:dir,stdio:'inherit'})
