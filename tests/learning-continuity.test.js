import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStore,KEY,JOURNAL_PREFIX} from '../src/storage.js';
import {createMastery} from '../src/mastery.js';
import {generateProblem} from '../src/math-engine.js';
import {makeReviewPlan,pickDueReview} from '../src/focused-review.js';

const curriculum=JSON.parse(readFileSync(new URL('../data/curriculum.json',import.meta.url),'utf8'));
const date='2026-10-22T01:00:00.000Z';
const generated=(unit,seed)=>{
 const grade=Number(unit[1]);
 return generateProblem({grade,unit,seed,level:1},curriculum);
};
const wrong=(q,offset=0)=>({...q,correct:false,selected:q.options.find(choice=>choice!==q.answer),date:new Date(Date.parse(date)+offset).toISOString()});
const row=(sessionId,studentNo,answers)=>({schemaVersion:2,sessionId,studentNo,answers,date,config:{grade:answers[0].grade,auto:true,mode:'survival'},outcome:'complete'});

function browserStorage(){
 const data=new Map();
 return {get length(){return data.size;},key:index=>[...data.keys()][index]??null,
  getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
}

test('separate tabs retain both checkpoints and both final records before compaction',()=>{
 const storage=browserStorage(),a=createStore(storage,{locks:null}),b=createStore(storage,{locks:null});
 const one=row('session-a',7,[wrong(generated('g3-div',1))]);
 const two=row('session-b',12,[wrong(generated('g3-div',2))]);
 assert(a.checkpoint(one));assert(b.checkpoint(two));
 const reloaded=createStore(storage,{locks:null});
 assert.deepEqual(reloaded.data.records.map(r=>r.outcome),['interrupted','interrupted']);
 assert(a.save(one));assert(b.save(two));
 const combined=createStore(storage,{locks:null});
 assert.deepEqual(combined.data.records.map(r=>r.sessionId),['session-a','session-b']);
 assert.deepEqual(combined.masteryFor(7)['g3-div'].seen,[one.answers[0].conceptId]);
 assert.deepEqual(combined.masteryFor(12)['g3-div'].seen,[two.answers[0].conceptId]);
 assert.deepEqual(combined.masteryFor(null),{});
});

test('interrupted cleanup does not replay a committed learning operation',async()=>{
 const storage=browserStorage(),remove=storage.removeItem;
 let tail=Promise.resolve(),interrupt=true;
 const locks={request(_name,action){const next=tail.then(action);tail=next.catch(()=>{});return next;}};
 storage.removeItem=key=>{if(interrupt&&key.startsWith(JOURNAL_PREFIX)){interrupt=false;throw Error('Simulated closure');}remove(key);};
 const a=createStore(storage,{locks}),attempt=row('session',7,[wrong(generated('g3-div',4))]);
 assert(a.save(attempt));await tail;
 assert.equal(JSON.parse(storage.getItem(KEY)).committed.length,1);
 const b=createStore(storage,{locks});await tail;
 assert.equal(b.data.records.length,1);assert.equal(storage.length,1);
 assert.deepEqual(b.masteryFor(7)['g3-div'].window,[false]);
});

test('older numbered answers migrate by learner and preserve the original pooled mastery',()=>{
 const storage=browserStorage(),source=wrong(generated('g3-div',2)),legacy=createMastery();
 legacy.record(source,true);
 const old=[row('legacy-student',7,[source]),row('legacy-guest',null,[wrong(generated('g3-div',3))])];
 storage.setItem(KEY,JSON.stringify({schemaVersion:2,records:old,mastery:legacy.units,checkpoint:null,quarantine:[]}));
 const store=createStore(storage,{locks:null});
 assert.deepEqual(store.data.records,old);
 assert.deepEqual(store.data.legacyMastery,legacy.units);
 assert.deepEqual(store.masteryFor(12),{});
 assert.deepEqual(store.masteryFor(7)['g3-div'].seen,[old[0].answers[0].id]);
 assert.deepEqual(store.masteryFor(null)['g3-div'].seen,[old[1].answers[0].id]);
 const backup=store.preview(store.backup());
 assert.equal(backup.duplicates,2);
 assert.deepEqual(backup.incoming.masteryByStudent['7'],store.masteryFor(7));
});

test('a stale copy cannot submit diverging answers for the same session',()=>{
 const storage=browserStorage(),a=createStore(storage,{locks:null}),b=createStore(storage,{locks:null});
 const answer=wrong(generated('g3-div',3));
 const original=row('one-session',12,[answer]);
 const conflicting=row('one-session',12,[{...answer,correct:true,selected:answer.answer}]);
 assert(a.checkpoint(original));assert.equal(b.checkpoint(conflicting),false);
 assert(a.save(original));assert.equal(b.save(conflicting),false);
 assert.equal(createStore(storage,{locks:null}).data.records[0].answers[0].correct,false);
});

test('focused practice uses distinct variants across missed units and expands the small probability pool',()=>{
 for(const examples of [[generated('g3-div',6),generated('g3-mul',10)],[generated('g6-probability',3)]]){
  const grade=examples[0].grade,inputs=examples.map(problem=>wrong(problem));
  const plan=makeReviewPlan({config:{grade},reviewProblems:inputs},curriculum,77);
  assert.equal(plan.length,5);
  const problems=plan.map(item=>generateProblem({grade,...item,reviewVariant:true},curriculum));
  assert.deepEqual(new Set(problems.map(q=>q.unit)),new Set(inputs.map(q=>q.unit)));
  assert.equal(new Set(problems.map(q=>q.conceptId)).size,5);
  assert(problems.every(q=>inputs.every(old=>old.conceptId!==q.conceptId)));
  assert(plan.every(item=>inputs.some(old=>old.id===item.reviewKey)));
 }
});

test('regular review takes the oldest due question across eligible units',()=>{
 const mastery=createMastery(),division=wrong(generated('g3-div',6),30000),multiplication=wrong(generated('g3-mul',10));
 mastery.record(division,true,[1,2],Date.parse(division.date));
 mastery.record(multiplication,true,[1,2],Date.parse(multiplication.date));
 const units=[{id:division.unit},{id:multiplication.unit}];
 assert.equal(pickDueReview(units,mastery).key,multiplication.conceptId);
 assert.equal(pickDueReview(units.slice(0,1),mastery).key,division.conceptId);
});
