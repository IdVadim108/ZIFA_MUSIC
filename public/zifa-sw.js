/* 1.0: app shell only. User audio and history remain in their own stores. */
const scope=new URL(self.registration.scope)
const PREFIX='zifa-shell-1.0:'+scope.pathname+':'
const CACHE=PREFIX+'__ZIFA_RELEASE__'
const BUILD_ASSETS=/*__ZIFA_PRECACHE__*/[]
const shell=new URL('./',scope).href
const withinScope=u=>u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)
const staticAsset=u=>withinScope(u)&&(/\/assets\//.test(u.pathname)&&/\.(js|css|png|svg|webp|jpg|woff2?|ico)$/.test(u.pathname)||u.pathname.startsWith(scope.pathname+'icons/')||u.pathname===scope.pathname+'manifest.webmanifest')
const fixedAssets=['manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png','icons/favicon.ico','icons/favicon.svg']
async function saveShell(response,cache){
  if(!response.ok)return false
  const html=await response.clone().text()
  const assets=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>new URL(m[1],scope)).filter(staticAsset)
  if(!assets.some(u=>u.pathname.endsWith('.js'))||!assets.some(u=>u.pathname.endsWith('.css')))return false
  const urls=[...new Set([...assets.map(u=>u.href),...fixedAssets.map(p=>new URL(p,scope).href)])]
  const missing=[]
  for(const url of urls)if(!await cache.match(url,{ignoreVary:true}))missing.push(url)
  if(missing.length)await cache.addAll(missing)
  await cache.put(shell,response.clone())
  return true
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE)
  const response=await fetch(shell,{cache:'reload'})
  if(BUILD_ASSETS.length)await cache.addAll(BUILD_ASSETS.map(p=>new URL(p,scope).href))
  if(!await saveShell(response,cache))throw new Error('Production app shell unavailable')
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // Keep one previous version, for clients still holding its hashed assets.
  const all=(await caches.keys()).filter(n=>n.startsWith(PREFIX)&&n!==CACHE)
  for(const name of all.slice(0,-1))await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url)
  if(request.method!=='GET'||!withinScope(url))return
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      if(url.pathname!==scope.pathname&&url.pathname!==scope.pathname+'index.html')return fetch(request)
      try{
        const r=await fetch(request,{cache:'no-cache'})
        if(r.ok){const cache=await caches.open(CACHE);try{await saveShell(r,cache)}catch{/* keep last good shell */}return r}
        return (await caches.match(shell,{cacheName:CACHE,ignoreVary:true}))||r
      }catch{return (await caches.match(shell,{cacheName:CACHE,ignoreVary:true}))||Response.error()}
    })())
  }else if(staticAsset(url)){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE)
      const hit=await cache.match(url.href,{ignoreVary:true})
      if(hit)return hit
      try{const r=await fetch(request);if(r.ok){await cache.put(request,r.clone());return r}}catch{/* old tab or offline */}
      for(const name of (await caches.keys()).filter(n=>n.startsWith(PREFIX)&&n!==CACHE).reverse()){
        const previous=await caches.match(url.href,{cacheName:name,ignoreVary:true});if(previous)return previous
      }
      return Response.error()
    })())
  }
})
