import {createMastery} from './mastery.js';
export const KEY='math-survival-2.learning.v2',LEGACY='math-survival-2.records.v1',MAX_BACKUP_BYTES=10*1024*1024;
export const JOURNAL_PREFIX=KEY+'.pending.';
const empty=()=>({schemaVersion:2,records:[],mastery:{},masteryByStudent:{},checkpoints:[],quarantine:[]});
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const nonnegative=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const studentKey=no=>Number.isInteger(no)&&no>=1&&no<=99?String(no):null;
const answerKey=a=>a.instanceId||a.conceptId||a.id||a.text;
const sameAnswer=(a,b)=>!!b&&answerKey(a)===answerKey(b)&&a.selected===b.selected&&a.correct===b.correct;
const extendsAnswers=(row,prior)=>!prior||prior.answers.every((answer,index)=>sameAnswer(answer,row.answers[index]));
export function validRecord(x){
 if(!plain(x)||x.schemaVersion!==2||typeof x.sessionId!=='string'||!x.sessionId.length||x.sessionId.length>200||typeof x.date!=='string'||!Number.isFinite(Date.parse(x.date))||!plain(x.config)||!Number.isInteger(x.config.grade)||x.config.grade<1||x.config.grade>6||!Array.isArray(x.answers)||!['complete','defeat','quit','interrupted','time-limit','checkpoint','legacy'].includes(x.outcome))return false;
 if(x.studentNo!=null&&!(Number.isInteger(x.studentNo)&&x.studentNo>=1&&x.studentNo<=99))return false;
 if(['score','survivalSeconds','level','kills','correct','wrong','bestCombo'].some(k=>x[k]!=null&&!nonnegative(x[k])))return false;
 if(x.config.mode!=null&&!['survival','boss','explore'].includes(x.config.mode))return false;
 return x.answers.every(a=>plain(a)&&typeof a.text==='string'&&typeof a.answer==='string'&&typeof a.correct==='boolean'&&typeof a.unit==='string'&&Number.isInteger(a.level)&&a.level>=1&&a.level<=5&&(a.responseMs==null||nonnegative(a.responseMs))&&(a.hintUsed==null||typeof a.hintUsed==='boolean')&&(a.review==null||typeof a.review==='boolean'));
}
function validateMastery(data,quarantine){
 const out={};for(const [unit,e]of Object.entries(data)){
  if(!/^g[1-6]-[a-z]+$/.test(unit)||!plain(e)||!Number.isInteger(e.level)||e.level<1||e.level>5||!Array.isArray(e.window)||e.window.length>4||!e.window.every(x=>typeof x==='boolean')||!Array.isArray(e.seen)||!e.seen.every(x=>typeof x==='string')||!plain(e.reviews)){quarantine.push({reason:'숙련도 상태 손상',unit,row:e});continue;}
  const reviews={};for(const [key,r]of Object.entries(e.reviews)){
   if(!plain(r)||r.unit!==unit||typeof r.type!=='string'||!Number.isInteger(r.level)||r.level<1||r.level>5||!Array.isArray(r.operands)||!r.operands.every(Number.isFinite)||!Array.isArray(r.successConcepts)||!r.successConcepts.every(x=>typeof x==='string')||!Number.isFinite(r.nextDue)){quarantine.push({reason:'복습 상태 손상',unit,key,row:r});continue;}
   reviews[key]={...r,successConcepts:[...new Set(r.successConcepts)],successCount:new Set(r.successConcepts).size,resolved:new Set(r.successConcepts).size>=2};
  }out[unit]={...e,reviews};
 }return out;
}
export function validateDatabase(data,levelsFor){
 if(!plain(data)||data.schemaVersion!==2||!Array.isArray(data.records)||!plain(data.mastery))throw new Error('이 게임에서 저장한 모든 학습 기록 파일이 아닙니다.');
 const db=empty(),ids=new Set();for(const [i,row]of data.records.entries()){
  if(!validRecord(row)){db.quarantine.push({index:i,reason:'잘못된 기록',row});continue;}
  if(ids.has(row.sessionId))continue;ids.add(row.sessionId);db.records.push(row);
 }
 db.mastery=validateMastery(data.mastery,db.quarantine);
 const checkpoints=Array.isArray(data.checkpoints)?data.checkpoints:[data.checkpoint];
 db.checkpoints=[...new Map(checkpoints.filter(row=>validRecord(row)&&row.outcome==='checkpoint').map(row=>[row.sessionId,row])).values()];
 if(plain(data.masteryByStudent)){
  for(const [no,profile] of Object.entries(data.masteryByStudent)){
   if(/^[1-9]\d?$/.test(no)&&plain(profile))db.masteryByStudent[no]=validateMastery(profile,db.quarantine);
  }
 }else if([...db.records,...db.checkpoints].some(row=>studentKey(row.studentNo))){
  // Version 2 originally pooled everyone. Keep that snapshot as an archive and
  // rebuild only from answers whose author is known.
  db.legacyMastery=db.mastery;
  db.mastery={};
  rebuildMastery(db,levelsFor);
 }
 if(plain(data.legacyMastery))db.legacyMastery=validateMastery(data.legacyMastery,db.quarantine);
 db.quarantine.push(...(Array.isArray(data.quarantine)?data.quarantine:[]));
 return db;
}

