import { useEffect, useRef } from 'react'

// ZIFA original ornaments. All drawing is local; no external assets or requests.
type Point = [number, number]
type Shape = Point[][]
const N=66,PI=Math.PI
const circle:Point[]=Array.from({length:97},(_,i)=>[80+55*Math.cos(i*2*PI/96),80+55*Math.sin(i*2*PI/96)])
const point:Point[]=[[80,80],[80,80]]
const forms:Shape[]=[
  [circle,[[44,38],[80,70],[116,38]],[[38,46],[70,80],[38,114]],[[122,46],[90,80],[122,114]],[[44,122],[80,90],[116,122]]],
  [[[80,126],[80,55],[62,37],[42,37],[26,53],[26,70],[40,84],[61,84],[61,67],[51,58],[43,58]],[[80,55],[98,37],[118,37],[134,53],[134,70],[120,84],[99,84],[99,67],[109,58],[117,58]],point,point,point],
  [[[22,95],[43,74],[63,91],[88,58],[113,88],[128,72],[140,84]],point,point,point,point],
  [[[80,24],[138,121],[22,121],[80,24]],[[80,51],[112,107],[48,107],[80,51]],[[48,107],[80,76],[112,107]],point,point]
]
function sample(src:Point[]):Point[]{
  const lengths=[0]
  for(let i=1;i<src.length;i++)lengths.push(lengths[i-1]+Math.hypot(src[i][0]-src[i-1][0],src[i][1]-src[i-1][1]))
  const total=lengths[lengths.length-1]
  if(total<.01)return Array.from({length:N},()=>[80,80])
  return Array.from({length:N},(_,k)=>{
    const d=total*k/(N-1);let i=1
    while(i<lengths.length-1&&lengths[i]<d)i++
    const a=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1)
    return [src[i-1][0]+(src[i][0]-src[i-1][0])*a,src[i-1][1]+(src[i][1]-src[i-1][1])*a]
  })
}
const shapes=forms.map(f=>f.map(sample))
const knot:Shape=Array.from({length:5},(_,j)=>Array.from({length:N},(_,i)=>{
  const a=i/(N-1),ang=a*PI*(3.2+j*.23)+j*1.3,r=3.2+4.1*Math.sin(a*PI*3+j*.9)**2
  return [80+Math.cos(ang)*r+2.3*Math.sin(a*PI*7+j),80+Math.sin(ang)*r+1.6*Math.cos(a*PI*7+j)]
}))
function fold(shape:Shape,p:number):Shape{
  const ph=p*p*(3-2*p),bend=Math.sin(PI*ph),theta=bend*.36,cs=Math.cos(theta),sn=Math.sin(theta)
  return shape.map((line,j)=>line.map(([x,y],i)=>{
    const [kx,ky]=knot[j][i]
    let dx=(x-80)*(1-ph)+(kx-80)*ph,dy=(y-80)*(1-ph)+(ky-80)*ph
    dx+=bend*6*Math.sin(i/(N-1)*PI*5+j)*ph
    dy+=bend*5*Math.cos(i/(N-1)*PI*4+j*.8)*ph
    return [80+dx*cs-dy*sn,80+dx*sn+dy*cs]
  }))
}
export function OrnamentLoader({size=28,inverse=false,speed=1}:{size?:number;inverse?:boolean;speed?:number}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const halo=useRef<HTMLSpanElement>(null)
  useEffect(()=>{
    const el=canvas.current,glow=halo.current
    if(!el||!glow)return
    const ctx=el.getContext('2d')
    if(!ctx)return
    const pixels=Math.round(size*Math.min(3,window.devicePixelRatio||1))
    el.width=pixels;el.height=pixels
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const draw=(t:number)=>{
      const current=Math.floor(t/2900)%shapes.length,position=t%2900
      let paths=shapes[current]
      if(position>=1700){
        const p=(position-1700)/1200
        paths=p<.5?fold(shapes[current],p*2):fold(shapes[(current+1)%shapes.length],(1-p)*2)
      }
      glow.style.opacity=String(.43+.30*(1-Math.cos(t/4900*PI*2))/2)
      ctx.setTransform(pixels/160,0,0,pixels/160,0,0)
      ctx.clearRect(0,0,160,160);ctx.lineJoin='round';ctx.lineCap='round'
      ctx.strokeStyle=inverse?'#f5f1e6':'#486b52';ctx.lineWidth=8.8
      for(const line of paths){
        if(line.every(([x,y])=>Math.abs(x-80)+Math.abs(y-80)<.1))continue
        ctx.beginPath();ctx.moveTo(...line[0])
        for(let i=1;i<line.length;i++)ctx.lineTo(...line[i])
        ctx.stroke()
      }
    }
    let frame=0,started=0,last=-100
    const tick=(now:number)=>{
      if(!started)started=now
      if(now-last>=32){draw((now-started)*speed);last=now}
      frame=requestAnimationFrame(tick)
    }
    const refresh=()=>{
      cancelAnimationFrame(frame);started=0;last=-100;draw(0)
      if(!media.matches&&!document.hidden)frame=requestAnimationFrame(tick)
    }
    refresh()
    media.addEventListener('change',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{cancelAnimationFrame(frame);media.removeEventListener('change',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[size,inverse,speed])
  return <span className={'ornament-loader'+(inverse?' inverse':'')} style={{width:size,height:size}} aria-hidden="true"><span className="ornament-halo" ref={halo}/><canvas ref={canvas} width={size} height={size}/></span>
}
