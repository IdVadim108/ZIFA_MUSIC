import {useEffect,useState} from 'react'
import {browseAudiusMood,searchAudius,searchApple,searchJamendo} from './onlineSearch'
import type {OnlineTrack} from './onlineSearch'
import type {Listen,TasteTrack} from './userPreferences'
import {clean} from './userPreferences'
import {sameRecording} from './trackMatches'
export type Mood='all'|'calm'|'energy'|'sad'|'love'|'focus'|'sleep'
type Theme={moods:string[];genres:string[];queries:string[];tags:string[]}
const themes:Record<Exclude<Mood,'all'>,Theme>={
  calm:{moods:['Peaceful','Easygoing','Tender'],genres:['Ambient','Acoustic','Jazz','Downtempo','Lo-Fi'],queries:['acoustic','ambient','smooth jazz'],tags:['calm','relax','peaceful','ambient','easygoing','chill']},
  energy:{moods:['Energizing','Upbeat','Excited'],genres:['House','Electronic','Rock','Funk','Techno','Disco','Pop'],queries:['dance','workout','house','rock'],tags:['energy','energetic','energizing','upbeat','dance','excited','workout','house']},
  sad:{moods:['Melancholy','Yearning','Sentimental'],genres:['Acoustic','Alternative','Indie','Blues','Soundtrack'],queries:['melancholy','sad','acoustic'],tags:['sad','melancholy','yearning','sentimental','brooding']},
  love:{moods:['Romantic','Tender','Sensual'],genres:['R&B/Soul','Pop','Jazz','Acoustic'],queries:['romantic','love songs','soul'],tags:['romantic','love','tender','sensual']},
  focus:{moods:['Peaceful','Sophisticated','Cool'],genres:['Lo-Fi','Ambient','Classical','Jazz','Soundtrack','Downtempo'],queries:['lofi','instrumental','focus'],tags:['focus','study','lo-fi','lofi','instrumental','ambient']},
  sleep:{moods:['Peaceful','Tender'],genres:['Ambient','Classical','Downtempo'],queries:['sleep','ambient','soft piano'],tags:['sleep','peaceful','ambient','lullaby','relax']},
}
export function matchesMood(t:Pick<TasteTrack,'genre'|'moodTag'|'tags'>,m:Mood){
  if(m==='all')return true
  const theme=themes[m],values=[t.genre,t.moodTag,...(t.tags||[])].filter((x):x is string=>typeof x==='string').map(clean)
  return values.some(v=>theme.tags.some(tag=>v===clean(tag))||theme.moods.some(tag=>v===clean(tag))||
    ((m==='focus'||m==='sleep'||m==='calm')&&theme.genres.some(tag=>v===clean(tag))))
}
const valid=(s:string)=>!!s&&clean(s)!=='неизвестный исполнитель'&&clean(s)!=='unknown artist'
export function tasteProfile(listens:Listen[],favorites:TasteTrack[]){
  const genres=new Map<string,{value:string;weight:number}>(),artists=new Map<string,{value:string;weight:number}>()
  const add=(map:Map<string,{value:string;weight:number}>,raw:unknown,w:number)=>{
    if(typeof raw!=='string'||!valid(raw))return
    const key=clean(raw),old=map.get(key)
    map.set(key,{value:old?.value||raw,weight:(old?.weight||0)+w})
  }
  for(const t of favorites){add(artists,t.artist,5);add(genres,t.genre,4)}
  for(const t of listens.slice(0,60)){
    const w=Math.min(8,t.count)*Math.max(.2,1-(Date.now()-t.lastPlayed)/90/86400000)
    add(artists,t.artist,w);add(genres,t.genre,w)
  }
  const ranked=(m:typeof genres)=>[...m.values()].sort((a,b)=>b.weight-a.weight).map(x=>x.value)
  return {artists:ranked(artists).slice(0,5),genres:ranked(genres).slice(0,5)}
}
type State={status:'idle'|'loading'|'ready'|'error';tracks:OnlineTrack[];partial?:boolean}
const cache=new Map<string,{expires:number;state:State}>()
const direct=(t:OnlineTrack)=>t.source==='Audius'&&!t.restricted||t.source==='Jamendo'&&!!t.streamUrl
function diversify(lists:OnlineTrack[][],artists:string[],genres:string[],seed:number){
  const rank=(t:OnlineTrack)=>Number(direct(t))*5+Number(!!t.downloadable)*2+
    (genres.some(g=>clean(g)===clean(t.genre||''))?3:0)+(artists.some(a=>clean(a)===clean(t.artist))?2:0)
  const sorted=lists.map(ts=>ts.map((t,i)=>({t,i,score:rank(t)})).sort((a,b)=>b.score-a.score||a.i-b.i).map(x=>x.t))
  // Rotate each provider's results on request; interleave official catalogs.
  const rotated=sorted.map(ts=>{const start=ts.length?Math.min(seed%4,ts.length-1):0;return [...ts.slice(start),...ts.slice(0,start)]})
  const result:OnlineTrack[]=[],perArtist=new Map<string,number>(),seen=new Set<string>()
  const add=(track:OnlineTrack,cap:number)=>{
    const artist=clean(track.artist)
    if(seen.has(track.id)||result.some(t=>sameRecording(t,track))||(perArtist.get(artist)||0)>=cap)return
    seen.add(track.id);perArtist.set(artist,(perArtist.get(artist)||0)+1);result.push(track)
  }
  // Two direct-source lanes, one Apple lane where available.
  for(let i=0;i<25&&result.length<12;i++){for(const lane of [0,1,0,2]){const track=rotated[lane]?.shift();if(track&&result.length<12)add(track,2)}}
  // If catalog is small, allow more tracks by the same artist.
  if(result.length<6)for(const t of sorted.flat())if(result.length<12)add(t,4)
  return result
}
export function useRecommendations(mood:Mood,enabled:boolean,artists:string[],genres:string[],jamendoId:string,refresh:number,excludedIds:string[]){
  const [state,setState]=useState<State>({status:'idle',tracks:[]})
  const [stateKey,setStateKey]=useState('')
  const artistKey=artists.join('|'),genreKey=genres.join('|'),excludedKey=excludedIds.slice().sort().join('|')
  const seed=Math.floor(Date.now()/86400000)+refresh
  const key=[mood,artistKey,genreKey,jamendoId,seed,excludedKey].join('::')
  useEffect(()=>{
    if(!enabled){setState({status:'idle',tracks:[]});setStateKey('');return}
    setStateKey(key)
    const hit=cache.get(key)
    if(hit&&hit.expires>Date.now()){setState(hit.state);return}
    const controller=new AbortController(),signal=controller.signal
    let cancelled=false
    const timer=window.setTimeout(()=>controller.abort(),16000)
    setState({status:'loading',tracks:[]})
    const a=artistKey.split('|').filter(Boolean),g=genreKey.split('|').filter(Boolean)
    const theme=mood==='all'?null:themes[mood]
    const variant=theme?theme.queries[seed%theme.queries.length]:(g[refresh%Math.max(g.length,1)]||a[refresh%Math.max(a.length,1)]||'indie')
    const preferred=theme?theme.genres.find(v=>g.some(x=>clean(x)===clean(v)))||'':''
    const moodTag=theme?theme.moods[seed%theme.moods.length]:''
    const offset=(refresh%3)*10
    const aud=async()=>{
      if(!theme)return searchAudius(variant,signal)
      try {
        const first=await browseAudiusMood(moodTag,preferred,offset,signal)
        if(first.length>=5)return first
        if(preferred||offset){const more=await browseAudiusMood(moodTag,'',0,signal);if(more.length)return [...first,...more]}
        if(first.length)return first
      }catch(e){if(signal.aborted)throw e}
      return searchAudius(variant,signal)
    }
    const jobs=[aud(),jamendoId?searchJamendo(variant,signal,jamendoId,offset):Promise.resolve([]),searchApple(variant,signal)]
    void Promise.allSettled(jobs).then(results=>{
      if(cancelled)return
      const excluded=new Set(excludedKey.split('|'))
      const lists=results.map(r=>r.status==='fulfilled'?r.value.filter(t=>!excluded.has(t.id)&&!t.restricted):[])
      const tracks=diversify(lists,a,g,seed)
      const failed=results.some(r=>r.status==='rejected')
      const next:State={status:!tracks.length&&failed?'error':'ready',tracks,partial:failed&&!!tracks.length}
      if(cache.size>40)cache.clear()
      if(next.status==='ready'&&!next.partial)cache.set(key,{expires:Date.now()+5*60000,state:next})
      setState(next)
    }).finally(()=>window.clearTimeout(timer))
    return()=>{cancelled=true;window.clearTimeout(timer);controller.abort()}
  },[enabled,key,artistKey,genreKey,excludedKey,mood,jamendoId,seed,refresh])
  return !enabled?{status:'idle',tracks:[]} as State:stateKey===key?state:{status:'loading',tracks:[]} as State
}
