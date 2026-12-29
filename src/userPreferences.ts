// User-authored preferences, separate from versioned shell caches.
// These keys are permanent across app releases. Do not rename or clear on updates.
const SEARCH_KEY='zifa.v1.searchHistory'
const LISTEN_KEY='zifa.v1.listeningHistory'
const SEARCH_HISTORY_LIMIT=500
export type TasteTrack={id:string;artist:string;title:string;genre?:string;moodTag?:string;tags?:string[]}
export type Listen=TasteTrack&{count:number;lastPlayed:number;category?:string}
const read=(key:string):unknown=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}}
const write=(key:string,value:unknown)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
export const clean=(s:string)=>s.trim().toLocaleLowerCase().replace(/\s+/g,' ')
const limitText=(s:unknown,n=160)=>typeof s==='string'?s.trim().slice(0,n):''
export function readSearchHistory():string[]{
  const raw=read(SEARCH_KEY)
  return Array.isArray(raw)?raw.filter((s):s is string=>typeof s==='string'&&s.trim().length>=2).map(s=>s.slice(0,200)).slice(0,SEARCH_HISTORY_LIMIT):[]
}
export function saveSearchHistory(term:string,inMemory:string[]=[]):string[]{
  const seen=new Set<string>()
  const previous=[...readSearchHistory(),...inMemory].filter(t=>!seen.has(clean(t))&&(seen.add(clean(t)),true))
  const value=term.trim().slice(0,200)
  if(value.length<2)return previous
  const next=[value,...previous.filter(t=>clean(t)!==clean(value))].slice(0,SEARCH_HISTORY_LIMIT)
  write(SEARCH_KEY,next);return next
}
export function matchingSearchHistory(history:string[],prefix:string):string[]{
  const term=clean(prefix)
  if([...term].length<2)return []
  const seen=new Set<string>()
  return history.filter(value=>{
    const normalized=clean(value)
    if(!normalized.startsWith(term)||seen.has(normalized))return false
    seen.add(normalized);return true
  }).slice(0,10)
}
export function clearSearchHistory(){write(SEARCH_KEY,[])}
export function readListeningHistory():Listen[]{
  const raw=read(LISTEN_KEY)
  if(!Array.isArray(raw))return []
  return raw.filter(t=>t&&typeof t.id==='string'&&typeof t.artist==='string'&&typeof t.title==='string'&&Number.isFinite(t.count)&&Number.isFinite(t.lastPlayed)).slice(0,150)
}
export function recordListen(t:TasteTrack,category?:string):Listen[]{
  const previous=readListeningHistory(),prior=previous.find(x=>x.id===t.id)
  const next=[{id:t.id,title:limitText(t.title),artist:limitText(t.artist),genre:limitText(t.genre),moodTag:limitText(t.moodTag),tags:t.tags?.filter(x=>typeof x==='string').slice(0,12),count:Math.min(1000,(prior?.count||0)+1),lastPlayed:Date.now(),category:category&&category!=='all'?category:prior?.category},...previous.filter(x=>x.id!==t.id)].slice(0,150)
  write(LISTEN_KEY,next);return next
}
// Ask on a real interaction; browser may decline. Do not claim persistence if denied.
export async function requestDurableStorage(){
  try{if(navigator.storage?.persist&&!(await navigator.storage.persisted?.()))await navigator.storage.persist()}catch{/* normal browser storage remains available */}
}
