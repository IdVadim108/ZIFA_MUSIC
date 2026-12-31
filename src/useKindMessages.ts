import {useCallback,useEffect,useRef,useState} from 'react'
import type {RefObject} from 'react'
import {claimKindMessage,KIND_DISPLAY_MS,normalizeKindState,playKindSound,primeKindSound,readKindState,recordKindEvent,writeKindState} from './easterEggs'
import type {KindEvent,KindState} from './easterEggs'

// Independent from the music engine and recommendation state. Only the message
// itself changes React state. HTMLMediaElement.played excludes skipped/seeked time.
export function useKindMessages(audio:RefObject<HTMLAudioElement|null>,blocked:boolean){
  const [message,setMessage]=useState('')
  const state=useRef<KindState|null>(null)
  const blockedRef=useRef(blocked);blockedRef.current=blocked
  const source=useRef(''),played=useRef(0),lastTrack=useRef('')
  const hideTimer=useRef<number|undefined>(undefined),returnTimer=useRef<number|undefined>(undefined)
  const showing=useRef(false),returnPending=useRef(false),resumeHoldUntil=useRef(0)
  const get=useCallback(()=>{
    const next=normalizeKindState(state.current??readKindState())
    if(state.current!==next){state.current=next;writeKindState(next)}
    return next
  },[])
  const apply=useCallback((event:KindEvent)=>{
    const old=get(),next=recordKindEvent(old,event)
    if(old!==next){
      state.current=next
      // Save whole seconds while waiting for today's first greeting, and all due
      // events immediately. No writes on every media timeupdate.
      if(event.type!=='listen'||next.pending||Math.floor(next.listened)!==Math.floor(old.listened))writeKindState(next)
    }
  },[get])
  const pump=useCallback(()=>{
    if(document.hidden||blockedRef.current||showing.current||Date.now()<resumeHoldUntil.current)return
    const old=get()
    const result=claimKindMessage(old,true,new Date(),Math.random,returnPending.current)
    if(!result.message)return
    state.current=result.state;writeKindState(result.state)
    returnPending.current=false;showing.current=true
    setMessage(result.message);playKindSound()
    window.clearTimeout(hideTimer.current)
    hideTimer.current=window.setTimeout(()=>{showing.current=false;setMessage('')},KIND_DISPLAY_MS)
  },[get])
  const capture=useCallback(()=>{
    const p=audio.current
    if(!p||!source.current||p.getAttribute('src')!==source.current)return
    let total=0
    try{for(let i=0;i<p.played.length;i++)total+=Math.max(0,p.played.end(i)-p.played.start(i))}catch{return}
    if(!Number.isFinite(total))return
    if(total<played.current)played.current=0
    const delta=total-played.current
    played.current=total
    if(delta>0)apply({type:'listen',seconds:delta})
  },[audio,apply])
  const resetAudio=useCallback(()=>{capture();source.current='';played.current=0},[capture])
  const onPlaying=useCallback((id:string)=>{
    const p=audio.current,src=p?.getAttribute('src')||''
    if(!src||!id||/^d[1-8]$/.test(id)||!p)return
    if(source.current!==src){source.current=src;played.current=0}
    // Buffering/resume and repeat-one do not count as new tracks.
    if(lastTrack.current!==id){lastTrack.current=id;apply({type:'track'})}
    capture();pump()
  },[audio,apply,capture,pump])
  const favorite=useCallback(()=>{apply({type:'favorite'});pump()},[apply,pump])
  useEffect(()=>{
    const prime=(event:Event)=>{if(event.isTrusted&&!document.hidden&&audio.current?.getAttribute('src'))primeKindSound()}
    const update=()=>{capture();pump()}
    const hide=()=>{
      capture()
      window.clearTimeout(returnTimer.current)
      window.clearTimeout(hideTimer.current);showing.current=false;setMessage('')
      if(state.current)writeKindState(state.current)
    }
    returnPending.current=get().pending
    const visibility=()=>{
      capture()
      window.clearTimeout(returnTimer.current)
      if(document.hidden){
        hide()
      }else{
        // Give the independent New Year modal priority on return.
        returnPending.current=get().pending
        resumeHoldUntil.current=Date.now()+250
        returnTimer.current=window.setTimeout(pump,270)
      }
    }
    const timer=window.setInterval(update,800)
    const p=audio.current
    p?.addEventListener('timeupdate',update)
    p?.addEventListener('pause',update)
    p?.addEventListener('ended',update)
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('pageshow',visibility)
    window.addEventListener('pagehide',hide)
    document.addEventListener('click',prime)
    document.addEventListener('keydown',prime)
    return()=>{
      window.clearInterval(timer);window.clearTimeout(hideTimer.current);window.clearTimeout(returnTimer.current)
      p?.removeEventListener('timeupdate',update);p?.removeEventListener('pause',update);p?.removeEventListener('ended',update)
      document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pageshow',visibility);window.removeEventListener('pagehide',hide)
      document.removeEventListener('click',prime);document.removeEventListener('keydown',prime)
    }
  },[audio,capture,get,pump])
  useEffect(()=>{
    if(blocked)return
    const timer=window.setTimeout(pump,250)
    return()=>window.clearTimeout(timer)
  },[blocked,pump])
  return {message,onPlaying,favorite,resetAudio}
}
