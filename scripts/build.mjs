import { bundle } from './apps.mjs'
import { build } from 'esbuild'
for(const name of ['support','admin','simulator'])await bundle(name)
await build({entryPoints:['workers/support-api/index.ts'],bundle:true,format:'esm',target:'es2022',outfile:'workers/support-api/dist/local.mjs'})
