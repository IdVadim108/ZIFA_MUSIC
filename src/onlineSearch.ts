/** Public track metadata and official website links. No audio is downloaded. */
export type SearchSource = 'Audius' | 'Apple Music' | 'Jamendo' | 'YouTube' | 'Openverse'
export type OnlineSource = SearchSource | 'Spotify' | 'SoundCloud' | 'Deezer' | 'Bandcamp' | 'Free Music Archive'
const hosts: Record<OnlineSource, string[]> = {
  Audius:['audius.co','www.audius.co'], 'Apple Music':['music.apple.com','itunes.apple.com'],
  Jamendo:['www.jamendo.com','jamendo.com'], Spotify:['open.spotify.com'],
  SoundCloud:['soundcloud.com','www.soundcloud.com'], Deezer:['www.deezer.com','deezer.com'],
  YouTube:['www.youtube.com','youtube.com','youtu.be','music.youtube.com','m.youtube.com'], Openverse:['openverse.org','www.openverse.org'],
  Bandcamp:['bandcamp.com'], 'Free Music Archive':['freemusicarchive.org','www.freemusicarchive.org'],
}
export interface OnlineTrack {
  id: string
  title: string
  artist: string
  duration: number
  artwork?: string
  restricted?: boolean
  downloadable?: boolean
  license?: string
  streamUrl?: string
  isrc?: string
  metadataAt?: number
  savedAt?: number
  userTitle?: boolean
  youtubeEmbedAllowed?: boolean
  genre?: string
  moodTag?: string
  tags?: string[]
  href: string
  source: OnlineSource
}

function secureImage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : undefined
  } catch { return undefined }
}

function hostMatches(source:OnlineSource,host:string):boolean {
  return hosts[source].includes(host) || (source==='Bandcamp' && host.endsWith('.bandcamp.com'))
}
function officialLink(value: unknown, source: OnlineSource): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  try {
    const url = new URL(value, 'https://' + hosts[source][0])
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      hostMatches(source,url.hostname) && url.pathname !== '/') return url.href
  } catch { /* skip malformed links */ }
  return undefined
}

const translations: Record<string, string> = {
  'джаз':'jazz','рок':'rock','классика':'classical','электроника':'electronic',
  'эмбиент':'ambient','фортепиано':'piano','пианино':'piano','блюз':'blues',
  'рэп':'rap','хип-хоп':'hip hop','инструментальная':'instrumental',
}
const letters: Record<string,string> = {
  'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'yo','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l',
  'м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch',
  'ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
  'ә':'a','ғ':'g','қ':'q','ң':'ng','ө':'o','ұ':'u','ү':'u','і':'i','һ':'h',
}
function transliterate(value: string): string {
  return [...value.toLocaleLowerCase()].map(c => letters[c] ?? c).join('')
}

async function readResponse(endpoint: URL, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(endpoint, { signal, credentials: 'omit', headers: { Accept: 'application/json' } })
  if (response.status === 429) throw new Error('Слишком много запросов. Попробуй чуть позже.')
  if (!response.ok) throw new Error('Каталог временно недоступен.')
  return response.json()
}

