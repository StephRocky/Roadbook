// Local Vite only. Never cache an API, user content, third party URL or a query carrying user input.
const cacheName='roadbook-shell-v1'
function asset(value){
  const u=new URL(value)
  return u.origin===location.origin&&
    (u.pathname==='/'||/^\/(src\/|packages\/gifts\/|node_modules\/vite\/dist\/client\/env\.mjs$|@id\/__x00__plugin-vue:export-helper$|node_modules\/\.vite\/deps\/|@vite\/client$|@fs\/.*\/vite\/dist\/client\/env\.mjs$|favicon\.svg$)/.test(u.pathname))&&
    [...u.searchParams.keys()].every(k=>['v','t','vue','type','src','index','scoped','lang.css','direct','import'].includes(k))
}
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('message',e=>{
  if(!Array.isArray(e.data))return
  e.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    const urls=[...new Set(e.data.filter(asset))]
    const results=await Promise.all(urls.map(async url=>{
      try{
        if(!await cache.match(url,{ignoreVary:true}))await cache.add(url)
        return true
      }catch{return false}
    }))
    e.source?.postMessage(results.every(Boolean)?'roadbook.cached':'roadbook.incomplete')
  })())
})
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!asset(e.request.url))return
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName).catch(()=>null)
    if(!cache)return fetch(e.request)
    try{
      const result=await fetch(e.request)
      if(result.ok)await cache.put(e.request,result.clone()).catch(()=>{})
      return result
    }catch{
      return await cache.match(e.request.url,{ignoreVary:true})||Response.error()
    }
  })())
})
