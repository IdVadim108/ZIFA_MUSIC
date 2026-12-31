import assert from 'node:assert/strict'
import {makeQueue,advanceQueue,cycleRepeat} from '../src/queueEngine.ts'
import {newKindState,recordKindEvent,claimKindMessage,normalizeKindState,readKindState,writeKindState,claimNewYear,KIND_LIMIT,KIND_GAP_MS} from '../src/easterEggs.ts'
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

const day=new Date('2026-12-31T08:00:00'), random=()=>0
let state=newKindState(day,random)
assert.equal(state.firstAfter,10)
assert.equal(newKindState(day,()=>.999).firstAfter,15)
assert.equal(newKindState(day,()=>.5).nextAfter,25)
assert.equal(newKindState(day,()=>.999).nextAfter,35)
state=recordKindEvent(state,{type:'listen',seconds:9},day,random)
assert.equal(claimKindMessage(state,true,day,random).message,null)
state=recordKindEvent(state,{type:'listen',seconds:1},day,random)
assert.equal(state.pending,true)
assert.equal(claimKindMessage(state,false,day,random).message,null)
assert.equal(state.count,0)
writeKindState(state);state=readKindState(day,random);assert(state.pending)
let result=claimKindMessage(state,true,day,random,true)
assert.equal(result.message,'Доброе утро, Зифа!')
state=result.state
assert.equal(state.count,1);assert.equal(claimKindMessage(state,true,day,random,true).message,null)
for(let i=0;i<14;i++)state=recordKindEvent(state,{type:'track'},day,random)
assert.equal(state.pending,false)
for(let i=0;i<60;i++)state=recordKindEvent(state,{type:'track'},day,random)
assert(state.pending)
assert.equal(claimKindMessage(state,false,day,random).message,null)
assert.equal(state.count,1)
state=claimKindMessage(state,true,day,random,true).state
assert.equal(state.count,2);assert.equal(claimKindMessage(state,true,day,random,true).message,null)
state=recordKindEvent(state,{type:'favorite'},day,random)
assert(state.pending)
assert.equal(claimKindMessage(state,true,day,random).message,null)
state=claimKindMessage(state,true,new Date(day.getTime()+KIND_GAP_MS),random).state
assert.equal(state.count,3)
for(let i=0;i<15;i++){
 const time=new Date(day.getTime()+(i+2)*KIND_GAP_MS)
 state=recordKindEvent(state,{type:'favorite'},time,random)
 state=claimKindMessage(state,true,time,random).state
}
assert.equal(state.count,KIND_LIMIT);assert.equal(state.pending,false)
const jan=new Date('2027-01-01T08:00:00')
assert.equal(normalizeKindState(state,jan,random).count,0)
assert.equal(claimNewYear(day),false)
assert.equal(claimNewYear(jan),true);assert.equal(claimNewYear(jan),false)
console.log('PASS queue, first real listening, intervals, one pending, hidden, favorite cooldown, daily cap and New Year')