async function audiusQuery(query: string, signal: AbortSignal, filters?:{mood?:string;genre?:string;offset?:number}): Promise<OnlineTrack[]> {
  const endpoint = new URL('https://api.audius.co/v1/tracks/search')
  if(query.trim())endpoint.searchParams.set('query', query.trim())
  if(filters?.mood)endpoint.searchParams.set('mood',filters.mood)
  if(filters?.genre)endpoint.searchParams.set('genre',filters.genre)
  if(filters){endpoint.searchParams.set('sort_method','popular');endpoint.searchParams.set('offset',String(filters.offset||0))}
  endpoint.searchParams.set('limit', '25')
  const payload = await readResponse(endpoint, signal)
  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) {
    throw new Error('Audius вернул неожиданный ответ.')
  }
  const result: OnlineTrack[] = []
  const seen = new Set<string>()
  for (const raw of payload.data) {
    if (!raw || typeof raw !== 'object' || raw.is_unlisted === true || raw.is_delete === true || raw.is_available === false) continue
    if (typeof raw.id !== 'string' || typeof raw.title !== 'string' || !raw.title.trim() || seen.has(raw.id)) continue
    const href = officialLink(raw.permalink, 'Audius')
    if (!href) continue
    seen.add(raw.id)
    const artist = typeof raw.user?.name === 'string' && raw.user.name.trim() ? raw.user.name : 'Неизвестный исполнитель'
    result.push({
      id: 'audius:' + raw.id, title: raw.title.trim(), artist,
      duration: typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? Math.max(0, raw.duration) : 0,
      artwork: secureImage(raw.artwork?.['150x150'] ?? raw.artwork?.['480x480']),
      href, source: 'Audius', restricted:raw.is_stream_gated===true || raw.is_streamable===false,
      downloadable:(raw.downloadable===true||raw.is_downloadable===true)&&raw.is_download_gated!==true&&!raw.download_conditions,
      isrc:typeof raw.isrc==='string'?raw.isrc:undefined,
      genre:typeof raw.genre==='string'?raw.genre:undefined,moodTag:typeof raw.mood==='string'?raw.mood:undefined,
      tags:typeof raw.tags==='string'?raw.tags.split(',').map((s:string)=>s.trim()).filter(Boolean).slice(0,20):Array.isArray(raw.tags)?raw.tags.filter((s:unknown)=>typeof s==='string').slice(0,20):undefined,
    })
  }
  return result
}
export async function browseAudiusMood(mood:string,genre:string,offset:number,signal:AbortSignal):Promise<OnlineTrack[]>{
  return audiusQuery('',signal,{mood,genre,offset})
}
export async function searchAudius(query: string, signal: AbortSignal, offset=0): Promise<OnlineTrack[]> {
  const term = translations[query.toLocaleLowerCase()] ?? query
  const filters=offset>0?{offset}:undefined
  const results = await audiusQuery(term, signal,filters)
  const latin = transliterate(term)
  if (!results.length && latin !== term.toLocaleLowerCase() && latin.trim()) return audiusQuery(latin, signal,filters)
  return results
}

export async function searchApple(query: string, signal: AbortSignal): Promise<OnlineTrack[]> {
  const endpoint = new URL('https://itunes.apple.com/search')
  endpoint.searchParams.set('term', translations[query.toLocaleLowerCase()] ?? query)
  endpoint.searchParams.set('country', 'KZ')
  endpoint.searchParams.set('media', 'music')
  endpoint.searchParams.set('entity', 'song')
  endpoint.searchParams.set('limit', '25')
  const payload = await readResponse(endpoint, signal)
  if (!payload || typeof payload !== 'object' || !('results' in payload) || !Array.isArray(payload.results)) {
    throw new Error('Apple вернул неожиданный ответ.')
  }
  const result: OnlineTrack[] = []
  const seen = new Set<number>()
  for (const raw of payload.results) {
    if (!raw || typeof raw !== 'object' || raw.kind !== 'song' || typeof raw.trackId !== 'number' ||
      typeof raw.trackName !== 'string' || !raw.trackName.trim() || seen.has(raw.trackId)) continue
    const href = officialLink(raw.trackViewUrl, 'Apple Music')
    if (!href) continue
    seen.add(raw.trackId)
    result.push({
      id: 'apple:' + raw.trackId, title: raw.trackName.trim(),
      artist: typeof raw.artistName === 'string' && raw.artistName.trim() ? raw.artistName : 'Неизвестный исполнитель',
      duration: typeof raw.trackTimeMillis === 'number' && Number.isFinite(raw.trackTimeMillis) ? Math.max(0, raw.trackTimeMillis / 1000) : 0,
      // Apple promotional images and audio previews are not used.
      href, source: 'Apple Music',genre:typeof raw.primaryGenreName==='string'?raw.primaryGenreName:undefined,
    })
  }
  return result
}

