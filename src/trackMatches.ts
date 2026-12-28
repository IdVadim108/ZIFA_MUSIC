import type { OnlineTrack } from './onlineSearch'
import {onlineBackend} from './onlinePlayback'
type Identity={title:string;artist:string;duration:number;isrc?:string}
const norm=(s:string)=>s.normalize('NFKC').toLocaleLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()
export function sameRecording(a:Identity,b:Identity):boolean{
  if(a.isrc&&b.isrc)return a.isrc.toUpperCase()===b.isrc.toUpperCase()
  // Do not drop remix/live/version suffixes; unknown-length tracks are not auto-merged.
  return a.duration>0&&b.duration>0&&Math.abs(a.duration-b.duration)<=3&&
    norm(a.title)===norm(b.title)&&norm(a.artist)===norm(b.artist)&&
    norm(a.artist)!=='неизвестный исполнитель'
}
function priority(t:OnlineTrack){
  if(onlineBackend(t)==='audio')return t.downloadable?0:1
  if(t.source==='Apple Music')return 3
  return 4
}
export function findDuplicates(tracks:OnlineTrack[]):{best:OnlineTrack;alternatives:OnlineTrack[]}[]{
  const groups:OnlineTrack[][]=[]
  for(const t of tracks){
    // Provider-branded YouTube/Openverse data remains separate from recording matching.
    if(!['Jamendo','Audius','Apple Music'].includes(t.source))continue
    const g=groups.find(xs=>xs.every(x=>sameRecording(x,t))&&!xs.some(x=>x.source===t.source))
    if(g)g.push(t);else groups.push([t])
  }
  return groups.filter(xs=>xs.length>1).map(xs=>{
    const [best,...alternatives]=xs.sort((a,b)=>priority(a)-priority(b))
    return {best,alternatives}
  })
}