function profile(db,no){
 const key=studentKey(no);
 return key?(db.masteryByStudent[key]??={}):db.mastery;
}
function setProfile(db,no,value){
 const key=studentKey(no);
 if(key)db.masteryByStudent[key]=value;
 else db.mastery=value;
}
function recordMastery(m,answers,row,levelsFor){
 for(const a of answers){
  if(!/^g[1-6]-[a-z]+$/.test(a.unit)||!(a.id||a.conceptId))continue;
  const operands=Array.isArray(a.operands)&&a.operands.every(Number.isFinite)?a.operands:[];
  const now=Date.parse(a.date||row.date);
  m.record({...a,type:a.type||'legacy',operands},!!row.config.auto,levelsFor?.(a.unit),Number.isFinite(now)?now:Date.parse(row.date));
 }
}
function allSessions(db){
 const rows=new Map(db.records.map(row=>[row.sessionId,row]));
 for(const row of db.checkpoints){
  const prior=rows.get(row.sessionId);
  if(!prior||prior.outcome==='interrupted'&&prior.answers.length<=row.answers.length)rows.set(row.sessionId,row);
 }
 return [...rows.values()];
}
function rebuildMastery(db,levelsFor,affected){
 const rows=allSessions(db).sort((a,b)=>Date.parse(a.answers[0]?.date||a.date)-Date.parse(b.answers[0]?.date||b.date));
 const rebuilt=empty();
 for(const row of rows){
  const units=affected?.get(row.studentNo??null);
  if(affected&&!units)continue;
  const m=createMastery(profile(rebuilt,row.studentNo));
  recordMastery(m,units?row.answers.filter(answer=>units.has(answer.unit)):row.answers,row,levelsFor);
  setProfile(rebuilt,row.studentNo,m.units);
 }
 if(!affected){db.mastery=rebuilt.mastery;db.masteryByStudent=rebuilt.masteryByStudent;return;}
 for(const [no,units] of affected){
  const target=profile(db,no),source=profile(rebuilt,no);
  for(const unit of units){if(source[unit])target[unit]=source[unit];else delete target[unit];}
 }
}
function mergeMastery(target,incoming){
 for(const [unit,next] of Object.entries(incoming)){
  const current=target[unit];
  if(!current){target[unit]=next;continue;}
  current.seen=[...new Set([...current.seen,...next.seen])];
  for(const [key,review] of Object.entries(next.reviews)){
   const existing=current.reviews[key];
   if(!existing){current.reviews[key]=review;continue;}
   existing.successConcepts=[...new Set([...existing.successConcepts,...review.successConcepts])];
   existing.successCount=existing.successConcepts.length;
   existing.resolved=existing.successCount>=2;
  }
 }
}
function apply(db,op,levelsFor){
 if(op.kind==='clear'){Object.assign(db,empty());delete db.legacyMastery;return;}
 if(op.kind==='discard'){
  db.checkpoints=db.checkpoints.filter(row=>row.sessionId!==op.sessionId);return;
 }
 if(op.kind==='restore'){
  const incoming=op.incoming;
  db.records=[...new Map([...incoming.records,...db.records].map(row=>[row.sessionId,row])).values()];
  mergeMastery(db.mastery,incoming.mastery);
  for(const [no,m] of Object.entries(incoming.masteryByStudent))mergeMastery(profile(db,Number(no)),m);
  if(incoming.legacyMastery)mergeMastery(db.legacyMastery??={},incoming.legacyMastery);
  db.quarantine=[...new Map([...db.quarantine,...incoming.quarantine].map(row=>[JSON.stringify(row),row])).values()];
  return;
 }
 if(op.kind==='remove'){
  const ids=new Set(op.ids),affected=new Map();
  for(const row of allSessions(db))if(ids.has(row.sessionId)){
   const no=row.studentNo??null,units=affected.get(no)||new Set();
   for(const answer of row.answers)units.add(answer.unit);
   affected.set(no,units);
  }
  db.records=db.records.filter(row=>!ids.has(row.sessionId));
  db.checkpoints=db.checkpoints.filter(row=>!ids.has(row.sessionId));
  rebuildMastery(db,levelsFor,affected);
  return;
 }
 const row=op.row;
 const saved=db.records.find(item=>item.sessionId===row.sessionId);
 const active=db.checkpoints.find(item=>item.sessionId===row.sessionId);
 const prior=active||saved;
 if(saved&&saved.outcome!=='interrupted')return;
 // A second copy of the same adventure cannot replace a longer or divergent attempt.
 if(!extendsAnswers(row,prior))return;
 if(op.mastery)setProfile(db,row.studentNo,structuredClone(op.mastery));
 else if(row.answers.length>(prior?.answers.length||0)){
  const m=createMastery(profile(db,row.studentNo));
  recordMastery(m,row.answers.slice(prior?.answers.length||0),row,levelsFor);
  setProfile(db,row.studentNo,m.units);
 }
 db.checkpoints=db.checkpoints.filter(item=>item.sessionId!==row.sessionId);
 if(row.outcome==='checkpoint')db.checkpoints.push(row);
 else{db.records=db.records.filter(item=>item.sessionId!==row.sessionId);db.records.push(row);}
}