const BOOKMARK_KEY = 'zifa.v1.onlineFavorites'
export function sanitizeOnlineTracks(raw:unknown):OnlineTrack[] {
  try {
    if (!Array.isArray(raw)) return []
    const seen = new Set<string>()
    const result: OnlineTrack[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string' || seen.has(item.id) ||
        typeof item.title !== 'string' || typeof item.artist !== 'string' || typeof item.duration !== 'number' ||
        !Number.isFinite(item.duration) || !Object.hasOwn(hosts, item.source)) continue
      const href = officialLink(item.href, item.source)
      if (!href) continue
      seen.add(item.id)
      result.push({ id:item.id, title:item.title, artist:item.artist, duration:Math.max(0,item.duration),
        source:item.source, href, savedAt:typeof item.savedAt==='number'&&Number.isFinite(item.savedAt)?item.savedAt:undefined, restricted:item.restricted===true, downloadable:item.downloadable===true,
        genre:typeof item.genre==='string'?item.genre:undefined,moodTag:typeof item.moodTag==='string'?item.moodTag:undefined,tags:Array.isArray(item.tags)?item.tags.filter((x:unknown)=>typeof x==='string').slice(0,20):undefined,
        license: typeof item.license==='string'?item.license:undefined, isrc:typeof item.isrc==='string'?item.isrc:undefined,
        youtubeEmbedAllowed:item.youtubeEmbedAllowed===true, metadataAt:typeof item.metadataAt==='number'?item.metadataAt:undefined,userTitle:item.userTitle===true,
        artwork:(item.source==='Audius'||item.source==='Jamendo'||item.source==='YouTube'||item.source==='Openverse')?secureImage(item.artwork):undefined })
    }
    const clean=result.map(t=>{
      if(t.source==='YouTube' && !t.userTitle && (!t.metadataAt || Date.now()-t.metadataAt>29*86400000))
        return {...t,title:'Сохранённое видео',artist:'YouTube',duration:0,artwork:undefined,metadataAt:undefined,youtubeEmbedAllowed:false}
      return t
    })
    return clean
  } catch { return [] }
}
export function readOnlineFavorites():OnlineTrack[]{
  try{const clean=sanitizeOnlineTracks(JSON.parse(localStorage.getItem(BOOKMARK_KEY)||'[]'));try{writeOnlineFavorites(clean)}catch{/* read-only */}return clean}catch{return []}
}
export function writeOnlineFavorites(items: OnlineTrack[]): void {
  localStorage.setItem(BOOKMARK_KEY, JSON.stringify(items.map(({streamUrl: _streamUrl,...t})=>t)))
}

