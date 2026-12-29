/// <reference types="vite/client" />
export function registerOfflineApp(){
  if(!import.meta.env.PROD||!('serviceWorker' in navigator))return
  // Do not intercept Vite dev mode, and do not cause repeated registrations in StrictMode.
  const base=new URL(import.meta.env.BASE_URL,location.href)
  void navigator.serviceWorker.register(new URL('zifa-sw.js',base),{scope:base.pathname,updateViaCache:'none'}).catch(()=>{ /* local songs remain in IndexedDB */ })
}
