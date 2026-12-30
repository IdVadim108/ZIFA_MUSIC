const KEY='zifa.v1.kindMessages'
const compliments=['Зифа, ты просто чудесна!','Пусть этот день будет таким же красивым, как ты, Зифа.','Зифа, пусть музыка поднимает настроение.','Улыбнись, Зифа. Ты прекрасна!','Зифа, этот момент — только для тебя.','Ты делаешь мир теплее, Зифа.']
const greetings={morning:'Доброе утро, Зифа!',day:'Хорошего дня, Зифа!',evening:'Добрый вечер, Зифа!'}
/** Only imported by the development-only preview. No storage access. */
export function kindMessageExamples():string[]{
  return [greetings.morning,greetings.day,greetings.evening,...compliments]
}
type State={day:string;count:number;last:number;actions:number;lastText?:string}
export function tryKindMessage(now=new Date(),random=Math.random):string|null{
  try{
    const day=[now.getFullYear(),now.getMonth()+1,now.getDate()].join('-')
    const old=JSON.parse(localStorage.getItem(KEY)||'null') as State|null
    const state:State=old&&old.day===day?{...old,actions:(old.actions||0)+1}:{day,count:0,last:old?.last||0,actions:1}
    let result:string|null=null
    if(state.count<3&&now.getTime()-state.last>45*60000&&(state.count===0||(state.actions>=3&&random()<.28))){
      const hour=now.getHours()
      const greeting=hour>=5&&hour<12?greetings.morning:hour>=18&&hour<24?greetings.evening:greetings.day
      const choices=[greeting,...compliments].filter(t=>t!==state.lastText)
      result=choices[Math.floor(random()*choices.length)]||choices[0]
      state.last=now.getTime();state.count++;state.actions=0;state.lastText=result
    }
    localStorage.setItem(KEY,JSON.stringify(state));return result
  }catch{return null}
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
export function playKindSound(){
  if(document.hidden)return
  try{
    const C=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
    if(!C)return
    const ctx=chimeContext??(chimeContext=new C())
    const draw=()=>{
      if(ctx.state!=='running'||document.hidden)return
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
    else if(navigator.userActivation?.isActive)void ctx.resume().then(draw).catch(()=>{})
  }catch{/* visual message works even where sound is blocked */}
}
