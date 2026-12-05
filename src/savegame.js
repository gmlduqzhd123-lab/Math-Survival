import {PETS,MAP_EVENTS} from './v3/content-data.js';
import {NEW_WEAPONS,LEGACY_WEAPONS,PASSIVES} from './v3/weapons-data.js';
import {MONSTERS} from './v3/monsters.js';
// Ordinary runs, assignments and reviews have separate slots for each student.
// Learning records stay in storage.js; this only keeps what is needed to continue a run.
export const SAVE_KEY='math-survival-3.saves.v1',SAVE_VERSION=1;
export const ASSIGNMENT_SAVE_PREFIX=SAVE_KEY+'.task.';
export const REVIEW_SAVE_PREFIX=SAVE_KEY+'.review.';
// Browser input, camera and ordinary pause menus are rebuilt; questions and rewards are retained.
const TRANSIENT=['running','paused','map','cameraX','cameraY','merchantOpen','dashRequested'];
const encode=value=>JSON.stringify(value,(k,v)=>typeof v==='number'&&!Number.isFinite(v)?(v>0?'Infinity':v<0?'-Infinity':null):v);
const decode=text=>JSON.parse(text,(k,v)=>v==='Infinity'?Infinity:v==='-Infinity'?-Infinity:v);
export const slotFor=(studentNo,assignmentId,review=false)=>{
 const student=studentNo?String(studentNo):'guest';
 if(review===true)return student+':review:'+(assignmentId||'');
 return assignmentId?student+':'+assignmentId:student;
};
const storageKeyFor=slot=>{
 if(/^(guest|[1-9][0-9]?)$/.test(slot))return SAVE_KEY;
 if(/^(guest|[1-9][0-9]?):review:[a-z0-9_-]{0,100}$/.test(slot))return REVIEW_SAVE_PREFIX+slot;
 if(/^(guest|[1-9][0-9]?):[a-z0-9_-]{1,100}$/.test(slot))return ASSIGNMENT_SAVE_PREFIX+slot;
 return null;
};
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const maps=['forest','desert','library','ocean','clockwork','sky'];
const id=x=>typeof x==='string'&&x.length>0&&x.length<201;
export const answerSignature=answers=>JSON.stringify(answers.map(a=>[a.instanceId,a.selected,a.correct,a.unit,a.level]));
export function validRun(save){
 try{
  if(!plain(save)||save.version!==SAVE_VERSION||!finite(save.clock)||save.clock<0||!Number.isFinite(Date.parse(save.savedAt)))return false;
  const {state:s,player:p,v2,v3}=save;if(!plain(s)||!plain(p)||!plain(v2)||!plain(v3)||!id(v2.sessionId)||!id(v3.runId)||!plain(v2.config))return false;
  if(!maps.includes(s.currentMapKey)||!['easy','normal','hard'].includes(s.difficulty)||![p.x,p.y,p.speed,s.hp,s.maxHp,s.time,s.level,s.levelUpQueue].every(finite)||s.hp<=0||s.maxHp<=0||s.level<1||s.levelUpQueue<0)return false;
  if(Math.abs(p.x)>10000||Math.abs(p.y)>10000||p.speed<=0||p.speed>100)return false;
  if(!Array.isArray(v2.answers)||v2.answers.length>10000||new Set(v2.answers.map(a=>a.instanceId)).size!==v2.answers.length||!v2.answers.every(a=>plain(a)&&id(a.instanceId)&&typeof a.correct==='boolean'&&typeof a.selected==='string'))return false;
  for(const key of ['enemies','items','expDrops','portals'])if(!Array.isArray(save[key])||save[key].length>2000||!save[key].every(e=>plain(e)&&finite(e.x)&&finite(e.y)))return false;
  for(const key of ['weapons','content','modes','dungeon','world','battle'])if(!plain(v3[key]))return false;
  if(!Array.isArray(v3.seen)||!finite(v3.lastRegen)||!Array.isArray(v3.content.events)||!Array.isArray(v3.content.cleared)||!finite(v3.content.runGold)||v3.content.runGold<0||!Array.isArray(v3.world.visited)||!Array.isArray(v3.world.used))return false;
  if(!Object.hasOwn(PETS,v3.content.pet))return false;
  for(const key of ['levels','passives','evolved','times','breaks','unlocked'])if(!plain(v3.weapons[key]))return false;
  if(!['survival','explore','boss','timed','defense','dungeon','endless','daily'].includes(v3.modes.variant))return false;
  if(save.portals.some(portal=>!Number.isInteger(portal.pair)||portal.pair<0||portal.pair>=save.portals.length))return false;
  if(!Array.isArray(v3.weapons.chests)||!finite(v3.modes.wave)||!finite(v3.modes.nextWave)||!finite(v3.modes.defenseHealth)||!finite(v3.dungeon.room)||!finite(v3.dungeon.seed))return false;
  const weapons={...LEGACY_WEAPONS,...NEW_WEAPONS};
  if(Object.keys(v3.weapons.levels).some(k=>!Object.hasOwn(weapons,k))||Object.keys(v3.weapons.passives).some(k=>!Object.hasOwn(PASSIVES,k)))return false;
  for(const key of ['levels','passives','times','breaks'])if(!Object.values(v3.weapons[key]).every(x=>finite(x)&&x>=0))return false;
  if(!plain(s.newWeapons)||Object.entries(s.newWeapons).some(([k,x])=>!Object.hasOwn(weapons,k)||!finite(x)))return false;
  for(const key of ['score','exp','maxHp','attackPower','fireRate','weaponLevel','correct','wrong','bossKills','mathEnergy'])if(!finite(s[key])||s[key]<0)return false;
  if(save.enemies.some(e=>!finite(e.hp)||!finite(e.r)||(!e.boss&&!Object.hasOwn(MONSTERS,e.species)))||v3.content.events.some(e=>!Object.hasOwn(MAP_EVENTS,e.type)))return false;
  if(save.detailVersion===2){
   if(!plain(save.learning)||!Array.isArray(save.answerOrbs)||!plain(v2.response)||!finite(v2.response.elapsed)||v2.response.elapsed<0||typeof v2.response.running!=='boolean'||!finite(v2.shown)||!plain(save.combat))return false;
   if(s.quizActive||s.explanationPending||s.mathPopup){const q=s.problem;if(!plain(q)||!id(q.instanceId)||typeof q.text!=='string'||typeof q.answer!=='string'||!Array.isArray(q.options)||q.options.length!==4||!Array.isArray(q.explanationSteps))return false;}
  }
  return true;
 }catch{return false;}
}
// A stale run cannot roll learning back or pay out a finished adventure twice.
export function canResume(save,learning,progress){
 if(!validRun(save)||progress.settled.includes(save.v3.runId))return false;
 const record=learning.checkpoint?.sessionId===save.v2.sessionId?learning.checkpoint:learning.records.find(row=>row.sessionId===save.v2.sessionId);
 if(record&&!['checkpoint','interrupted'].includes(record.outcome))return false;
 return record?answerSignature(record.answers)===answerSignature(save.v2.answers):save.v2.answers.length===0;
}
export function createSaves(storage){
 // Some browsers block storage entirely; then saving is simply unavailable.
 if(storage===undefined)try{storage=globalThis.localStorage;}catch{storage=null;}
 let error='';
 function readAll(key){try{if(!storage)throw Error('저장 공간에 접근할 수 없어요.');const raw=storage.getItem(key);if(!raw)return {version:SAVE_VERSION,slots:{}};if(raw.length>8*1024*1024)throw Error('저장 파일이 너무 커요.');const data=decode(raw);if(data?.version!==SAVE_VERSION||!plain(data.slots))throw Error('저장 파일을 읽을 수 없어요.');
  // Never merge prototype keys from corrupted browser storage into game objects.
  const inspect=(v,depth=0)=>{if(depth>24)throw Error('저장 구조 오류');if(v&&typeof v==='object')for(const [k,x]of Object.entries(v)){if(['__proto__','constructor','prototype'].includes(k))throw Error('저장 구조 오류');inspect(x,depth+1);}};inspect(data);error='';return data;
 }catch(e){error=e.message;return null;}}
 function writeAll(key,data){try{if(!storage)return false;if(Object.keys(data.slots).length)storage.setItem(key,encode(data));else storage.removeItem(key);return true;}catch{return false;}}
 return {
  get error(){return error;},
  get(slot){const key=storageKeyFor(slot),save=key&&readAll(key)?.slots[slot];return validRun(save)?save:null;},
  put(slot,save,expectedSession){const key=storageKeyFor(slot),data=key&&readAll(key);if(!data||!validRun(save))return false;
   const current=validRun(data.slots[slot])?data.slots[slot]:null;
   if(expectedSession!==undefined&&(current?.v2.sessionId??null)!==expectedSession)return false;
   if(current&&current.v2.sessionId===save.v2.sessionId){
    const prior=current.v2.answers,next=save.v2.answers;
    if(save.clock<current.clock||next.length<prior.length||answerSignature(prior)!==answerSignature(next.slice(0,prior.length)))return false;
   }
   data.slots[slot]=save;return writeAll(key,data);
  },
  remove(slot,sessionId){const key=storageKeyFor(slot),data=key&&readAll(key);if(!data)return false;if(!(slot in data.slots)||sessionId!==undefined&&data.slots[slot]?.v2?.sessionId!==sessionId)return true;delete data.slots[slot];return writeAll(key,data);}
 };
}
export function captureRun(r,v2State){
 const state=Object.fromEntries(Object.entries(r.state).filter(([key])=>!TRANSIENT.includes(key)));
 return structuredClone({version:SAVE_VERSION,detailVersion:2,savedAt:new Date().toISOString(),clock:r.clock,state,
  player:{x:r.player.x,y:r.player.y,facing:r.player.facing,speed:r.player.speed,invincible:r.player.invincible,dashCooldown:r.player.dashCooldown},
  enemies:r.enemies.filter(e=>e.hp>0),items:r.items.filter(e=>!e.collected),expDrops:r.expDrops.filter(e=>!e.collected),portals:r.portals,
  answerOrbs:r.answerOrbs.map(({labelCanvas,...orb})=>orb),combat:r.v2.combat.save(),
  learning:{explanation:document.getElementById('explanation').textContent,popupExplain:document.getElementById('popupExplain').textContent,result:document.getElementById('explanation').dataset.result||''},
  v2:v2State,v3:r.v3.save()});
}
// Rehydrate a clean runtime without granting new starting stats, questions or rewards.
export function applyRun(r,save){
 r.clock=save.clock;Object.assign(r.state,save.state);
 r.state.map=r.MAPS[r.state.currentMapKey];r.state.worldW=r.state.map.worldW;r.state.worldH=r.state.map.worldH;
 const facing = Number.isInteger(save.player.facing) && save.player.facing >= 0 && save.player.facing <= 3 ? save.player.facing : 0;
 Object.assign(r.player,save.player,{facing,dashSteps:0,dashUntil:0,dashTrail:[],invincible:Math.max(1500,save.player.invincible||0)});
 r.projectiles=[];r.particles=[];r.answerOrbs=[];r.floatingTexts=[];
 r.items=save.items;r.expDrops=save.expDrops;r.v3.load(save.v3,save.enemies);r.v2.combat.load(save.combat||{});
 r.answerOrbs=save.answerOrbs||[];r.accumulator=0;r.last=performance.now();r.v2.clearInput();
 r.makeDecorations();r.portals=r.v3.dungeon.active?[]:save.portals;r.updateCamera();
}
export function describe(save){
 const c=save.v2.config,s=save.state,minutes=Math.floor((s.time||0)/60),seconds=Math.floor((s.time||0)%60);
 const when=new Date(save.savedAt);
 return {grade:c.grade+'학년',level:'레벨 '+s.level,character:c.character,map:s.currentMapKey||c.map,hp:Math.max(0,Math.ceil(s.hp||0))+'/'+Math.ceil(s.maxHp||120),time:(minutes?minutes+'분 ':'')+seconds+'초',saved:Number.isFinite(when.getTime())?(when.getMonth()+1)+'월 '+when.getDate()+'일 '+String(when.getHours()).padStart(2,'0')+':'+String(when.getMinutes()).padStart(2,'0'):''};
}
