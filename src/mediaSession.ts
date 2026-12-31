import {useCallback,useEffect,useRef} from 'react'
type SessionTrack={title:string;artist:string;album:string;artwork?:string}
type Actions={play:()=>void;pause:()=>void;next:()=>void;previous:()=>void;seek:(seconds:number)=>void;stop:()=>void}
type Options={active:boolean;track:SessionTrack;playing:boolean;position:number;duration:number;actions:Actions}
export function useMediaSession(options:Options){
  const latest=useRef(options);latest.current=options
  const {active,track,playing,position,duration}=options
  const registration=useRef<()=>void>(()=>{})
  const refresh=useCallback(()=>registration.current(),[])
  useEffect(()=>{
    if(!('mediaSession' in navigator)||!active)return
    const media=navigator.mediaSession
    const bind=(action:MediaSessionAction,handler:MediaSessionActionHandler|null)=>{try{media.setActionHandler(action,handler)}catch{/* unsupported in this browser */}}
    const actions:MediaSessionAction[]=['play','pause','stop','nexttrack','previoustrack','seekto','seekforward','seekbackward']
    const register=()=>{
    bind('play',()=>latest.current.actions.play())
    bind('pause',()=>latest.current.actions.pause())
    bind('stop',()=>latest.current.actions.stop())
    bind('nexttrack',()=>latest.current.actions.next())
    bind('previoustrack',()=>latest.current.actions.previous())
    bind('seekto',e=>{if(Number.isFinite(e.seekTime))latest.current.actions.seek(e.seekTime!)})
    bind('seekforward',null);bind('seekbackward',null)
    }
    registration.current=register
    register()
    // Safari/PWA may rebuild the system session after changing sources or
    // moving to the lock screen. Re-register without resetting the media element.
    document.addEventListener('visibilitychange',register);window.addEventListener('pageshow',register)
    return()=>{registration.current=()=>{};document.removeEventListener('visibilitychange',register);window.removeEventListener('pageshow',register);actions.forEach(a=>bind(a,null));try{media.metadata=null;media.playbackState='none';media.setPositionState()}catch{/* unsupported */}}
  },[active])
  useEffect(()=>{
    if(!active||!('mediaSession' in navigator)||typeof MediaMetadata==='undefined')return
    const fallback=new URL(import.meta.env.BASE_URL+'icons/icon-512.png',location.href).href
    const artwork:MediaImage[]=track.artwork?[{src:track.artwork},{src:fallback,sizes:'512x512',type:'image/png'}]:[{src:fallback,sizes:'512x512',type:'image/png'}]
    try{navigator.mediaSession.metadata=new MediaMetadata({title:track.title,artist:track.artist,album:track.album==='Онлайн'?'ZIFA MUSIC':track.album,artwork})}catch{/* current browser may reject blob artwork */}
    refresh()
  },[active,track.title,track.artist,track.album,track.artwork,refresh])
  useEffect(()=>{
    if(!active||!('mediaSession' in navigator))return
    try{navigator.mediaSession.playbackState=playing?'playing':'paused';if(Number.isFinite(duration)&&duration>0&&Number.isFinite(position))navigator.mediaSession.setPositionState({duration,position:Math.max(0,Math.min(duration,position)),playbackRate:1})}
    catch{/* optional position API */}
  },[active,playing,duration,position])
  useEffect(()=>{if(active&&playing)refresh()},[active,playing,refresh])
  return refresh
}
