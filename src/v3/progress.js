export const PROGRESS_KEY='math-survival-3.progress.v1';
export const PROGRESS_PENDING=PROGRESS_KEY+'.pending.';
export const PERMANENT={health:{name:'튼튼한 체력',cost:40,max:5},might:{name:'공격력 훈련',cost:50,max:5},speed:{name:'이동 훈련',cost:45,max:5},regen:{name:'회복 훈련',cost:55,max:5},luck:{name:'행운 훈련',cost:60,max:5}};
const thresholds={kills:[5,25,100,250,500,1000,2500,5000],correct:[1,5,10,25,50,100],longest:[60,180,480,900,1200,1800],bosses:[1,3,6,12],runs:[1,5,10,20],evolutions:[1,3,6],worldCount:[3,6]};
const names={kills:'누적 몬스터',correct:'누적 정답',longest:'최고 생존(초)',bosses:'누적 보스',runs:'모험 기록',evolutions:'누적 진화',worldCount:'탐험한 월드'};
export const ACHIEVEMENTS=Object.entries(thresholds).flatMap(([stat,values])=>values.map((target,i)=>({id:`${stat}-${target}`,stat,target,name:`${names[stat]} ${target}`,reward:5+i*3})));
const empty=()=>({schemaVersion:1,audio:{master:1,music:.6,effects:.8},coins:0,totalGold:0,upgrades:{},characters:['explorer','mage','guardian'],pets:['fairy'],achievements:[],seen:{weapons:[],characters:[],pets:[],monsters:[],worlds:[]},stats:{runs:0,kills:0,correct:0,bosses:0,longest:0,evolutions:0,worldCount:0},settled:[],history:[]});
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const validHistoryRow=row=>plain(row)&&
 ['id','date','mode','outcome'].every(key=>row[key]==null||typeof row[key]==='string')&&
 (row.date==null||Number.isFinite(Date.parse(row.date)))&&
 ['seconds','gold','kills','correct','bosses','evolutions'].every(key=>row[key]==null||Number.isFinite(row[key])&&row[key]>=0);