export function getEmbed(track: OnlineTrack): {url:string; height:number} | null {
  const safe = officialLink(track.href,track.source)
  if (!safe) return null
  const url = new URL(safe)
  const path = url.pathname.split('/').filter(Boolean)
  if(track.source==='YouTube'){
    const id=track.id.startsWith('youtube:')?track.id.slice(8):''
    if(track.youtubeEmbedAllowed&&track.metadataAt&&Date.now()-track.metadataAt<29*86400000&&/^[A-Za-z0-9_-]{11}$/.test(id))return {url:'https://www.youtube-nocookie.com/embed/'+id,height:220}
  }
  if (track.source==='Audius') {
    const id = track.id.startsWith('audius:') ? track.id.slice(7) : ''
    if (/^[a-zA-Z0-9]+$/.test(id)) return {url:'https://audius.co/embed/track/'+id+'?flavor=compact',height:150}
  }
  if (track.source==='Apple Music') {
    const i=url.searchParams.get('i')
    if (path.length===4 && /^[a-z]{2}$/i.test(path[0]) && path[1]==='album' && /^\d+$/.test(path[3]) && i && /^\d+$/.test(i))
      return {url:'https://embed.music.apple.com'+url.pathname+'?i='+i,height:175}
    if (path.length===4 && /^[a-z]{2}$/i.test(path[0]) && path[1]==='song' && /^\d+$/.test(path[3]))
      return {url:'https://embed.music.apple.com'+url.pathname,height:175}
  }
  if (track.source==='Spotify' && path.length===2 && path[0]==='track' && /^[A-Za-z0-9]+$/.test(path[1]))
    return {url:'https://open.spotify.com/embed/track/'+path[1],height:152}
  if (track.source==='Deezer' && /^\d+$/.test(path.at(-1)||'') && path.at(-2)==='track')
    return {url:'https://widget.deezer.com/widget/auto/track/'+path.at(-1),height:150}
  if (track.source==='SoundCloud' && path.length===2 && !['search','discover','you','sets','charts','stream'].includes(path[0]))
    return {url:'https://w.soundcloud.com/player/?url='+encodeURIComponent('https://soundcloud.com/'+path.join('/'))+'&auto_play=false',height:166}
  return null
}

export function trackFromLink(value:string,title:string,artist:string): OnlineTrack | null {
  if (!title.trim()) return null
  try {
    const u = new URL(value.trim())
    if(u.protocol!=='https:' || u.username || u.password || u.port) return null
    const path=u.pathname.split('/').filter(Boolean)
    const source=(Object.keys(hosts) as OnlineSource[]).find(s=>hostMatches(s,u.hostname))
    if(!source) return null
    let id='',href=''
    if(source==='YouTube'){
      const video=u.hostname==='youtu.be'?path[0]:path[0]==='watch'?u.searchParams.get('v'):path[0]==='shorts'?path[1]:null
      if(video&&/^[A-Za-z0-9_-]{11}$/.test(video)){id='youtube:'+video;href='https://www.youtube.com/watch?v='+video}
    }else if(source==='Bandcamp' && path[0]==='track' && path.length===2 && u.hostname.endsWith('.bandcamp.com')){
      href='https://'+u.hostname+u.pathname;id='bandcamp:'+u.hostname+u.pathname
    }else if(source==='Free Music Archive' && path[0]==='music' && path.length>=3){
      href='https://freemusicarchive.org'+u.pathname;id='fma:'+u.pathname
    }else if(source==='Openverse' && path[0]==='audio' && /^[0-9a-f-]{36}$/i.test(path[1]||'')){
      id='openverse:'+path[1];href='https://openverse.org/audio/'+path[1]
    }else if(source==='Spotify' && path.at(-2)==='track' && /^[A-Za-z0-9]{22}$/.test(path.at(-1)||'')) {
      id='spotify:'+path.at(-1); href='https://open.spotify.com/track/'+path.at(-1)
    } else if(source==='Deezer' && path.at(-2)==='track' && /^\d+$/.test(path.at(-1)||'')) {
      id='deezer:'+path.at(-1); href='https://www.deezer.com/track/'+path.at(-1)
    } else if(source==='SoundCloud' && path.length===2 && path.every(x=>/^[a-zA-Z0-9_-]+$/.test(x)) && !['search','discover','you','sets','charts','stream','tags','stations'].includes(path[0])) {
      id='soundcloud:'+path.join('/'); href='https://soundcloud.com/'+path.join('/')
    } else if(source==='Apple Music') {
      const song=u.searchParams.get('i') || (path[1]==='song'?path.at(-1):'')
      if(song && /^\d+$/.test(song)) { id='apple:'+song; href='https://music.apple.com'+u.pathname+(path[1]==='album'?'?i='+song:'') }
    } else if(source==='Jamendo' && path[0]==='track' && /^\d+$/.test(path[1]||'')) {
      id='jamendo:'+path[1]; href='https://www.jamendo.com/'+path.join('/')
    } else if(source==='Audius' && path.length===2) {
      id='audius-link:'+path.join('/'); href='https://audius.co/'+path.join('/')
    }
    if(!id || !href) return null
    const track={id,title:title.trim(),artist:artist.trim()||'Неизвестный исполнитель',duration:0,href,source,userTitle:true}
    if(source==='Apple Music' && !(path.length===4 && /^[a-z]{2}$/i.test(path[0]) && /^\d+$/.test(path[3]) && (path[1]==='song' || path[1]==='album'))) return null
    return track
  } catch { return null }
}

