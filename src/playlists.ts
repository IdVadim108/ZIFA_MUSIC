import {sanitizeOnlineTracks} from './onlineSearch'
import type {OnlineTrack} from './onlineSearch'
export type PlaylistEntry={id:string;title:string;artist:string;duration:number;online?:OnlineTrack}
export type Playlist={id:string;name:string;entries:PlaylistEntry[];created:number}
const KEY='zifa.v1.playlists'
export function readPlaylists():Playlist[]{
  try{
    const raw=JSON.parse(localStorage.getItem(KEY)||'[]')
    if(!Array.isArray(raw))return []
    const result:Playlist[]=[],ids=new Set<string>()
    for(const p of raw){
      if(!p||typeof p.id!=='string'||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||!Array.isArray(p.entries))continue
      ids.add(p.id)
      const seen=new Set<string>(),entries:PlaylistEntry[]=[]
      for(const t of p.entries){
        if(!t||typeof t.id!=='string'||seen.has(t.id)||typeof t.title!=='string'||typeof t.artist!=='string')continue
        const online=t.online?sanitizeOnlineTracks([t.online])[0]:undefined
        if(t.online&&(!online||online.id!==t.id))continue
        if(!online&&!t.id.startsWith('local:'))continue
        seen.add(t.id)
        entries.push({id:t.id,title:online?.title??t.title,artist:online?.artist??t.artist,duration:online?.duration??(Number.isFinite(t.duration)?t.duration:0),online})
      }
      result.push({id:p.id,name:p.name.trim().slice(0,80),entries:entries.slice(0,1000),created:Number.isFinite(p.created)?p.created:0})
    }
    return result.slice(0,200)
  }catch{return []}
}
export function savePlaylists(items:Playlist[]){
  localStorage.setItem(KEY,JSON.stringify(items))
}
export function makePlaylist(name:string):Playlist{
  return {id:'playlist:'+(globalThis.crypto?.randomUUID?.()??(Date.now()+'-'+Math.random().toString(36).slice(2))),name:name.trim().slice(0,80),entries:[],created:Date.now()}
}
export function entryFor(t:PlaylistEntry):PlaylistEntry{
  const online=t.online?sanitizeOnlineTracks([t.online])[0]:undefined
  return {id:t.id,title:t.title,artist:t.artist,duration:t.duration,online}
}