export function validateProgress(d){if(!plain(d)||d.schemaVersion!==1||!Number.isSafeInteger(d.coins)||d.coins<0||!Number.isSafeInteger(d.totalGold)||d.totalGold<0||!plain(d.upgrades)||!plain(d.stats)||!plain(d.seen))throw Error('게임 성장 백업 형식 오류');for(const key of ['characters','pets','achievements','settled','history'])if(!Array.isArray(d[key]))throw Error('게임 성장 목록 형식 오류');for(const key of ['weapons','characters','pets','monsters','worlds'])if(!Array.isArray(d.seen[key])||!d.seen[key].every(x=>typeof x==='string'))throw Error('도감 형식 오류');if(d.characters.some(x=>typeof x!=='string')||d.pets.some(x=>typeof x!=='string')||d.settled.some(x=>typeof x!=='string')||d.achievements.some(x=>typeof x!=='string'))throw Error('해금 목록 형식 오류');for(const [id,level]of Object.entries(d.upgrades))if(!PERMANENT[id]||!Number.isInteger(level)||level<0||level>PERMANENT[id].max)throw Error('영구 강화 형식 오류');for(const stat of Object.values(d.stats))if(!Number.isFinite(stat)||stat<0)throw Error('통계 형식 오류');
 // Older backups may omit optional fields, but malformed rows must never reach the home renderer.
 for(const row of d.history){
  if(!validHistoryRow(row))throw Error('게임 기록 형식 오류');
 }
 if(d.audio!=null&&(!plain(d.audio)||Object.values(d.audio).some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('음량 형식 오류');
 const next=structuredClone(d);next.audio={...empty().audio,...next.audio};return next;
}
function settleRun(data,run){
 if(typeof run.id!=='string'||!run.id||data.settled.includes(run.id))return false;
 data.settled.push(run.id);
 data.stats.runs=(data.stats.runs||0)+1;
 for(const key of ['kills','correct','bosses','evolutions'])data.stats[key]=(data.stats[key]||0)+(run[key]||0);
 data.stats.longest=Math.max(data.stats.longest||0,run.seconds||0);
 const gold=Math.max(0,Math.floor(run.gold||0));data.coins+=gold;data.totalGold+=gold;
 for(const [key,known] of Object.entries(data.seen)){
  const ids=run.seen?.[key];
  if(Array.isArray(ids))data.seen[key]=[...new Set([...known,...ids.filter(id=>typeof id==='string')])];
 }
 data.stats.worldCount=data.seen.worlds.length;
 const newlyUnlocked=[];let achGold=0;
 for(const a of ACHIEVEMENTS)if(!data.achievements.includes(a.id)&&data.stats[a.stat]>=a.target){data.achievements.push(a.id);data.coins+=a.reward;data.totalGold+=a.reward;newlyUnlocked.push({id:a.id,name:a.name,reward:a.reward});achGold+=a.reward;}
 data.history.push(run);
 return {runId:run.id,runGold:gold,achievementGold:achGold,totalGold:gold+achGold,newlyUnlocked};
}
function applyChange(data,change){
 const {kind,id}=change;
 if(kind==='settle'){
  const run=change.run;
  if(!plain(run)||!validHistoryRow(run))throw Error('게임 기록 형식 오류');
  return settleRun(data,run);
 }
 if(kind==='upgrade'){
  const spec=Object.hasOwn(PERMANENT,id)&&PERMANENT[id],level=data.upgrades[id]||0;
  if(!spec||level>=spec.max||data.coins<spec.cost*(level+1))return false;
  data.coins-=spec.cost*(level+1);data.upgrades[id]=level+1;
 }else if(kind==='unlock'){
  const {list,cost}=change;
  if(!['characters','pets'].includes(list)||typeof id!=='string'||!Number.isSafeInteger(cost)||cost<0||data[list].includes(id)||data.coins<cost)return false;
  data.coins-=cost;data[list].push(id);
 }else if(kind==='volume'){
  if(!Object.hasOwn(data.audio,id)||!Number.isFinite(change.value)||change.value<0||change.value>1)return false;
  data.audio[id]=change.value;
 }else return false;
 return true;
}

export function createProgress(storage,{locks=globalThis.navigator?.locks}={}){
 let data=empty(),error='',blocked=false,lastSettlement=null,rootRaw,pending=new Map(),applied=[],flushing=false,flushAgain=false,order=0;
 try{storage??=globalThis.localStorage;}catch{storage=null;}
 const journal=typeof storage?.key==='function';
 function readPending(){
  const entries=new Map();
  if(journal)for(let i=0;i<storage.length;i++){
   const key=storage.key(i);
   const raw=key?.startsWith(PROGRESS_PENDING)?storage.getItem(key):null;
   if(raw!==null)entries.set(key,raw);
  }
  return entries;
 }
 function refresh(){
  try{
   if(!storage)throw Error('저장 공간에 접근할 수 없어요.');
   let raw=storage.getItem(PROGRESS_KEY),entries=readPending();
   // A tab may have consolidated entries while this tab was reading them.
   let latest=storage.getItem(PROGRESS_KEY);
   while(raw!==latest){raw=latest;entries=readPending();latest=storage.getItem(PROGRESS_KEY);}
   if(raw===rootRaw&&entries.size===pending.size&&[...entries].every(([key,value])=>pending.get(key)===value))return false;
   const previousRoot=rootRaw,wasBlocked=blocked;
   rootRaw=raw;pending=entries;applied=[];
   let next=empty(),committed=new Set(),readError='';
   if(raw)try{
    const parsed=JSON.parse(raw);
    next=validateProgress(parsed);
    if(Array.isArray(parsed.committed))committed=new Set(parsed.committed);
    delete next.committed;
   }catch(e){readError=e.message;}
   const changes=[];
   for(const [key,value] of entries){
    if(committed.has(key)){applied.push(key);continue;}
    try{
     const change=JSON.parse(value);
     if(Number.isFinite(change?.at)&&['settle','upgrade','unlock','volume','restore'].includes(change.kind))changes.push({key,change});
    }catch{/* Leave any unread entry intact. */}
   }
   changes.sort((a,b)=>a.change.at-b.change.at||a.key.localeCompare(b.key));
   for(const {key,change} of changes)try{
    if(change.kind==='restore'){next=validateProgress(change.data);readError='';}
    else if(!readError)applyChange(next,change);
    applied.push(key);
   }catch{/* Leave any unread entry intact. */}
   blocked=!!readError;
   if(blocked)error='게임 성장 기록을 읽지 못했습니다. 기존 원문을 보존합니다. '+readError;
   else if(wasBlocked||previousRoot!==raw)error='';
   data=next;
   return true;
  }catch(e){blocked=true;error='게임 성장 기록을 읽지 못했습니다. 기존 원문을 보존합니다. '+e.message;return false;}
 }
 function scheduleFlush(){
  if(!locks||!journal)return;
  if(flushing){flushAgain=true;return;}
  flushing=true;
  // The operation is already durable under its own key. Locks serialize only consolidation.
  locks.request(PROGRESS_KEY,()=>{
   refresh();
   if(blocked||!applied.length)return;
   storage.setItem(PROGRESS_KEY,JSON.stringify({...data,committed:applied}));
   for(const key of applied)storage.removeItem(key);
  }).catch(()=>{}).finally(()=>{
   flushing=false;
   if(flushAgain){flushAgain=false;scheduleFlush();}
  });
 }
 function submit(change){
  refresh();
  if(blocked&&change.kind!=='restore')return false;
  const next=change.kind==='restore'?change.data:structuredClone(data);
  const result=change.kind==='restore'||applyChange(next,change);
  if(!result)return false;
  try{
   if(journal){
    order=Math.max(order+.001,performance.timeOrigin+performance.now());
    storage.setItem(PROGRESS_PENDING+crypto.randomUUID(),JSON.stringify({...change,at:order}));
   }else storage.setItem(PROGRESS_KEY,JSON.stringify(next));
  }catch(e){error='게임 성장 저장 실패. 현재 판은 플레이할 수 있습니다. '+e.message;return false;}
  data=next;error='';blocked=false;
  scheduleFlush();
  return result;
 }
 refresh();
 scheduleFlush();
 return {get data(){return data;},get error(){return error;},get blocked(){return blocked;},get lastSettlement(){return lastSettlement;},refresh,
  settle(run){lastSettlement=submit({kind:'settle',run:{...run,date:run.date||new Date().toISOString()}})||null;return !!lastSettlement;},
  upgrade(id){return submit({kind:'upgrade',id});},
  unlock(list,id,cost,condition=true){return condition&&submit({kind:'unlock',list,id,cost});},
  setVolume(id,value){
   const change={kind:'volume',id,value};
   const saved=submit(change);
   if(!saved)applyChange(data,change);
   return saved;
  },
  restore(raw){if(typeof raw!=='string'||raw.length>5*1024*1024)throw Error('백업은 5 MiB 이하입니다.');return submit({kind:'restore',data:validateProgress(JSON.parse(raw))});}
 };
}
export function dailySeed(date=new Date()){const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);let seed=2166136261;for(const c of day)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;return {day,seed};}