export async function searchJamendo(query:string, signal:AbortSignal, clientId:string, offset=0):Promise<OnlineTrack[]> {
  const endpoint=new URL('https://api.jamendo.com/v3.0/tracks/')
  endpoint.searchParams.set('client_id',clientId)
  endpoint.searchParams.set('format','json')
  endpoint.searchParams.set('limit','25')
  endpoint.searchParams.set('include','musicinfo')
  if(offset>0)endpoint.searchParams.set('offset',String(offset))
  endpoint.searchParams.set('search',translations[query.toLocaleLowerCase()] ?? query)
  endpoint.searchParams.set('track_type','single albumtrack')
  const payload=await readResponse(endpoint,signal)
  if(!payload || typeof payload!=='object' || !('headers' in payload) || !payload.headers ||
    typeof payload.headers!=='object' || !('status' in payload.headers) || payload.headers.status!=='success' ||
    !('results' in payload) || !Array.isArray(payload.results)) throw new Error('Проверь Client ID Jamendo.')
  const result:OnlineTrack[]=[]
  const seen=new Set<string>()
  for(const raw of payload.results) {
    if(!raw || typeof raw!=='object' || !/^\d+$/.test(String(raw.id)) || typeof raw.name!=='string' || !raw.name.trim()) continue
    const id='jamendo:'+raw.id
    if(seen.has(id)) continue
    const href=officialLink(raw.shareurl,'Jamendo')
    if(!href) continue
    seen.add(id)
    result.push({id,title:raw.name,artist:typeof raw.artist_name==='string'?raw.artist_name:'Неизвестный исполнитель',
      duration:Number.isFinite(Number(raw.duration))?Math.max(0,Number(raw.duration)):0,
      href,source:'Jamendo',artwork:secureImage(raw.image),downloadable:raw.audiodownload_allowed===true,
      license:typeof raw.license_ccurl==='string'?raw.license_ccurl:undefined, streamUrl:jamendoStream(raw.audio),
      genre:Array.isArray(raw.musicinfo?.tags?.genres)?raw.musicinfo.tags.genres.find((t:unknown)=>typeof t==='string'):undefined,
      tags:[raw.musicinfo?.tags?.genres,raw.musicinfo?.tags?.vartags,raw.musicinfo?.tags?.instruments].flatMap(x=>Array.isArray(x)?x.filter((t:unknown)=>typeof t==='string'):[]).slice(0,20)})
  }
  return result
}

