import {useEffect,useRef,useState} from 'react'
import type {CSSProperties,RefObject} from 'react'

export function Marquee({text}:{text:string}){
  const host=useRef<HTMLSpanElement>(null),measure=useRef<HTMLSpanElement>(null)
  const [distance,setDistance]=useState(0)
  useEffect(()=>{
    const update=()=>{if(host.current&&measure.current)setDistance(Math.max(0,Math.ceil(measure.current.scrollWidth-host.current.clientWidth)))}
    update()
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(update)
    if(host.current)ro?.observe(host.current)
    if(measure.current)ro?.observe(measure.current)
    return()=>ro?.disconnect()
  },[text])
  return <span className={'marquee'+(distance>3?' overflows':'')} ref={host} title={text}
    style={{'--marquee-distance':distance+'px','--marquee-duration':Math.max(9,Math.min(35,distance/30+5))+'s'} as CSSProperties}>
    <span className="marquee-static">{text}</span>
    <span className="marquee-motion" ref={measure} aria-hidden="true" key={text}>{text}</span>
  </span>
}

// Only a short visual response at the actual vertical boundary. Never cancel a
// touch event or use a delayed scroll lock; native vertical scrolling is preserved.
export function useEdgeBounce(root:RefObject<HTMLElement|null>){
  useEffect(()=>{
    const el=root.current;if(!el)return
    let target:HTMLElement|null=null,x=0,y=0,edge=0,resetTimer:number|undefined
    const reset=()=>{window.clearTimeout(resetTimer);target?.style.removeProperty('--edge-offset');target=null;edge=0}
    const start=(e:TouchEvent)=>{
      reset()
      if(e.touches.length!==1||!(e.target instanceof Element)||e.target.closest('input,textarea,select,.search-wrap'))return
      const node=e.target.closest<HTMLElement>('.mood-rail,.track-list,.search-results,.screen-2')
      if(!node||node.scrollHeight<=node.clientHeight+2||matchMedia('(prefers-reduced-motion: reduce)').matches)return
      target=node;x=e.touches[0].clientX;y=e.touches[0].clientY
      edge=node.scrollTop<=1?1:node.scrollTop+node.clientHeight>=node.scrollHeight-2?-1:0
    }
    const move=(e:TouchEvent)=>{
      if(!target||!edge||e.touches.length!==1)return
      const dx=e.touches[0].clientX-x,dy=e.touches[0].clientY-y
      if(Math.abs(dx)>Math.abs(dy)||dy*edge<=0||
         (edge===1&&target.scrollTop>2)||(edge===-1&&target.scrollTop+target.clientHeight<target.scrollHeight-3)){reset();return}
      target.style.setProperty('--edge-offset',String(edge*Math.min(10,Math.abs(dy)*.14))+'px')
      window.clearTimeout(resetTimer);resetTimer=window.setTimeout(reset,170)
    }
    el.addEventListener('touchstart',start,{passive:true})
    el.addEventListener('touchmove',move,{passive:true})
    el.addEventListener('touchend',reset,{passive:true});el.addEventListener('touchcancel',reset,{passive:true})
    return()=>{reset();el.removeEventListener('touchstart',start);el.removeEventListener('touchmove',move);el.removeEventListener('touchend',reset);el.removeEventListener('touchcancel',reset)}
  },[root])
}
