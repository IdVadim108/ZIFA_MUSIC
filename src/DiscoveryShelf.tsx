import {useEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {ChevronRight} from 'lucide-react'
import type {OnlineTrack,SearchSource} from './onlineSearch'
import {useRecommendations,variedPreview,appendRecommendations} from './recommendations'
import type {Mood,DiscoveryGenre} from './recommendations'
import {OrnamentLoader} from './OrnamentLoader'

type Props={
  label:string
  mood?:Mood
  genre?:DiscoveryGenre
  catalogs:SearchSource[]
  jamendoId:string
  artists?:string[]
  genres?:string[]
  excludedIds?:string[]
  renderTrack:(track:OnlineTrack,queue:OnlineTrack[])=>ReactNode
  onOpen?:()=>void
  refresh?:number
}

// Preview requests are made only as each category approaches the vertical viewport.
export function DiscoveryShelf({label,mood='all',genre,catalogs,jamendoId,artists=[],genres=[],excludedIds=[],renderTrack,onOpen}:Props){
  const container=useRef<HTMLElement>(null)
  const [started,setStarted]=useState(false)
  useEffect(()=>{
    if(started||!container.current)return
    const el=container.current
    if(!('IntersectionObserver' in window)){setStarted(true);return}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){setStarted(true);observer.disconnect()}
    },{root:el.closest('.track-list'),rootMargin:'100px 0px'})
    observer.observe(el)
    return()=>observer.disconnect()
  },[started])
  const state=useRecommendations(mood,started,artists,genres,jamendoId,0,excludedIds,catalogs,genre)
  const list=variedPreview(state.tracks,3)
  // Keep the three visible preview rows first, then the remaining loaded tracks
  // from the same category. No extra network requests or changes to the layout.
  const ids=new Set(list.map(t=>t.id))
  const queue=[...list,...state.tracks.filter(t=>!ids.has(t.id))]
  return <section ref={container} className={'discovery-shelf'+(!started||state.status==='loading'?' waiting':'')} aria-label={label}>
    <button type="button" className="discovery-shelf-head discovery-open" aria-label={'Открыть подборку '+label} onClick={onOpen}>
      <h3>{label}</h3><ChevronRight size={17}/>
    </button>
    {!started?null:state.status==='loading'?<div className="search-status" role="status"><OrnamentLoader size={19}/>Подбираем музыку…</div>:
      state.status==='error'?<p className="search-empty">Каталоги временно недоступны.</p>:
      list.length?list.map(t=>renderTrack(t,queue)):<p className="search-empty">Пока нет совпадений.</p>}
  </section>
}

// A full collection appends real batches in the same screen, preserving the player.
// Stop if the available catalog is exhausted; a manual retry remains possible.
export function DiscoveryFeed({label,mood='all',genre,catalogs,jamendoId,artists=[],genres=[],excludedIds=[],renderTrack,refresh=0}:Props){
  const profile=useRef({artists:[...artists],genres:[...genres],excludedIds:[...excludedIds]})
  const [page,setPage]=useState(0)
  const [items,setItems]=useState<OnlineTrack[]>([])
  const [done,setDone]=useState(false)
  const [processed,setProcessed]=useState(-1)
  const emptyRuns=useRef(0)
  const sentinel=useRef<HTMLDivElement>(null)
  const state=useRecommendations(mood,true,profile.current.artists,profile.current.genres,jamendoId,refresh,profile.current.excludedIds,catalogs,genre,page)
  useEffect(()=>{
    if(state.status!=='ready'||processed===page)return
    const next=appendRecommendations(items,state.tracks)
    emptyRuns.current=next.length===items.length?emptyRuns.current+1:0
    setItems(next);setProcessed(page)
    if(emptyRuns.current>=2||page>=19)setDone(true)
  },[state.status,state.tracks,items,page,processed])
  useEffect(()=>{
    if(done||processed!==page||state.status!=='ready'||!sentinel.current||!('IntersectionObserver' in window))return
    const el=sentinel.current
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer.disconnect();setPage(n=>n+1)}
    },{root:el.closest('.track-list'),rootMargin:'100px 0px'})
    observer.observe(el)
    return()=>observer.disconnect()
  },[done,processed,page,state.status])
  return <section className="discovery-feed" aria-label={'Подборка '+label}>
    {items.map(t=>renderTrack(t,items))}
    {state.status==='loading'?<div className="search-status discovery-loading" role="status"><OrnamentLoader size={20}/>Подбираем музыку…</div>:
      state.status==='error'?<p className="search-empty">Каталог временно недоступен. Обнови подборку, чтобы повторить.</p>:
      done?<p className="search-empty">{items.length?'Пока больше нет новых треков.':'Пока нет совпадений.'}</p>:
      processed===page?<div ref={sentinel} className="discovery-sentinel"><button className="text-button discovery-load-more" onClick={()=>setPage(n=>n+1)}>Ещё треки <ChevronRight size={15}/></button></div>:null}
  </section>
}
