// Permanent user preference; intentionally independent of the PWA shell version,
// music library, provider credentials and playback state.
import type {SearchSource} from './onlineSearch'

export const SEARCH_CATALOGS:readonly SearchSource[]=['Audius','Jamendo','Apple Music','YouTube','Openverse']
const KEY='zifa.v1.searchSources'
export const catalogCredential=(source:SearchSource, jamendoId:string, youtubeKey:string)=>
  source==='Jamendo'?!!jamendoId:source==='YouTube'?!!youtubeKey:true

export function readSearchSources():SearchSource[]{
  const defaults:SearchSource[]=['Audius','Apple Music','Openverse']
  try {
    if(localStorage.getItem('zifa.jamendo.clientId'))defaults.push('Jamendo')
    if(localStorage.getItem('zifa.youtube.apiKey'))defaults.push('YouTube')
    const raw=localStorage.getItem(KEY)
    if(raw===null)return SEARCH_CATALOGS.filter(s=>defaults.includes(s))
    const parsed:unknown=JSON.parse(raw)
    // An explicitly empty array is a valid user preference.
    if(Array.isArray(parsed))return SEARCH_CATALOGS.filter(s=>parsed.includes(s))
  }catch{/* fall back to default sources */}
  return SEARCH_CATALOGS.filter(s=>defaults.includes(s))
}

export function writeSearchSources(sources:SearchSource[]):boolean{
  try{localStorage.setItem(KEY,JSON.stringify(SEARCH_CATALOGS.filter(s=>sources.includes(s))));return true}
  catch{return false}
}

// Website shortcuts are intentionally a different preference from integrated API catalogs.
export const WEB_SEARCH_SITES=[
  ['YouTube Music','https://music.youtube.com/search?q='],
  ['Spotify','https://open.spotify.com/search/'],
  ['SoundCloud','https://soundcloud.com/search/sounds?q='],
  ['Deezer','https://www.deezer.com/search/'],
  ['Bandcamp','https://bandcamp.com/search?q='],
  ['Free Music Archive','https://freemusicarchive.org/'],
] as const
export type WebSearchSite=(typeof WEB_SEARCH_SITES)[number][0]
const WEB_KEY='zifa.v1.webSearchSites'
export function readWebSearchSites():WebSearchSite[]{
  const all=WEB_SEARCH_SITES.map(s=>s[0])
  try{
    const raw=localStorage.getItem(WEB_KEY)
    if(raw!==null){const value:unknown=JSON.parse(raw);if(Array.isArray(value))return all.filter(s=>value.includes(s))}
  }catch{/* keep the defaults */}
  return all
}
export function writeWebSearchSites(names:WebSearchSite[]):boolean{
  try{localStorage.setItem(WEB_KEY,JSON.stringify(WEB_SEARCH_SITES.map(s=>s[0]).filter(n=>names.includes(n))));return true}
  catch{return false}
}
const CATALOG_WEBSITES:Record<SearchSource,string>={
  Audius:'https://audius.co/',
  Jamendo:'https://www.jamendo.com/search?q=',
  'Apple Music':'https://music.apple.com/kz/search?term=',
  YouTube:'https://www.youtube.com/results?search_query=',
  Openverse:'https://openverse.org/search/audio?q=',
}
export function catalogWebsite(name:SearchSource,term:string):string{
  const base=CATALOG_WEBSITES[name]
  return name==='Audius'?base:base+encodeURIComponent(term)
}
export function webSearchWebsite(name:WebSearchSite,term:string):string{
  const site=WEB_SEARCH_SITES.find(s=>s[0]===name)!
  return name==='Free Music Archive'?site[1]:site[1]+encodeURIComponent(term)
}
