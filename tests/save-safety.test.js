import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaves,SAVE_KEY,ASSIGNMENT_SAVE_PREFIX,REVIEW_SAVE_PREFIX,slotFor,canResume,validRun} from '../src/savegame.js';
function fixture(){return {version:1,savedAt:'2026-12-03T00:00:00Z',clock:4000,player:{x:3000,y:2000,speed:4.8},state:{currentMapKey:'forest',difficulty:'normal',hp:100,maxHp:140,time:4,level:1,levelUpQueue:0,newWeapons:{storm:1},score:0,exp:0,attackPower:24,fireRate:490,weaponLevel:1,correct:0,wrong:0,bossKills:0,mathEnergy:0,winTime:Infinity},enemies:[],items:[],expDrops:[],portals:[],v2:{sessionId:'session',config:{},answers:[]},v3:{runId:'run',seen:[],lastRegen:0,battle:{},weapons:{levels:{magic:1,storm:1},passives:{},evolved:{},times:{},breaks:{},unlocked:{},chests:[]},content:{events:[],cleared:[],pet:'fairy',runGold:0},modes:{variant:'survival',wave:0,nextWave:0,defenseHealth:100},dungeon:{room:0,seed:1},world:{used:[],visited:[]}}};}
function memory(){const data=new Map();return {data,getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};}
test('run slots preserve unlimited time and never change learning storage',()=>{
 const m=memory();m.setItem('math-survival-2.learning.v2','untouched');const s=createSaves(m),a=fixture();assert(s.put('guest',a));assert(s.put('12',a));assert.equal(s.get('12').state.winTime,Infinity);s.remove('guest');assert(s.get('12'));assert.equal(m.getItem('math-survival-2.learning.v2'),'untouched');
});
test('assignment saves isolate each link and student from the ordinary run',()=>{
 const m=memory(),s=createSaves(m),regular=fixture(),a=fixture(),b=fixture();
 a.v2.sessionId='lesson-first';b.v2.sessionId='lesson-second';
 const first=slotFor(12,'v1_5_number_g5-frac'),other=slotFor(12,'5d2648d8-a416-4f57-bb8b-d6ea1cc94427');
 assert(s.put('12',regular));
 const ordinaryBytes=m.getItem(SAVE_KEY);
 assert(s.put(first,a));assert(s.put(other,b));
 assert.equal(s.get(first).v2.sessionId,a.v2.sessionId);
 assert.equal(s.get(other).v2.sessionId,b.v2.sessionId);
 assert.equal(s.get(slotFor(7,'v1_5_number_g5-frac')),null);
 assert(s.remove(first,a.v2.sessionId));assert.equal(m.getItem(ASSIGNMENT_SAVE_PREFIX+first),null);
 assert.equal(s.get(other).v2.sessionId,b.v2.sessionId);
 assert.equal(m.getItem(SAVE_KEY),ordinaryBytes);
});
test('review saves and removal leave ordinary and assignment saves byte-for-byte intact',()=>{
 const m=memory(),s=createSaves(m),ordinary=fixture(),lesson=fixture(),review=fixture();
 const assignment='v1_5_number_g5-frac',lessonSlot=slotFor(12,assignment),reviewSlot=slotFor(12,assignment,true);
 lesson.v2.sessionId='lesson';review.v2.sessionId='review';
 assert(s.put(slotFor(12),ordinary));assert(s.put(lessonSlot,lesson));
 const ordinaryBytes=m.getItem(SAVE_KEY),lessonBytes=m.getItem(ASSIGNMENT_SAVE_PREFIX+lessonSlot);
 assert(s.put(reviewSlot,review,null));
 assert(!s.get(slotFor(12,null,true)));assert(!s.get(slotFor(7,assignment,true)));assert(!s.get(slotFor(12,'other',true)));
 assert(s.remove(reviewSlot,review.v2.sessionId));
 assert.equal(m.getItem(REVIEW_SAVE_PREFIX+reviewSlot),null);
 assert.equal(m.getItem(SAVE_KEY),ordinaryBytes);
 assert.equal(m.getItem(ASSIGNMENT_SAVE_PREFIX+lessonSlot),lessonBytes);
});
test('corrupt root data, prototype keys and quota failures do not overwrite saved bytes',()=>{
 const m=memory();for(const raw of ['{broken','{"version":1,"slots":[],"x":1}','{"version":1,"slots":{"__proto__":{"x":1}}}']){m.setItem(SAVE_KEY,raw);const s=createSaves(m);assert.equal(s.get('guest'),null);assert.equal(s.put('guest',fixture()),false);assert.equal(s.remove('guest'),false);assert.equal(m.getItem(SAVE_KEY),raw);}
 m.setItem(SAVE_KEY,JSON.stringify({version:1,slots:{'12':fixture()}}));const before=m.getItem(SAVE_KEY);m.setItem=()=>{throw Error('quota');};assert.equal(createSaves(m).put('guest',fixture()),false);assert.equal(m.getItem(SAVE_KEY),before);
});
test('malformed objects and unknown content fail validation before applying a run',()=>{
 assert(validRun(fixture()));for(const change of [x=>x.v3.weapons=null,x=>x.v3.content.pet='unknown',x=>x.player.x=Infinity,x=>x.state.attackPower='big',x=>x.v3.weapons.levels.magic=-2,x=>x.v3.content.events=[{type:'unknown'}]]){const a=fixture();change(a);assert.equal(validRun(a),false);}
});
test('finished runs and learning-ahead saves cannot pay rewards or roll back records',()=>{
 const a=fixture(),learning={records:[],checkpoint:null},progress={settled:[]};assert(canResume(a,learning,progress));progress.settled=['run'];assert.equal(canResume(a,learning,progress),false);progress.settled=[];
 learning.records=[{sessionId:'session',outcome:'quit',answers:[]}];assert.equal(canResume(a,learning,progress),false);
 learning.records=[{sessionId:'session',outcome:'interrupted',answers:[{instanceId:'q',selected:'2',correct:true,unit:'g1-add',level:1}]}];assert.equal(canResume(a,learning,progress),false);a.v2.answers=structuredClone(learning.records[0].answers);assert(canResume(a,learning,progress));
});
