import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

import { site, ports, publicKey } from './scripts/paths.mjs'

export default defineConfig(({command,isPreview}) => ({
  server:{fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/workers/**','**/tools/simulator/**','**/apps/admin/**','**/scripts/**','**/docs/wip/**']}},
  base: './',
  plugins: [vue(), {
    name:'local-offline-shell',
    apply:'serve',
    transformIndexHtml(){
      return [{tag:'meta',attrs:{name:'rb-verifier',content:publicKey()},injectTo:'head'}]
    },
    configureServer(server){
      server.middlewares.use('/__roadbook_site',(_req,res)=>res.end(site))
      server.middlewares.use('/roadbook-offline.js',(_req,res)=>{
        res.setHeader('Content-Type','text/javascript')
        res.end(readFileSync('scripts/offline.js'))
      })
    }
  }],
  define: {
    __RB_MAIN__: JSON.stringify(command==='serve' && !isPreview ? {main:ports.main,support:ports.support} : null),
    __VUE_OPTIONS_API__: false,
    __VUE_PROD_DEVTOOLS__: false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
  },
  esbuild: {
    drop: ['console', 'debugger'],
    legalComments: 'none'
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2022',
    cssTarget: 'chrome105',
    minify: 'esbuild',
    cssMinify: true,
    sourcemap: false,
    modulePreload: { polyfill: false },
    reportCompressedSize: true
  }
}))
