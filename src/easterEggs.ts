const KEY='zifa.v1.kindMessages'
const compliments=['Зифа, ты просто чудесна!','Пусть этот день будет таким же красивым, как ты, Зифа.','Зифа, пусть музыка поднимает настроение.','Улыбнись, Зифа. Ты прекрасна!','Зифа, этот момент — только для тебя.','Ты делаешь мир теплее, Зифа.']
const greetings={morning:'Доброе утро, Зифа!',day:'Хорошего дня, Зифа!',evening:'Добрый вечер, Зифа!'}
/** Only imported by the development-only preview. No storage access. */
export function kindMessageExamples():string[]{
  return [greetings.morning,greetings.day,greetings.evening,...compliments]
}
export const KIND_LIMIT=7
export const KIND_DISPLAY_MS=10000
// Hearts may request a message immediately, but never flood the player.
export const KIND_GAP_MS=60000
export type KindState={version:2;day:string;count:number;last:number;lastText?:string;listened:number;firstAfter:number;tracks:number;nextAfter:number;pending:boolean}
const dayKey=(now:Date)=>[now.getFullYear(),now.getMonth()+1,now.getDate()].join('-')
const interval=(random:()=>number)=>[15,25,35][Math.min(2,Math.max(0,Math.floor(random()*3)))]
export function newKindState(now=new Date(),random=Math.random,lastText?:string):KindState{
  return {version:2,day:dayKey(now),count:0,last:0,lastText,listened:0,firstAfter:10+Math.min(5,Math.max(0,Math.floor(random()*6))),tracks:0,nextAfter:interval(random),pending:false}
}
export function normalizeKindState(state:KindState|undefined,now=new Date(),random=Math.random):KindState{
  if(state?.version===2&&state.day===dayKey(now)&&Number.isInteger(state.count)&&state.count>=0&&state.count<=KIND_LIMIT&&Number.isFinite(state.last)&&Number.isFinite(state.listened)&&state.listened>=0&&Number.isFinite(state.firstAfter)&&state.firstAfter>=10&&state.firstAfter<=15&&Number.isInteger(state.tracks)&&state.tracks>=0&&[15,25,35].includes(state.nextAfter)&&typeof state.pending==='boolean')return state
  return newKindState(now,random,typeof state?.lastText==='string'?state.lastText:undefined)
}
export function readKindState(now=new Date(),random=Math.random):KindState{
  try{return normalizeKindState(JSON.parse(localStorage.getItem(KEY)||'null')||undefined,now,random)}catch{return newKindState(now,random)}
}
export function writeKindState(state:KindState){try{localStorage.setItem(KEY,JSON.stringify(state))}catch{/* in-memory state remains available */}}
export type KindEvent={type:'listen';seconds:number}|{type:'track'}|{type:'favorite'}
export function recordKindEvent(state:KindState,event:KindEvent,now=new Date(),random=Math.random):KindState{
  state=normalizeKindState(state,now,random)
  if(state.count>=KIND_LIMIT)return state
  if(state.count===0){
    if(event.type!=='listen'||!Number.isFinite(event.seconds)||event.seconds<=0||state.pending)return state
    const listened=Math.min(state.firstAfter,state.listened+event.seconds)
    return {...state,listened,pending:listened>=state.firstAfter}
  }
  if(event.type==='track'){
    const tracks=state.tracks+1
    return tracks>=state.nextAfter?{...state,tracks:0,nextAfter:interval(random),pending:true}:{...state,tracks}
  }
  if(event.type==='favorite')return state.pending?state:{...state,pending:true}
  return state
}
// A single pending flag coalesces any number of due background messages.
// The quota is charged only when a foreground notification is actually claimed.
export function claimKindMessage(state:KindState,visible:boolean,now=new Date(),random=Math.random,returning=false):{state:KindState;message:string|null}{
  state=normalizeKindState(state,now,random)
  if(!visible||!state.pending||state.count>=KIND_LIMIT||state.count>0&&!returning&&now.getTime()-state.last<KIND_GAP_MS)return {state,message:null}
  const hour=now.getHours()
  const greeting=hour>=5&&hour<12?greetings.morning:hour>=18&&hour<24?greetings.evening:greetings.day
  const choices=[greeting,...compliments].filter(t=>t!==state.lastText)
  const message=state.count===0?greeting:choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))]
  return {state:{...state,pending:false,count:state.count+1,last:now.getTime(),lastText:message},message}
}

const NEW_YEAR='zifa.v1.newYear2027.seen'
let seenInSession=false
export function claimNewYear(now=new Date()):boolean{
  if(now.getFullYear()!==2027||now.getMonth()!==0||now.getDate()!==1||seenInSession)return false
  try{if(localStorage.getItem(NEW_YEAR))return false;localStorage.setItem(NEW_YEAR,'1')}catch{/* once in current session */}
  seenInSession=true
  return true
}

// A very short, quiet, original notification timbre. No separate media element,
// no modification of the player's volume and no audio in a hidden page.
let chimeContext:AudioContext|undefined
// Prime the existing quiet chime on a real click/keypress, without playing
// anything. No extra media element, volume changes or background chimes.
export function primeKindSound(){
  if(typeof document==='undefined'||document.hidden)return
  try{
    const C=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
    if(!C)return
    const ctx=chimeContext??(chimeContext=new C())
    if(ctx.state!=='running')void ctx.resume().catch(()=>{})
  }catch{/* visual notification remains independent */}
}
export function playKindSound(){
  if(document.hidden)return
  try{
    const C=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
    if(!C)return
    const ctx=chimeContext??(chimeContext=new C())
    const requested=Date.now()
    const draw=()=>{
      if(ctx.state!=='running'||document.hidden||Date.now()-requested>1500)return
      const t=ctx.currentTime
      for(const [frequency,level] of [[660,.035],[990,.009]]){
        const o=ctx.createOscillator(),g=ctx.createGain()
        o.type='sine';o.frequency.value=frequency
        g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(level,t+.045);g.gain.exponentialRampToValueAtTime(.0001,t+.85)
        o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.9)
        o.onended=()=>{o.disconnect();g.disconnect()}
      }
    }
    if(ctx.state==='running')draw()
    else void ctx.resume().then(draw).catch(()=>{})
  }catch{/* visual message works even where sound is blocked */}
}