// The API-provided stream URL is used only for user-initiated streamed playback.
export function jamendoStream(value:unknown):string|undefined{
  if(typeof value!=='string')return
  try{
    const u=new URL(value)
    if(u.protocol==='https:' && !u.username&&!u.password&&!u.port&&
       (u.hostname.endsWith('.jamendo.com')||u.hostname==='jamendo.com'))return u.href
  }catch{/* invalid */}
}
export async function jamendoById(id:string, clientId:string, signal:AbortSignal){
  if(!/^\d+$/.test(id)||!clientId)throw new Error('Нужен Client ID Jamendo.')
  const u=new URL('https://api.jamendo.com/v3.0/tracks/')
  u.searchParams.set('id',id);u.searchParams.set('client_id',clientId);u.searchParams.set('format','json');u.searchParams.set('track_type','single albumtrack')
  const p=await readResponse(u,signal)
  if(!p||typeof p!=='object'||!('headers' in p)||!p.headers||typeof p.headers!=='object'||!('status' in p.headers)||p.headers.status!=='success'||!('results' in p)||!Array.isArray(p.results))throw new Error('Проверь Client ID Jamendo.')
  const item=p.results.find(t=>String(t?.id)===id)
  if(!item)throw new Error('Трек недоступен.')
  return item
}
// Only metadata is requested. The standard visible YouTube player plays videos.
export async function searchYouTube(query:string,signal:AbortSignal,key:string):Promise<OnlineTrack[]>{
  const url=new URL('https://www.googleapis.com/youtube/v3/search')
  const params={part:'snippet',q:query,type:'video',videoCategoryId:'10',videoEmbeddable:'true',maxResults:'15',key}
  Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v))
  const response=await fetch(url,{signal,credentials:'omit'})
  if(response.status===403||response.status===400)throw new Error('YouTube: проверь API key или лимит запросов.')
  if(!response.ok)throw new Error('Каталог временно недоступен.')
  const data=await response.json()
  if(!Array.isArray(data.items))throw new Error('Каталог временно недоступен.')
  const result:OnlineTrack[]=[]
  const seen=new Set<string>()
  // Safely decode entities as text, not HTML.
  const decode=(v:unknown)=>typeof v==='string'?v.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>'):''
  for(const item of data.items){
    const id=item?.id?.videoId, snippet=item?.snippet
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(id)||seen.has(id)||!snippet||!snippet.title)continue
    seen.add(id)
    result.push({id:'youtube:'+id,title:decode(snippet.title),artist:decode(snippet.channelTitle)||'YouTube',duration:0,
      source:'YouTube',href:'https://www.youtube.com/watch?v='+id,artwork:secureImage(snippet.thumbnails?.medium?.url??snippet.thumbnails?.default?.url),metadataAt:Date.now()})
  }
  if(result.length){
    const details=new URL('https://www.googleapis.com/youtube/v3/videos')
    details.searchParams.set('part','status')
    details.searchParams.set('id',result.map(t=>t.id.slice(8)).join(','))
    details.searchParams.set('key',key)
    try{
      const metadata=await readResponse(details,signal)
      if(metadata&&typeof metadata==='object'&&'items' in metadata&&Array.isArray(metadata.items)){
        for(const t of result){
          const item=metadata.items.find(v=>v?.id===t.id.slice(8))
          t.youtubeEmbedAllowed=item?.status?.embeddable===true&&item.status.madeForKids===false
        }
      }
    }catch(e){if(signal.aborted)throw e}
  }
  return result
}
export async function searchOpenverse(query:string,signal:AbortSignal):Promise<OnlineTrack[]>{
  const url=new URL('https://api.openverse.org/v1/audio/')
  url.searchParams.set('q',translations[query.toLocaleLowerCase()]??query)
  url.searchParams.set('category','music')
  url.searchParams.set('page_size','15')
  const payload=await readResponse(url,signal)
  if(!payload||typeof payload!=='object'||!('results' in payload)||!Array.isArray(payload.results))throw new Error('Каталог временно недоступен.')
  const result:OnlineTrack[]=[]
  const seen=new Set<string>()
  for(const item of payload.results){
    if(!item||typeof item.id!=='string'||!(/^[0-9a-f-]{36}$/i.test(item.id))||seen.has(item.id)||typeof item.title!=='string')continue
    seen.add(item.id)
    // Openverse indexes licenses, but does not warrant their validity. Do not fetch the audio URL.
    result.push({id:'openverse:'+item.id,title:item.title,artist:typeof item.creator==='string'?item.creator:'Неизвестный исполнитель',
      duration:typeof item.duration==='number'&&item.duration>0?Math.round(item.duration/1000):0,source:'Openverse',
      href:'https://openverse.org/audio/'+item.id,license:typeof item.license==='string'?item.license:undefined})
  }
  return result
}
