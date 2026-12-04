import {NEW_CHARACTERS,PETS,BOSSES} from './content-data.js';
import {MONSTERS} from './monsters.js';
import {NEW_WEAPONS,LEGACY_WEAPONS,PASSIVES,EVOLUTIONS,ULTIMATES,eligibleEvolution} from './weapons-data.js';
import {PERMANENT,ACHIEVEMENTS,PROGRESS_KEY,PROGRESS_PENDING,dailySeed,validateProgress} from './progress.js';
import {seoulDay} from '../diagnostics.js';
import {portraitURL} from './graphics.js';
import {spriteURL,CHARACTER_GEAR,WEAPON_SPRITES} from '../sprites.js';
import {CHARACTERS} from '../combat-v2.js';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const volumeInputs={master:'masterVolume',music:'musicVolume',effects:'effectsVolume'};
export function createProgressUI(r,store){let lastHUD=0;
 function render(){const d=store.data;$('gameGold').textContent=String(d.coins);$('growthError').textContent=store.error;$('bestSurvival').textContent=Math.floor(d.stats.longest)+'초';
  $('permanentList').innerHTML=Object.entries(PERMANENT).map(([id,s])=>{const level=d.upgrades[id]||0,cost=s.cost*(level+1);return `<button data-upgrade="${id}" ${store.blocked||level>=s.max||d.coins<cost?'disabled':''}>${s.name} ${level}/${s.max}<br>${level>=s.max?'최대 강화':cost+'골드'}</button>`;}).join('');
  $('unlockList').innerHTML=[...Object.entries(NEW_CHARACTERS).map(([id,c])=>({id,kind:'characters',name:c.name,cost:c.unlock,owned:d.characters.includes(id),condition:d.stats.runs>=1,conditionText:'모험 1회'})),...Object.entries(PETS).filter(([id])=>id!=='fairy').map(([id,c])=>({id,kind:'pets',name:c.name,cost:c.unlock,owned:d.pets.includes(id),condition:d.stats.correct>=1,conditionText:'정답 1회'}))].map(c=>`<button data-unlock="${c.id}" data-kind="${c.kind}" data-cost="${c.cost}" ${store.blocked||c.owned||!c.condition||d.coins<c.cost?'disabled':''}>${c.name}<br>${c.owned?'함께 모험할 수 있어요':c.cost+'골드 · '+c.conditionText}</button>`).join('');
  for(const [id,owned]of [['character',d.characters],['petSelect',d.pets]])for(const option of $(id).options){option.disabled=!owned.includes(option.value);option.textContent=option.textContent.replace(' 🔒','')+(option.disabled?' 🔒':'');}for(const id of ['character','petSelect'])if($(id).selectedOptions[0]?.disabled)$(id).value=id==='character'?'explorer':'fairy';
  $('achievementList').innerHTML=ACHIEVEMENTS.map(a=>`<li>${d.achievements.includes(a.id)?'✅':'🔒'} ${a.name} · ${Math.min(a.target,Math.floor(d.stats[a.stat]||0))}/${a.target}</li>`).join('');
  const catalog={weapons:{...LEGACY_WEAPONS,...NEW_WEAPONS},characters:CHARACTERS,pets:PETS,monsters:MONSTERS};
  const petRoles={attack:'자동 공격',heal:'주기 회복',collect:'자석 수집',shield:'보호막 지원',slow:'적 감속',chain:'연쇄 번개',revive:'1회 부활'};
  const monsterRoles={chase:'추격형',charge:'돌진 예고',ranged:'원거리 공격',split:'분열형',summon:'소환형',tank:'높은 체력',heal:'주변 회복'};
  const entryThumb=(kind,id,item)=>{
   if(kind==='characters'&&NEW_CHARACTERS[id])return `<img class="catalogThumb" src="${portraitURL(id)}" alt="" loading="lazy" decoding="async">`;
   if(kind==='characters'&&CHARACTER_GEAR[id])return `<img class="catalogThumb" src="${spriteURL(CHARACTER_GEAR[id])}" alt="">`;
   if(kind==='weapons'&&WEAPON_SPRITES[id])return `<img class="catalogThumb" src="${spriteURL(WEAPON_SPRITES[id])}" alt="">`;
   return `<span class="catalogEmoji" aria-hidden="true">${item.icon||'✦'}</span>`;
  };
  const entryDesc=(kind,item)=>{
   if(kind==='weapons')return item.description||'기본·진화 무기';
   if(kind==='characters')return item.description||'';
   if(kind==='pets')return petRoles[item.kind]||'';
   if(kind==='monsters')return `${monsterRoles[item.ai]||'몬스터'} · HP ${item.hp}`;
   return '';
  };
  $('encyclopedia').innerHTML=Object.entries(catalog).map(([kind,items])=>`<section><h3>${({weapons:'무기',characters:'캐릭터',pets:'펫',monsters:'몬스터'})[kind]}</h3><div class="catalogGrid">${Object.entries(items).map(([id,item])=>{const seen=d.seen[kind].includes(id),desc=entryDesc(kind,item);return `<div class="catalogEntry${seen?' is-seen':''}">${entryThumb(kind,id,item)}<strong>${esc(item.name)}</strong>${desc?`<span class="catalogDesc">${esc(desc)}</span>`:''}<small>${seen?'✅ 발견함':'아직 발견하지 않음'}</small></div>`;}).join('')}</div></section>`).join('');
  $('evolutionBook').innerHTML='<h3>진화 상자 조합</h3>'+EVOLUTIONS.map(e=>`<p>${({...LEGACY_WEAPONS,...NEW_WEAPONS})[e.weapon].name} Lv.${e.weaponLevel} + ${PASSIVES[e.passive].name} Lv.${e.passiveLevel} → 상자를 먹으면 진화</p>`).join('')+'<h3>합체 궁극기</h3>'+ULTIMATES.map(u=>`<p>${u.name}: ${u.weapons.map(id=>({...LEGACY_WEAPONS,...NEW_WEAPONS})[id].name+' 진화').join(' + ')} · 수학 에너지 20 · 자동 발동</p>`).join('');
  $('gameHistory').innerHTML=d.history.slice(-20).reverse().map(x=>`<p>${esc(x.date?.slice(0,10)||'')} · ${esc(x.mode)} · ${Math.floor(x.seconds)}초 · ${x.gold}골드 · ${esc(x.outcome)}</p>`).join('')||'<p>아직 게임 기록이 없습니다.</p>';
  const today=dailySeed().day,dailyDone=d.history.some(x=>x.mode==='daily'&&seoulDay(x.date)===today&&(x.outcome==='complete'||x.seconds>=480));
  $('dailyInfo').textContent='오늘의 도전 · '+today+(dailyDone?' ✅ 완료':' · 8분 생존');
  const calEl=$('dailyCalendar');
  if(calEl){
   const dailyDays=new Set(d.history.filter(x=>x.mode==='daily').map(x=>seoulDay(x.date)).filter(Boolean));
   const [y,m,dayNum]=today.split('-').map(Number);
   const stamps=[];
   for(let i=6;i>=0;i--){const dt=new Date(Date.UTC(y,m-1,dayNum-i)).toISOString().slice(0,10);const hit=dailyDays.has(dt);stamps.push(`<span class="dailyStamp${hit?' on':''}" title="${dt}">${Number(dt.slice(8))}일${hit?' ⭐':''}</span>`);}
   calEl.innerHTML=stamps.join('');
  }
  r.v2?.syncCharacterChips?.();
 }
 function mount(){const section=document.createElement('section');section.id='v3Home';section.innerHTML=`<div class="adventureBanner"><span>3.0 모험 준비</span><p>🌱 숲에서 시작해 나만의 무기 조합을 완성해요</p><div>🪙 골드 <strong id="gameGold">0</strong> · 🏆 최고 생존 <strong id="bestSurvival">0초</strong></div><p id="dailyInfo"></p><div id="dailyCalendar" class="dailyCalendar"></div></div><p id="growthError" role="status"></p><details><summary>🌟 능력 키우기·새 친구 만나기</summary><p>학습 기록과 별도로 이 브라우저에 저장합니다. 골드는 이번 판의 처치·보스 보상과 업적으로 얻습니다.</p><div id="permanentList" class="catalogGrid"></div><h3>새 친구 만나기</h3><div id="unlockList" class="catalogGrid"></div></details><details><summary>📚 도감·진화 조합·업적</summary><div id="encyclopedia"></div><div id="evolutionBook"></div><ul id="achievementList"></ul></details><details><summary>🗃️ 게임 기록 저장·불러오기</summary><div class="row"><button id="gameBackup">골드·성장 기록 저장</button><label>저장한 골드·성장 기록 불러오기<input id="gameRestore" type="file" accept="application/json,.json"></label></div><p>골드, 강화한 능력, 함께하는 친구와 게임 기록을 파일로 저장해요. 학습 기록은 별도로 저장하세요.</p><p id="gameRestorePreview" role="status"></p><button id="gameRestoreApply" hidden>확인한 골드·성장 기록으로 바꾸기</button><div id="gameHistory"></div></details><div id="audioVolumes"><label>전체 음량<input id="masterVolume" type="range" min="0" max="1" step="0.05"></label><label>배경 음악<input id="musicVolume" type="range" min="0" max="1" step="0.05"></label><label>효과음<input id="effectsVolume" type="range" min="0" max="1" step="0.05"></label></div>`;$('v2Setup').prepend(section);
  section.addEventListener('click',e=>{const upgrade=e.target.closest('[data-upgrade]'),unlock=e.target.closest('[data-unlock]');if(upgrade)store.upgrade(upgrade.dataset.upgrade);if(unlock){const kind=unlock.dataset.kind,condition=kind==='characters'?store.data.stats.runs>=1:store.data.stats.correct>=1;store.unlock(kind,unlock.dataset.unlock,Number(unlock.dataset.cost),condition);}if(upgrade||unlock){render();r.v2.validate();$('character').dispatchEvent(new Event('change',{bubbles:true}));}});
  $('gameBackup').addEventListener('click',()=>{store.refresh();const blob=new Blob([JSON.stringify(store.data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='math-survival-game-growth.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);});let pending=null;
  $('gameRestore').addEventListener('change',async e=>{pending=null;$('gameRestoreApply').hidden=true;try{const file=e.target.files[0];if(!file||file.size>5*1024*1024)throw Error('5MB 이하의 골드·성장 기록 파일을 선택해 주세요.');const raw=await file.text(),next=validateProgress(JSON.parse(raw));pending=raw;$('gameRestorePreview').textContent=`불러올 내용: 골드 ${next.coins}, 모험 ${next.stats.runs}회. 아래 버튼을 누르면 현재 골드·성장 기록을 이 파일의 내용으로 바꿉니다. 학습 기록은 그대로 남아요.`;$('gameRestoreApply').hidden=false;}catch(err){$('gameRestorePreview').textContent=err instanceof SyntaxError?'성장 기록 파일을 읽을 수 없어요. ‘골드·성장 기록 저장’으로 받은 파일을 선택해 주세요.':err.message;}});
  $('gameRestoreApply').addEventListener('click',()=>{if(!pending)return;const saved=store.restore(pending);pending=null;$('gameRestoreApply').hidden=true;render();syncVolumes();r.v2.validate();$('gameRestorePreview').textContent=saved?'골드·성장 기록을 불러왔습니다. 음량 설정도 적용했어요.':store.error;});
  for(const [key,id]of Object.entries(volumeInputs))$(id).addEventListener('input',()=>{
   store.setVolume(key,Number($(id).value));$('growthError').textContent=store.error;applyAudio();
  });
  syncVolumes();
  window.addEventListener('storage',({key})=>{
   if((!key||key===PROGRESS_KEY||key.startsWith(PROGRESS_PENDING))&&store.refresh()){
    render();syncVolumes();r.v2.refreshContinue();
   }
  });
  $('gameHeader').insertAdjacentHTML('beforeend','<div id="v3HUD"><span id="energyHUD">🔋 수학 에너지 0/100</span><span id="waveHUD">🌊 웨이브 1</span><span id="slotsHUD">무기 0/6 · 능력 강화 0/6</span><span id="evolutionTracker" class="evolutionTracker"></span></div>');render();
 }
 function set(id,text){if($(id).textContent!==text)$(id).textContent=text;}function hud(now){if(now-lastHUD<200)return;lastHUD=now;set('energyHUD','🔋 수학 에너지 '+Math.floor(r.state.mathEnergy||0)+'/100');set('waveHUD',r.v3.modes.variant==='defense'?'🏰 방어 '+r.v3.modes.wave+'/20':'🌊 웨이브 '+r.v3.battle.wave+' · 🪙 '+r.v3.content.runGold);set('slotsHUD','무기 '+Object.keys(r.v3.weapons.levels).length+'/6 · 능력 강화 '+Object.keys(r.v3.weapons.passives).length+'/6');
  const allW={...LEGACY_WEAPONS,...NEW_WEAPONS},evoParts=[];
  for(const recipe of EVOLUTIONS){
   const curW=r.v3.weapons.levels[recipe.weapon]||0;
   if(!curW||r.v3.weapons.evolved[recipe.weapon])continue;
   const curP=r.v3.weapons.passives[recipe.passive]||0,ready=eligibleEvolution(recipe,r.v3.weapons.levels,r.v3.weapons.passives,r.v3.weapons.evolved);
   evoParts.push(`${allW[recipe.weapon].name} ${curW}/${recipe.weaponLevel}+${PASSIVES[recipe.passive].name} ${curP}/${recipe.passiveLevel}${ready?'✨🎁':''}`);
   if(evoParts.length>=3)break;
  }
  set('evolutionTracker',evoParts.length?'진화: '+evoParts.join(' · '):'');
 }
 function syncVolumes(){for(const [key,id]of Object.entries(volumeInputs))$(id).value=store.data.audio[key];applyAudio();}
 function applyAudio(){if(!r.audioReady)return;const audio=store.data.audio;r.masterGain.gain.value=r.muted?0:audio.master;r.musicGain.gain.value=.12*audio.music;r.sfxGain.gain.value=.22*audio.effects;}return {mount,render,hud,applyAudio,reset(){lastHUD=-Infinity;}};
}
