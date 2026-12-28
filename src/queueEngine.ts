export type RepeatMode='off'|'all'|'one'
export type QueueState<T extends {id:string}>={original:T[];order:T[];index:number}
export function uniqueTracks<T extends {id:string}>(tracks:T[]):T[]{
  const seen=new Set<string>();return tracks.filter(t=>!seen.has(t.id)&&(seen.add(t.id),true))
}
export function shuffleItems<T>(items:T[],random=Math.random):T[]{
  const copy=[...items]
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}
  return copy
}
export function makeQueue<T extends {id:string}>(all:T[],selected:T,shuffle:boolean):QueueState<T>{
  const original=uniqueTracks(all.some(t=>t.id===selected.id)?all.map(t=>t.id===selected.id?selected:t):[selected,...all])
  const order=shuffle?[selected,...shuffleItems(original.filter(t=>t.id!==selected.id))]:original
  return {original,order,index:order.findIndex(t=>t.id===selected.id)}
}
export function advanceQueue<T extends {id:string}>(q:QueueState<T>,direction:-1|1,repeat:RepeatMode,automatic:boolean,shuffle:boolean,eligible:(t:T)=>boolean):T|undefined{
  const current=q.order[q.index]
  if(automatic&&repeat==='one'&&current&&eligible(current))return current
  if(!q.order.length)return
  let next=q.index+direction
  let examined=0
  while(examined<q.order.length){
    if(next<0||next>=q.order.length){
      if(repeat!=='all')return
      if(shuffle&&direction===1&&q.order.length>1){
        const shuffled=shuffleItems(q.original)
        if(shuffled[0]?.id===current?.id)[shuffled[0],shuffled[1]]=[shuffled[1],shuffled[0]]
        q.order=shuffled
      }
      next=direction===1?0:q.order.length-1
    }
    const track=q.order[next]
    if(eligible(track)){q.index=next;return track}
    next+=direction;examined++
  }
}
export const cycleRepeat=(mode:RepeatMode):RepeatMode=>mode==='off'?'all':mode==='all'?'one':'off'
