import {sanitizeOnlineTracks} from './onlineSearch'
import type {OnlineTrack} from './onlineSearch'
export type SessionItem={id:string;online?:OnlineTrack}
export type PlayerMemory={track:SessionItem;position:number;queue:SessionItem[]}
const KEY='zifa.v1.playerMemory'
function validItem(x:unknown):SessionItem|undefined{
  if(!x||typeof x!=='object'||!('id' in x)||typeof x.id!=='string')return
  if(x.id.startsWith('local:'))return {id:x.id}
  if('online' in x){const online=sanitizeOnlineTracks([x.online])[0];if(online?.id===x.id)return {id:x.id,online}}
}
export function readPlayerMemory():PlayerMemory|null{
  try{
    const x=JSON.parse(localStorage.getItem(KEY)||'null')
    const track=validItem(x?.track)
    if(!track)return null
    return {track,position:Number.isFinite(x.position)?Math.max(0,x.position):0,queue:Array.isArray(x.queue)?x.queue.slice(0,150).map(validItem).filter((t:SessionItem|undefined):t is SessionItem=>!!t):[]}
  }catch{return null}
}
export function savePlayerMemory(track:SessionItem,position:number,queue:SessionItem[]=[]){
  try{
    const safe=validItem(track);if(!safe){localStorage.removeItem(KEY);return}
    localStorage.setItem(KEY,JSON.stringify({track:safe,position:Number.isFinite(position)?Math.max(0,position):0,queue:queue.slice(0,150).map(validItem).filter(Boolean)}))
  }catch{/* optional, no playback impact */}
}
