import assert from 'node:assert/strict'
import {makeQueue,advanceQueue,cycleRepeat} from '../src/queueEngine.ts'
import {tryKindMessage} from '../src/easterEggs.ts'
const list=['a','b','c'].map(id=>({id})),ok=()=>true
let q=makeQueue(list,list[0],false)
assert.equal(advanceQueue(q,1,'off',true,false,ok).id,'b')
assert.equal(advanceQueue(q,1,'off',true,false,ok).id,'c')
assert.equal(advanceQueue(q,1,'off',true,false,ok),undefined)
assert.equal(advanceQueue(q,1,'all',true,false,ok).id,'a')
assert.equal(advanceQueue(q,1,'one',true,false,ok).id,'a')
assert.equal(advanceQueue(q,1,'one',false,false,ok).id,'b')
assert.equal(advanceQueue(q,1,'all',true,false,t=>t.id==='a').id,'a')
for(let i=0;i<100;i++){
  q=makeQueue(list,list[0],true)
  const rest=[advanceQueue(q,1,'off',true,true,ok).id,advanceQueue(q,1,'off',true,true,ok).id]
  assert.equal(new Set(rest).size,2);assert(!rest.includes('a'))
  assert.notEqual(advanceQueue(q,1,'all',true,true,ok).id,rest.at(-1))
}
assert.equal(cycleRepeat(cycleRepeat(cycleRepeat('off'))),'off')
const map=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)}})
const day=new Date('2026-12-28T08:00:00');let messages=0
for(let i=0;i<100;i++)if(tryKindMessage(day,()=>0))messages++
assert.equal(messages,1)
for(let step=1;step<5;step++)for(let i=0;i<4;i++)if(tryKindMessage(new Date(day.getTime()+step*60*60000),()=>0))messages++
assert.equal(messages,3)
console.log('Queue and kind message checks passed')
