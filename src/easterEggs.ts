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
    if(state.count<3&&now.getTime()-state.last>45*60000&&state.actions>=3&&random()<.22){
      const hour=now.getHours()
      const greeting=hour>=5&&hour<12?greetings.morning:hour>=18&&hour<24?greetings.evening:greetings.day
      const choices=[greeting,...compliments].filter(t=>t!==state.lastText)
      result=choices[Math.floor(random()*choices.length)]||choices[0]
      state.last=now.getTime();state.count++;state.actions=0;state.lastText=result
    }
    localStorage.setItem(KEY,JSON.stringify(state));return result
  }catch{return null}
}