export function createStore(storage,{levelsFor,locks=globalThis.navigator?.locks}={}){
 let data=empty(),error='',available=true,rootRaw,entries=new Map(),applied=new Set(),current=null,flushing=false,flushAgain=false,order=0;
 try{
  storage??=globalThis.localStorage;
  if(!storage)throw Error('저장 공간에 접근할 수 없어요.');
  migrateV1();
 }catch(e){available=false;error='브라우저 기록을 읽거나 이전하지 못했습니다. '+e.message;}
 const journal=typeof storage?.key==='function';

 function migrateV1(){
  if(storage.getItem(KEY))return;
  const raw=storage.getItem(LEGACY);
  if(!raw)return;
  storage.setItem(LEGACY+'.backup',raw);
  const db=empty();
  let rows;try{rows=JSON.parse(raw);}catch{rows=null;}
  if(!Array.isArray(rows))db.quarantine.push({reason:'v1 JSON 손상',raw});
  else for(const [i,row] of rows.entries()){
   const converted={...row,schemaVersion:2,sessionId:'legacy-'+i+'-'+(row?.date||'unknown'),outcome:row?.outcome||'legacy',legacy:true};
   if(validRecord(converted))db.records.push(converted);else db.quarantine.push({index:i,reason:'v1 기록 손상',row});
  }
  rebuildMastery(db,levelsFor);
  storage.setItem(KEY,JSON.stringify(db));
 }
 function refresh(){
  try{
   if(!storage)return false;
   const raw=storage.getItem(KEY),read=new Map();
   if(journal)for(let index=0;index<storage.length;index++){
    const key=storage.key(index);
    if(key?.startsWith(JOURNAL_PREFIX)){const value=storage.getItem(key);if(value!=null)read.set(key,value);}
   }
   if(raw===rootRaw&&read.size===entries.size&&[...read].every(([key,value])=>entries.get(key)===value))return true;
   rootRaw=raw;entries=read;data=empty();applied=new Set();
   if(raw)try{
    const parsed=JSON.parse(raw);
    data=validateDatabase(parsed,levelsFor);
    if(Array.isArray(parsed.committed))applied=new Set(parsed.committed);
   }catch(e){available=false;error='브라우저 기록을 읽지 못했습니다. '+e.message;data.quarantine.push({reason:'v2 JSON/스키마 손상',raw});}
   const operations=[];
   for(const [key,value] of read)if(!applied.has(key)){
    try{
     const op=JSON.parse(value);
     if(!Number.isFinite(op?.at)||!['row','clear','discard','restore','remove'].includes(op.kind)||op.kind==='row'&&!validRecord(op.row))throw Error('Invalid pending record');
     operations.push({key,op});
    }catch{data.quarantine.push({reason:'저장 대기 기록 손상',raw:value});}
   }
   operations.sort((a,b)=>a.op.at-b.op.at||a.key.localeCompare(b.key));
   for(const {key,op} of operations){
    try{apply(data,op,levelsFor);applied.add(key);}catch{data.quarantine.push({reason:'저장 대기 기록 손상',raw:read.get(key)});}
   }
   return true;
  }catch(e){available=false;error='브라우저 기록을 읽지 못했습니다. '+e.message;return false;}
 }
 function writeRoot(keys=[]){
  try{
   if(rootRaw&&data.quarantine.some(row=>row.raw===rootRaw))storage.setItem(KEY+'.damaged-backup',rootRaw);
   const raw=JSON.stringify({...data,committed:keys});
   storage.setItem(KEY,raw);
   rootRaw=raw;applied=new Set(keys);available=true;error='';
   return true;
  }catch(e){available=false;error='기록 저장 실패: '+e.message;return false;}
 }
 function clearLegacy(){
  for(const key of [LEGACY,LEGACY+'.backup',KEY+'.damaged-backup'])storage.removeItem(key);
 }
 function scheduleFlush(){
  if(!locks||!journal||!entries.size)return;
  if(flushing){flushAgain=true;return;}
  flushing=true;
  // Each operation first lands under its own key, including during pagehide.
  // Web Locks serialize consolidation, with committed IDs covering interrupted cleanup.
  locks.request(KEY,()=>{
   if(!refresh()||!entries.size)return;
   const keys=[...entries.keys()].filter(key=>applied.has(key));
   if(!keys.length||!writeRoot(keys))return;
   if(keys.some(key=>JSON.parse(entries.get(key)).kind==='clear'))clearLegacy();
   for(const key of keys){storage.removeItem(key);entries.delete(key);}
  }).catch(()=>{}).finally(()=>{
   flushing=false;
   if(flushAgain){flushAgain=false;scheduleFlush();}
  });
 }
 function submit(op){
  refresh();
  if(!journal){
   apply(data,op,levelsFor);
   if(!writeRoot())return false;
   if(op.kind==='clear')try{clearLegacy();}catch(e){error='이관 백업 삭제 실패: '+e.message;return false;}
   return true;
  }
  order=Math.max(order+.001,performance.timeOrigin+performance.now());
  op.at=order;
  const key=JOURNAL_PREFIX+globalThis.crypto.randomUUID();
  const raw=JSON.stringify(op);
  try{storage.setItem(key,raw);}catch(e){available=false;error='기록 저장 실패: '+e.message;apply(data,op,levelsFor);return false;}
  entries.set(key,raw);applied.add(key);
  apply(data,op,levelsFor);available=true;error='';
  scheduleFlush();
  return true;
 }
 function records(){
  return allSessions(data).flatMap(row=>row.outcome!=='checkpoint'?[row]:
   row.sessionId!==current&&row.answers.length?[{...row,outcome:'interrupted',resultReason:'페이지 종료 후 체크포인트 복구'}]:
   data.records.filter(item=>item.sessionId===row.sessionId));
 }
 refresh();
 scheduleFlush();
 return {
  get data(){return {...data,records:records(),checkpoint:data.checkpoints.find(row=>row.sessionId===current)||null};},
  get error(){return error;},get available(){return available;},refresh,
  masteryFor(no){const key=studentKey(no);return key?data.masteryByStudent[key]||{}:data.mastery;},
  checkpoint(row,mastery){
   current=row.sessionId;
   refresh();
   const saved=data.records.find(item=>item.sessionId===current),active=data.checkpoints.find(item=>item.sessionId===current);
   if(saved&&saved.outcome!=='interrupted'||!extendsAnswers(row,active||saved)){error='다른 탭에 이 모험의 기록이 있어요.';return false;}
   if(active?.answers.length===row.answers.length)return true;
   return submit({kind:'row',row:{...row,outcome:'checkpoint'},mastery});
  },
  save(row,mastery){
   if(!validRecord(row)){error='기록 형식이 올바르지 않습니다.';return false;}
   refresh();
   if(row.sessionId===current)current=null;
   const saved=data.records.find(item=>item.sessionId===row.sessionId),active=data.checkpoints.find(item=>item.sessionId===row.sessionId);
   if(!extendsAnswers(row,active||saved)||saved&&saved.outcome!=='interrupted'&&(saved.outcome!==row.outcome||saved.answers.length!==row.answers.length)){
    error='다른 탭에 이 모험의 기록이 있어요.';return false;
   }
   if(saved&&saved.outcome!=='interrupted')return true;
   return submit({kind:'row',row,mastery});
  },
  preview(text){
   if(new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw Error('10MB 이하의 학습 기록 파일을 선택해 주세요.');
   const parsed=JSON.parse(text),incoming=validateDatabase(parsed,levelsFor);
   if(incoming.quarantine.length>(parsed.quarantine?.length||0))throw Error('잘못된 기록이 포함된 백업입니다. 복원을 적용하지 않았습니다.');
   refresh();
   const ids=new Set(records().map(row=>row.sessionId));
   return {incoming,added:incoming.records.filter(row=>!ids.has(row.sessionId)).length,duplicates:incoming.records.filter(row=>ids.has(row.sessionId)).length};
  },
  restore(preview){return submit({kind:'restore',incoming:preview.incoming});},
  discardCheckpoint(sessionId=current){if(sessionId===current)current=null;return sessionId?submit({kind:'discard',sessionId}):true;},
  closeCheckpoint(sessionId){
   refresh();
   const row=data.checkpoints.find(checkpoint=>checkpoint.sessionId===sessionId);
   if(!row)return true;
   return row.answers.length?submit({kind:'row',row:{...row,outcome:'interrupted',resultReason:'새 모험으로 전환'}}):submit({kind:'discard',sessionId});
  },
  remove(ids,allRequested=false){if(!allRequested&&!ids.length)return true;return submit(allRequested?{kind:'clear'}:{kind:'remove',ids});},
  backup(){refresh();return JSON.stringify({...data,records:records(),checkpoints:[]},null,2);}
 };
}
