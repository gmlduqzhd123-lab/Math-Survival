import {createPlayUI} from './play-ui.js';
import {createResponseTimer} from './response-timer.js';
import {mountTeacher} from './v3/teacher.js';
import {MODES,baseMode} from './v3/modes.js';
import {portraitURL} from './v3/graphics.js';
import {PETS,NEW_WORLDS,NEW_CHARACTERS} from './v3/content-data.js';
import {NEW_WEAPONS} from './v3/weapons-data.js';
import {createV3} from './v3/index.js';
import {renderQuestionVisual} from './question-visual.js';
import {readButton,cancelSpeech,speak} from './speech.js';
import {analyzeMisconceptions,computeStreak,renderTrendSVG,renderMisconceptionRows} from './diagnostics.js';
import {generateProblem,equivalent} from './math-engine.js';
import {CHARACTERS,WEAPONS,createCombatV2} from './combat-v2.js';
import {summarize,downloadReview} from './learning.js';
import {createStore,KEY as LEARNING_KEY,JOURNAL_PREFIX} from './storage.js';
import {createSaves,captureRun,applyRun,describe,slotFor,canResume,SAVE_KEY,ASSIGNMENT_SAVE_PREFIX,REVIEW_SAVE_PREFIX} from './savegame.js';
import {createMastery} from './mastery.js';
import {makeReviewPlan,pickDueReview} from './focused-review.js';
import {availableUnits,validateConfig} from './configuration.js';
import {APP_VERSION,GENERATOR_VERSION} from './version.js';
import {spriteMarkup,CHARACTER_GEAR,WEAPON_SPRITES} from './sprites.js';
const WEAPON_CATALOG={...WEAPONS,...Object.fromEntries(Object.entries(NEW_WEAPONS).map(([id,w])=>[id,{...w,evolution:w.name+' · 완전 진화'}]))};
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Optional class number (no real names) so a teacher can tell whose record or file is whose.
const readStudentNo=()=>{const n=Number(document.getElementById('studentNo')?.value);return Number.isInteger(n)&&n>=1&&n<=99?n:null;};
const studentTag=no=>no?no+'번':'';
// Settings text stays on one line: a label that would wrap shrinks its font until it fits (down to
// 13px). Only text too long even then wraps, so nothing is ever cut off.
function fitLine(el){el.style.fontSize=el.style.whiteSpace='';if(!el.clientWidth)return;let size=parseFloat(getComputedStyle(el).fontSize);while(el.scrollWidth>el.clientWidth+.5&&size>13){size-=.5;el.style.fontSize=size+'px';}if(el.scrollWidth>el.clientWidth+.5){el.style.fontSize='';el.style.whiteSpace='normal';}}
const fitPending=new Set();let fitRaf=0;const fitObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const e of entries)fitPending.add(e.target);if(!fitRaf)fitRaf=requestAnimationFrame(()=>{fitRaf=0;const list=[...fitPending];fitPending.clear();for(const el of list)fitLine(el);});}):null;
function fitAll(){for(const el of document.querySelectorAll('#startPanel .selectValue,#startPanel .fitText'))fitLine(el);}
function refreshSelectLabels(){for(const select of document.querySelectorAll('#startPanel select')){const label=select.parentElement.querySelector('.selectValue');if(label){label.textContent=select.selectedOptions[0]?.textContent||'선택하세요';fitLine(label);}}const grade=document.getElementById('grade')?.value;for(const card of document.querySelectorAll('#gradeCards button'))card.classList.toggle('on',card.dataset.grade===grade);}
function decorateSelects(){const root=$('startPanel');for(const select of root.querySelectorAll('select')){if(select.parentElement.classList.contains('selectField'))continue;const field=document.createElement('div'),value=document.createElement('span');field.className='selectField';value.className='selectValue';value.setAttribute('aria-hidden','true');select.before(field);field.append(select,value);fitObserver?.observe(value);}for(const el of root.querySelectorAll('.fitText'))fitObserver?.observe(el);refreshSelectLabels();root.addEventListener('change',refreshSelectLabels);document.fonts?.ready.then(fitAll);}
export function createV2(r,curriculum){
 const settings={reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,low:false,font:1,highContrast:false,haptic:true,autoRead:false,speechRate:0.9};
 const playUI=createPlayUI(r);
 const store=createStore(undefined,{levelsFor:id=>findUnitMeta(id)?.unit.supportedLevels}),saves=createSaves();
 let mastery=createMastery(),lastAutosave=0,lastLearningCount=-1,expectedSave=null,assignment=null,regularConfig=null;
 let config={},student=null,recentTexts=[],answers=[],result=null,reviewTick=0,started=0,shown=0,sessionId='',finished=true,input=null,lastHud=-Infinity,notice='',syncCharacterChips=()=>{},syncMixedUnits=()=>{},mixedSelected=new Set();
 const popupResponse=createResponseTimer();let windowActive=true;
 const syncResponseVisibility=()=>popupResponse.setActive(!document.hidden&&windowActive&&!playUI.isOpen);
 const combat=createCombatV2(r,settings),s=r.state;combat.reset();r.v3=createV3(r,settings);
 function syncUnits(){const options=availableUnits({grade:Number($('grade').value),domain:$('domain').value,unit:'all'},curriculum);$('unit').innerHTML='<option value="all">선택 영역 전체</option>'+options.map(u=>'<option value="'+u.id+'">'+esc(u.name)+'</option>').join('');if(!options.length)notice='이 학년에는 선택한 영역의 단원이 없습니다. 다른 영역을 선택하세요.';else notice='';syncMixedUnits();syncLevels();validate();}
 function syncLevels(){const units=availableUnits(configFromUI(),curriculum);const supported=[1,2,3,4,5].filter(l=>$('unit').value==='all'||units.every(u=>u.supportedLevels.includes(l)));for(const o of $('mathLevel').options){o.disabled=!supported.includes(Number(o.value));o.hidden=o.disabled;}if(supported.length&&!supported.includes(Number($('mathLevel').value)))$('mathLevel').value=String(supported[0]);refreshSelectLabels();}
 function configFromUI(){const gUnits=new Set(availableUnits({grade:Number($('grade').value),domain:'all',unit:'all'},curriculum).map(u=>u.id));const mixed=[...mixedSelected].filter(id=>gUnits.has(id));return {grade:Number($('grade').value),domain:$('domain').value,unit:$('unit').value,level:Number($('mathLevel').value),auto:$('autoLevel').checked,mode:baseMode($('mode').value),gameMode:$('mode').value,duration:Number($('duration')?.value||8),target:Number($('target').value),limit:Number($('limit').value),character:$('character').value,weapon:$('startingWeapon').value,questionMode:$('questionMode')?.value||'orbs',pet:$('petSelect')?.value||'fairy',map:r.mapSelect.value,combat:r.difficultyEl.value,...(mixed.length>=2?{mixedUnits:mixed}:{})};}
 function assignmentConfig(){
  if(!assignment)return null;
  const cfg={...configFromUI(),...assignment,mode:'explore',gameMode:'explore'};
  delete cfg.mixedUnits;
  return cfg;
 }
 function validate(){const cfg=assignmentConfig()||configFromUI(),errors=validateConfig(cfg,curriculum);if(!r.v3.progress.data.characters.includes(cfg.character))errors.push('함께 모험할 수 있는 캐릭터를 선택하세요.');if(!r.v3.progress.data.pets.includes(cfg.pet))errors.push('함께 모험할 수 있는 펫을 선택하세요.');$('configErrors').textContent=[notice,...errors].filter(Boolean).join(' ');$('startBtn').disabled=errors.length>0;return !errors.length;}
 function saveSettings(){try{
  // Settings can be saved while the page is still being built; keep the stored number until its field exists.
  const studentNo=$('studentNo')?readStudentNo():JSON.parse(localStorage.getItem('math-survival-2.settings')||'{}').studentNo??null;
  const bgmStyle=$('bgmStyle')?.value||r.bgmStyle||'mp3';
  let selected=configFromUI();
  if(assignment){
   let saved;
   try{saved=JSON.parse(localStorage.getItem('math-survival-2.settings'));}catch{}
   selected={...regularConfig,...saved};
  }
  localStorage.setItem('math-survival-2.settings',JSON.stringify({...selected,...settings,muted:r.muted,studentNo,bgmStyle}));}catch(e){$('configErrors').textContent='설정을 저장하지 못했습니다. '+e.message;}}
 function restoreSettings(){try{const raw=localStorage.getItem('math-survival-2.settings');if(!raw)return;const saved=JSON.parse(raw);const errors=validateConfig(saved,curriculum);if(errors.length)throw Error(errors.join(' '));for(const [key,id]of Object.entries({grade:'grade',domain:'domain',level:'mathLevel',mode:'mode',target:'target',limit:'limit',character:'character',weapon:'startingWeapon',combat:'difficulty',map:'mapSelect',pet:'petSelect',questionMode:'questionMode',duration:'duration'}))if(saved[key]!=null)$(id).value=String(saved[key]);if(saved.gameMode)$('mode').value=saved.gameMode;syncUnits();$('unit').value=saved.unit;syncLevels();$('autoLevel').checked=!!saved.auto;settings.reduced=!!saved.reduced;settings.low=!!saved.low;settings.font=[1,1.15,1.3].includes(saved.font)?saved.font:1;$('reducedMotion').checked=settings.reduced;$('lowPower').checked=settings.low;$('fontSize').value=String(settings.font);settings.highContrast=!!saved.highContrast;settings.haptic=saved.haptic!==false;settings.autoRead=!!saved.autoRead;settings.speechRate=[0.75,0.9,1.1].includes(saved.speechRate)?saved.speechRate:0.9;if($('highContrast'))$('highContrast').checked=settings.highContrast;if($('hapticFeedback'))$('hapticFeedback').checked=settings.haptic;if($('autoReadQuestion'))$('autoReadQuestion').checked=settings.autoRead;if($('speechRate'))$('speechRate').value=String(settings.speechRate);r.muted=!!saved.muted;const bgmStyle=saved.bgmStyle==='world'?'world':'mp3';if($('bgmStyle'))$('bgmStyle').value=bgmStyle;r.setBGMStyle?.(bgmStyle);}catch(e){notice='저장된 설정을 적용하지 않았습니다. '+e.message;validate();}}
 function applySettings(){document.documentElement.style.setProperty('--reading-scale',settings.font);document.body.classList.toggle('reduce-motion',settings.reduced);document.body.classList.toggle('low-power',settings.low);document.body.classList.toggle('high-contrast',!!settings.highContrast);}
 function layout(){const wrap=$('wrap'),move=(id,ids)=>{const el=document.createElement('div');el.id=id;for(const x of ids)el.append($(x));wrap.prepend(el);return el;};
  move('gameHeader',['hud','playControls','mainMenuBtn','quitGameBtn']);move('learningArea',['questionBox','explanation']);const field=move('playfield',['game']);field.insertAdjacentHTML('beforeend','<div id="bossHUD" hidden></div>');const pane=document.createElement('div');pane.id='canvasPane';pane.append($('game'));field.append(pane);move('answerBar',['answerAccess']);move('touchControls',['joystickZone','dashBtn','skillBtn','moveKeyHint','dashKeyHint']);
  const details=document.createElement('details');details.id='gameDetails';details.innerHTML='<summary>미션·무기·효과 보기</summary>';for(const id of ['missionInfo','weaponInfo','activeItems'])details.append($(id));wrap.append(details);
  $('explanation').insertAdjacentHTML('afterend','<button id="continueQuestion" hidden>해설 확인 · 다음 문제</button>');
  $('v2Setup').insertAdjacentHTML('afterend','<p id="configErrors" role="alert"></p><details id="recordManager"><summary>학습 기록 저장·불러오기</summary><p>같은 브라우저를 사용하는 사람은 기록을 볼 수 있습니다. 수업 후 필요하면 기록을 삭제하세요.</p><div class="row"><button id="backupAll">모든 학습 기록 저장</button><label>저장한 학습 기록 불러오기<input type="file" id="restoreFile" accept=".json,application/json"></label><button id="deleteSelected">선택 기록 삭제</button><button id="deleteAll">전체 기록 삭제</button></div><p id="backupPreview" role="status"></p><button id="applyRestore" hidden>확인한 학습 기록 추가하기</button><div id="deleteConfirm" hidden><p>선택한 기록을 삭제할까요? 전체 삭제를 하면 단원별 학습 단계와 복습 정보·보관 사본도 함께 지워지며, 일부만 삭제하면 남은 기록으로 학습 단계를 다시 계산합니다.</p><button id="confirmDelete">삭제 적용</button><button id="cancelDelete">취소</button></div><div id="masteryDashboard" class="masteryDashboard"></div><div id="historyList"></div><button id="moreHistory">이전 기록 더 보기</button></details><p class="small">앱 '+APP_VERSION+' · 문항 생성기 '+GENERATOR_VERSION+'</p>');
  $('answerBar').insertAdjacentHTML('beforeend','<label id="assistLabel" class="check"><input type="checkbox" id="answerAssist">전투 답안 접근 보조: 버튼을 누르면 구슬로 즉시 이동합니다.</label>');
  $('answerAssist').addEventListener('change',()=>{for(const b of $('answerAccess').querySelectorAll('button'))b.disabled=!$('answerAssist').checked;});
  for(const id of ['target','limit'])$(id).addEventListener('input',validate);
  $('continueQuestion').addEventListener('click',continueExplore);
  for(const id of ['unit','mathLevel','mode','target','limit','grade','domain','autoLevel'])$(id).addEventListener('change',()=>{if(id==='unit')syncLevels();validate();});
 }
 function mount(){
  $('v2Setup').innerHTML=`<div class="setupHeading"><span class="eyebrow">MATH SURVIVAL / 새로운 모험</span><h2>오늘의 수학 모험을 골라요</h2><p>정답으로 성장하고, 나만의 무기로 숲을 지켜요.</p></div>
  <div class="setupGrid">
  <label>캐릭터<select id="character">${Object.entries(CHARACTERS).map(([id,c])=>`<option value="${id}">${c.name}</option>`).join('')}</select></label>
  <label>펫<select id="petSelect">${Object.entries(PETS).map(([id,spec])=>`<option value="${id}">${spec.icon} ${spec.name}</option>`).join('')}</select></label><label>게임 모드<select id="mode"><option value="survival">서바이벌 · 무제한 생존</option><option value="explore">수학 탐험 · 교사 설정</option><option value="boss">보스 챌린지 · 3연전</option>${Object.entries(MODES).map(([id,m])=>`<option value="${id}">${m.name}</option>`).join('')}</select></label>
  <label id="durationLabel" hidden>타임 서바이벌 시간<select id="duration"><option value="8">8분</option><option value="15">15분</option><option value="20">20분</option><option value="30">30분</option></select></label><label>학년<select id="grade">${curriculum.grades.map(g=>`<option value="${g.grade}" ${g.grade===3?'selected':''}>${g.grade}학년</option>`).join('')}</select></label>
  <label>학습 영역<select id="domain"><option value="all">전체 영역</option>${Object.entries(curriculum.domains).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
  <label>단원<select id="unit"></select></label>
  <label>문제 표시<select id="questionMode"><option value="orbs">정답 구슬 · 전투 계속</option><option value="popup">문제 팝업 · 전투 정지</option></select></label><label>수학 난이도<select id="mathLevel">${[1,2,3,4,5].map(l=>`<option value="${l}" ${l===1?'selected':''}>${l}단계</option>`).join('')}</select></label>
  <label>시작 무기<select id="startingWeapon">${Object.entries(WEAPON_CATALOG).map(([id,w])=>`<option value="${id}">${w.icon} ${w.name}</option>`).join('')}</select></label>
  <label class="check"><input type="checkbox" id="autoLevel" checked><span class="fitText">단원별 새 문항 5개로 자동 난이도</span></label><small>도형·소수 의미·그래프 비율·가능성 개념 확인은 1단계로 연습합니다.</small>
  </div><p class="playPolicy">⏱️ 게임 시간 무제한 · 전투 수학 문제는 답한 뒤 30초 간격</p><fieldset id="teacherSettings"><legend>수학 탐험 · 교사 설정</legend><label>목표 문항 수<input id="target" type="number" value="10" min="1" max="100"></label><label>탐험 제한 시간(초 · 0은 무제한)<input id="limit" type="number" value="0" min="0" max="1800"></label><small>제한 시간은 0 또는 30~1800초입니다. 정답·오답 모두 목표 문항 수에 포함합니다. 오답 피해 없이 해설을 읽고 다음 문제로 넘어갑니다.</small></fieldset>
  <details class="preferences"><summary>⚙️ 화면·접근성 설정</summary><div class="setupGrid"><label class="check"><input id="reducedMotion" type="checkbox">애니메이션 감소</label><label class="check"><input id="lowPower" type="checkbox">저사양 모드</label><label class="check"><input id="highContrast" type="checkbox">고대비 화면</label><label class="check"><input id="hapticFeedback" type="checkbox" checked>모바일 진동 피드백</label><label class="check"><input id="autoReadQuestion" type="checkbox">새 문제 자동 읽어 주기</label><label>문제 글자 크기<select id="fontSize"><option value="1">기본</option><option value="1.15">크게</option><option value="1.3">아주 크게</option></select></label><label>읽기 속도<select id="speechRate"><option value="0.75">천천히</option><option value="0.9" selected>보통</option><option value="1.1">빠르게</option></select></label></div></details><label id="bgmStyleField">배경 음악 종류<select id="bgmStyle"><option value="mp3" selected>기본 모험 음악</option><option value="world">월드별 6곡 멜로디</option></select></label><div id="historySummary" class="history"></div>`;
  for(const [id,map]of Object.entries(NEW_WORLDS)){const option=document.createElement('option');option.value=id;option.textContent=map.name;r.mapSelect.append(option);}layout();r.v3.mount();$('questionSub').insertAdjacentHTML('beforebegin','<div id="questionVisual" hidden></div>');syncUnits();restoreSettings();const qHint=document.createElement('button');qHint.type='button';qHint.id='quickHintBtn';qHint.className='quickHint';qHint.textContent='💡';qHint.title='힌트 보기';qHint.setAttribute('aria-label','문제 힌트 보기');qHint.addEventListener('pointerdown',e=>e.preventDefault());qHint.addEventListener('click',e=>{e.stopPropagation();r.v3.math.hint();qHint.blur();});$('questionText').before(qHint,readButton('readQuestion',()=>s.problem?.text,()=>settings.speechRate));document.getElementById('mathPopup')?.querySelector('h2')?.after(readButton('readPopupQuestion',()=>s.problem?.text,()=>settings.speechRate));r.v3.ui.render();decorateSelects();applySettings();r.setMuted(r.muted);
  const previews=document.createElement('div');previews.className='equipmentPreviews';previews.id='equipmentPreviews';$('v2Setup').querySelector('.setupGrid').after(previews);
  const preview=()=>{const c=CHARACTERS[$('character').value],w=WEAPON_CATALOG[$('startingWeapon').value];previews.innerHTML=`<div class="equipmentPreview">${NEW_CHARACTERS[$('character').value]?`<img class="spriteIcon" src="${portraitURL($('character').value)}" alt="" width="64" height="64" loading="lazy" decoding="async">`:spriteMarkup(CHARACTER_GEAR[$('character').value])}<div><small>캐릭터 장비</small><strong>${c.name}</strong><span>${c.description}</span></div></div><div class="equipmentPreview">${spriteMarkup(WEAPON_SPRITES[$('startingWeapon').value])}<div><small>시작 무기</small><strong>${w.name}</strong><span>${w.evolution}으로 성장해요</span></div></div>`;};
  $('character').addEventListener('change',()=>{const c=NEW_CHARACTERS[$('character').value];if(c)$('startingWeapon').value=c.weapon;refreshSelectLabels();});for(const id of ['character','startingWeapon'])$(id).addEventListener('change',preview);preview();
  const guide=document.createElement('div');guide.className='spriteGuide';guide.innerHTML=Object.values(r.itemTypes).filter(item=>item.sprite).map(item=>`<div>${spriteMarkup(item.sprite)}<strong>${item.name}</strong><small>${item.desc}</small></div>`).join('');$('tabContent2').append(guide);
  const tabBtns=[$('tabBtn1'),$('tabBtn2')],tabPanels=[$('tabContent1'),$('tabContent2')];
  tabBtns.forEach((btn,idx)=>btn?.addEventListener('click',()=>{
    tabBtns.forEach((b,j)=>{b.classList.toggle('active',j===idx);b.setAttribute('aria-selected',String(j===idx));});
    tabPanels.forEach((panel,j)=>panel.classList.toggle('active',j===idx));
  }));
  $('startPanel').addEventListener('error',e=>{if(e.target.matches?.('.spriteIcon,.catalogThumb'))e.target.hidden=true;},true);
  for(const id of ['grade','domain'])$(id).addEventListener('change',syncUnits);
  const modeUI=()=>{
   const mode=$('mode').value,[buttons,popup]=$('questionMode').options;
   $('teacherSettings').hidden=!['explore','dungeon'].includes(mode);
   $('durationLabel').hidden=mode!=='timed';
   buttons.textContent=mode==='explore'?'화면의 답안 버튼':'정답 구슬 · 전투 계속';
   popup.textContent=mode==='explore'?'문제 팝업':'문제 팝업 · 전투 정지';
   refreshSelectLabels();
  };
  $('mode').addEventListener('change',modeUI);modeUI();
  regularConfig=configFromUI();
  assignment=mountTeacher(r,curriculum,configFromUI);
  $('reducedMotion').addEventListener('change',e=>{settings.reduced=e.target.checked;applySettings();saveSettings();});$('lowPower').addEventListener('change',e=>{settings.low=e.target.checked;applySettings();saveSettings();});$('fontSize').addEventListener('change',e=>{settings.font=Number(e.target.value);applySettings();saveSettings();});$('highContrast')?.addEventListener('change',e=>{settings.highContrast=e.target.checked;applySettings();saveSettings();});$('hapticFeedback')?.addEventListener('change',e=>{settings.haptic=e.target.checked;saveSettings();});$('autoReadQuestion')?.addEventListener('change',e=>{settings.autoRead=e.target.checked;saveSettings();});$('speechRate')?.addEventListener('change',e=>{settings.speechRate=Number(e.target.value)||0.9;saveSettings();});$('bgmStyle')?.addEventListener('change',e=>{r.setBGMStyle?.(e.target.value);saveSettings();});
  $('pauseBtn').addEventListener('click',pause);$('playSound').addEventListener('click',()=>r.setMuted(!r.muted,true));$('skillBtn').addEventListener('click',combat.skill);
  document.addEventListener('visibilitychange',()=>{syncResponseVisibility();if(document.hidden&&s.running&&!s.paused)pause();});
  window.addEventListener('blur',()=>{windowActive=false;syncResponseVisibility();});
  window.addEventListener('focus',()=>{windowActive=true;syncResponseVisibility();});
  $('exportCSV').addEventListener('click',()=>downloadReview(result));
  $('answerAccess').addEventListener('click',e=>{const btn=e.target.closest('button[data-index]');if(!btn||!s.running||s.paused||(config.mode!=='explore'&&!$('answerAssist').checked))return;const orb=r.answerOrbs[Number(btn.dataset.index)];if(orb){r.player.x=orb.x;r.player.y=orb.y;r.updateCamera();r.resolveAnswer(orb);}});
  history();
  mountHistory();
  playUI.mount();
  compactHome();
  refreshContinue();
  history();
  window.addEventListener('storage',e=>{
   if(s.running||e.key&&e.key!==LEARNING_KEY&&e.key!==SAVE_KEY&&![JOURNAL_PREFIX,ASSIGNMENT_SAVE_PREFIX,REVIEW_SAVE_PREFIX].some(prefix=>e.key.startsWith(prefix)))return;
   store.refresh();history();refreshContinue();
  });
  let banner=$('appStatusBanner'),updatePending=false;
  if(!banner){banner=document.createElement('div');banner.id='appStatusBanner';banner.className='appStatusBanner';banner.setAttribute('role','status');banner.hidden=true;document.body.append(banner);}
  const syncBanner=()=>{
    if(updatePending){banner.hidden=false;banner.innerHTML='<span>✨ 새 버전이 준비됐어요</span><button type="button" id="reloadUpdateBtn">지금 새로고침</button>';$('reloadUpdateBtn').onclick=()=>location.reload();}
    else if(typeof navigator!=='undefined'&&navigator.onLine===false){banner.hidden=false;banner.textContent='📡 오프라인 모드 · 기록은 기기에 안전하게 저장됩니다';}
    else{banner.hidden=true;banner.textContent='';}
  };
  window.addEventListener('offline',syncBanner);window.addEventListener('online',syncBanner);
  window.addEventListener('math-game-update-ready',()=>{updatePending=true;syncBanner();});
  syncBanner();
 }

 function compactHome(){
  const root=$('v2Setup'),card=$('startPanel').querySelector('.card');
  root.querySelector('.setupHeading').remove();
  root.querySelector('.setupGrid > small').remove();
  const quick=document.createElement('section');quick.id='quickStart';
  quick.setAttribute('aria-label','바로 시작');
  quick.innerHTML='<p class="quickPrompt">학년을 고르고 바로 모험을 시작해요!</p><p id="quickSummary"></p>';
  root.before(quick);quick.prepend($('grade').closest('label'));
  // Grade cards are a tap shortcut; the native select stays the keyboard and screen-reader control.
  const gradeLabel=$('grade').closest('label'),cards=document.createElement('div');
  gradeLabel.classList.add('srOnly');cards.id='gradeCards';cards.setAttribute('aria-hidden','true');
  cards.innerHTML=[...$('grade').options].map(o=>'<button type="button" tabindex="-1" data-grade="'+o.value+'"><small>스테이지 '+o.value+'</small><b><i>'+o.value+'</i>학년</b></button>').join('');
  cards.addEventListener('click',e=>{const card=e.target.closest('button');if(!card)return;$('grade').value=card.dataset.grade;$('grade').dispatchEvent(new Event('change',{bubbles:true}));refreshSelectLabels();});
  $('grade').addEventListener('change',refreshSelectLabels);gradeLabel.after(cards);refreshSelectLabels();
  const studentField=document.createElement('label');studentField.id='studentField';
  studentField.innerHTML='<span>내 번호</span><input id="studentNo" type="number" inputmode="numeric" min="1" max="99" placeholder="예: 12" autocomplete="off"><small>선생님께 기록을 낼 때 써요 · 이름은 쓰지 않아요</small>';
  const recentBox=document.createElement('div');recentBox.id='recentStudents';recentBox.className='recentStudents';recentBox.setAttribute('aria-hidden','true');
  const recentKey='math-survival-2.recent-students';
  const getRecentStudents=()=>{const set=new Set();try{const stored=JSON.parse(localStorage.getItem(recentKey)||'[]');if(Array.isArray(stored))for(const n of stored)if(Number.isInteger(n)&&n>=1&&n<=99)set.add(n);}catch{}for(const rec of [...store.data.records].reverse())if(Number.isInteger(rec.studentNo)&&rec.studentNo>=1&&rec.studentNo<=99)set.add(rec.studentNo);return [...set].slice(0,5);};
  const renderRecentStudents=()=>{const cur=readStudentNo(),list=getRecentStudents();recentBox.hidden=!list.length&&!cur;recentBox.innerHTML=list.map(n=>`<button type="button" tabindex="-1" class="recentStudentChip${cur===n?' on':''}" data-student-no="${n}">${n}번</button>`).join('')+(cur?'<button type="button" tabindex="-1" class="recentStudentChip clear" data-student-no="">비우기</button>':'');};
  const rememberStudent=no=>{if(!Number.isInteger(no)||no<1||no>99)return;try{const next=[no,...getRecentStudents().filter(x=>x!==no)].slice(0,5);localStorage.setItem(recentKey,JSON.stringify(next));}catch{}renderRecentStudents();};
  for(const ev of ['pointerdown','mousedown'])recentBox.addEventListener(ev,e=>{if(e.target.closest('[data-student-no]'))e.preventDefault();});
  recentBox.addEventListener('click',e=>{const btn=e.target.closest('[data-student-no]');if(!btn)return;$('studentNo').value=btn.dataset.studentNo;$('studentNo').dispatchEvent(new Event('change',{bubbles:true}));});
  cards.after(studentField,recentBox);
  try{const saved=JSON.parse(localStorage.getItem('math-survival-2.settings')||'{}');if(Number.isInteger(saved.studentNo)&&saved.studentNo>=1&&saved.studentNo<=99)$('studentNo').value=String(saved.studentNo);}catch{}
  $('studentNo').addEventListener('change',()=>{if($('studentNo').value&&!readStudentNo())$('studentNo').value='';const no=readStudentNo();if(no)rememberStudent(no);else renderRecentStudents();saveSettings();refreshContinue();renderMastery();});
  renderRecentStudents();
  const resume=document.createElement('div');resume.id='continueBox';resume.className='continueBox';resume.hidden=true;resume.innerHTML='<button type="button" id="continueBtn">▶ 이어하기</button><p id="continueInfo"></p>';quick.append(resume);
 for(const id of ['startBtn','startupStatus','repairStartup','configErrors','growthError'])quick.append($(id));
  const review=document.createElement('div');review.id='reviewContinueBox';review.className='continueBox';review.hidden=true;
  review.innerHTML='<button type="button" id="continueReviewBtn">▶ 오답 복습 이어하기</button><p id="reviewContinueInfo"></p>';quick.append(review);
  const settingsPanel=document.createElement('details');settingsPanel.id='homeSettings';
  settingsPanel.innerHTML='<summary>⚙️ 설정 바꾸기</summary>';root.before(settingsPanel);
  const sound=$('muteBtn'),audioVols=$('audioVolumes'),previews=$('equipmentPreviews'),combatRow=$('difficulty').closest('.row'),teacherSettings=$('teacherSettings'),playPolicy=root.querySelector('.playPolicy'),prefs=root.querySelector('.preferences');
  const collection=document.createElement('details');collection.id='homeCollection';
  collection.innerHTML='<summary>🌟 성장·수집</summary>';collection.append($('v3Home'));
  const teacher=$('teacherTools'),history=$('recordManager'),help=card.querySelector('.originalHelp');
  history.querySelector('summary').after($('historySummary'));

  // Group settings into Adventure / Math / Audio & Display inside #homeSettings.
  const advGroup=document.createElement('section');advGroup.className='settingsGroup';advGroup.innerHTML='<h3 class="settingsGroupTitle">🗺️ 모험 설정</h3>';
  const charChips=document.createElement('div');charChips.id='characterChips';charChips.className='charChipGrid';charChips.setAttribute('aria-label','캐릭터 빠른 선택');
  const advGrid=document.createElement('div');advGrid.className='setupGrid';
  for(const id of ['character','petSelect','startingWeapon','mode','duration']){
    const lbl=$(id)?.closest('label');if(lbl)advGrid.append(lbl);
  }
  advGroup.append(charChips,advGrid,combatRow);if(previews)advGroup.append(previews);

  const mathGroup=document.createElement('section');mathGroup.className='settingsGroup';mathGroup.innerHTML='<h3 class="settingsGroupTitle">📐 수학 설정</h3>';
  const presets=document.createElement('div');presets.id='studyPresets';presets.className='studyPresets';
  presets.innerHTML='<button type="button" data-preset="speed10">⏱️ 5분 스피드 10문항</button><button type="button" data-preset="weak15">🔁 약점 집중 15문항</button><button type="button" data-preset="boss3">👑 보스 3연전</button>';
  const mathGrid=document.createElement('div');mathGrid.className='setupGrid';
  for(const id of ['domain','unit','mathLevel','questionMode','autoLevel']){
    const lbl=$(id)?.closest('label');if(lbl)mathGrid.append(lbl);
  }
  const mixedBox=document.createElement('details');mixedBox.id='mixedUnitsBox';mixedBox.className='mixedUnitsBox';
  mixedBox.innerHTML='<summary>🧩 여러 단원 섞어 풀기 (2개 이상 체크)</summary><div id="mixedUnitList" class="mixedUnitList"></div>';
  mathGroup.append(presets,mathGrid,mixedBox);if(playPolicy)mathGroup.append(playPolicy);if(teacherSettings)mathGroup.append(teacherSettings);
  syncMixedUnits=()=>{
    const list=$('mixedUnitList');if(!list)return;
    const units=availableUnits({grade:Number($('grade').value),domain:'all',unit:'all'},curriculum);
    const valid=new Set(units.map(u=>u.id));
    for(const id of [...mixedSelected])if(!valid.has(id))mixedSelected.delete(id);
    list.innerHTML=units.map(u=>`<label class="mixedUnitChip"><input type="checkbox" value="${esc(u.id)}" ${mixedSelected.has(u.id)?'checked':''}>${esc(u.name)}</label>`).join('');
  };
  syncMixedUnits();
  mixedBox.addEventListener('change',e=>{
    const cb=e.target.closest('input[type="checkbox"]');if(!cb)return;
    if(cb.checked)mixedSelected.add(cb.value);else mixedSelected.delete(cb.value);
    summary();
  });
  presets.addEventListener('click',e=>{
    const btn=e.target.closest('[data-preset]');if(!btn)return;
    mixedSelected.clear();syncMixedUnits();
    const kind=btn.dataset.preset;
    if(kind==='speed10'){$('mode').value='explore';$('target').value='10';$('limit').value='300';$('domain').value='all';syncUnits();}
    else if(kind==='weak15'){$('mode').value='explore';$('target').value='15';$('limit').value='0';
      store.refresh();
      const weak=Object.entries(store.masteryFor(readStudentNo())).map(([id,m])=>({id,due:Object.values(m.reviews||{}).filter(rv=>!rv.resolved).length})).filter(x=>findUnitMeta(x.id)).sort((a,b)=>b.due-a.due)[0];
      if(weak){const meta=findUnitMeta(weak.id);$('grade').value=String(meta.grade);$('domain').value=meta.unit.domain;syncUnits();$('unit').value=meta.unit.id;}
    }else if(kind==='boss3'){$('mode').value='boss';$('questionMode').value='orbs';}
    $('mode').dispatchEvent(new Event('change',{bubbles:true}));validate();refreshSelectLabels();summary();
  });

  const audioGroup=document.createElement('section');audioGroup.className='settingsGroup';audioGroup.innerHTML='<h3 class="settingsGroupTitle">🔊 소리·화면 설정</h3>';
  sound.textContent=r.muted?'🔇 소리 꺼짐':'🔊 소리 켜짐';
  const bgmField=$('bgmStyleField');
  audioGroup.append(sound);if(audioVols)audioGroup.append(audioVols);if(bgmField){const bgmWrap=document.createElement('div');bgmWrap.className='setupGrid';bgmWrap.append(bgmField);audioGroup.append(bgmWrap);}if(prefs)audioGroup.append(prefs);

  root.replaceChildren(advGroup,mathGroup,audioGroup);
  settingsPanel.append(root);

  syncCharacterChips=()=>{
    const owned=r.v3.progress.data.characters,cur=$('character').value;
    charChips.innerHTML=Object.entries(CHARACTERS).map(([id,c])=>{
      const isOwned=owned.includes(id),active=id===cur,extra=NEW_CHARACTERS[id];
      const art=extra?`<img class="charChipImg" src="${portraitURL(id)}" alt="" loading="lazy" decoding="async">`:`<span class="charChipIcon" aria-hidden="true">${c.icon}</span>`;
      const meta=isOwned?(active?'선택됨':''):`🔒 ${extra?.unlock||''}G`;
      return `<button type="button" class="charChip${active?' on':''}${isOwned?'':' locked'}" data-char-chip="${id}" aria-pressed="${active}">${art}<span class="charChipName">${esc(c.name)}</span>${meta?`<small>${meta}</small>`:''}</button>`;
    }).join('');
  };
  charChips.addEventListener('click',e=>{
    const chip=e.target.closest('[data-char-chip]');if(!chip)return;
    const id=chip.dataset.charChip;
    if(r.v3.progress.data.characters.includes(id)){
      $('character').value=id;$('character').dispatchEvent(new Event('change',{bubbles:true}));syncCharacterChips();
    }else{
      const extras=$('homeExtras'),col=$('homeCollection'),unlockDet=col.querySelector('#v3Home details');
      if(extras)extras.open=true;if(col)col.open=true;if(unlockDet)unlockDet.open=true;
      const unlockBtn=col?.querySelector(`[data-unlock="${id}"]`);
      unlockBtn?.scrollIntoView({behavior:settings.reduced?'auto':'smooth',block:'nearest'});unlockBtn?.focus();
      r.showToast?.(`${CHARACTERS[id].name}은 성장·수집에서 골드로 열 수 있어요!`);
    }
  });
  $('character').addEventListener('change',syncCharacterChips);
  syncCharacterChips();

  const extras=document.createElement('details');extras.id='homeExtras';
  extras.innerHTML='<summary>📚 기록·성장·교사용</summary>';extras.append(collection,history,teacher);
  settingsPanel.after(help,extras);
  card.querySelector('.subtitle').textContent='움직이고, 정답을 찾고, 더 강해져요.';
  for(const paragraph of card.querySelectorAll(':scope > .small:not(.copyright)'))paragraph.remove();
  const summary=()=>{
   const mode=($('mode').selectedOptions[0]?.textContent||'').split(' · ')[0];
   const mixed=configFromUI().mixedUnits;
   const unit=Array.isArray(mixed)?`혼합 ${mixed.length}개 단원`:($('unit').selectedOptions[0]?.textContent||'');
   const charName=CHARACTERS[$('character').value]?.name||'';
   const mapName=r.mapSelect.selectedOptions[0]?.textContent||'';
   $('quickSummary').textContent=[mode,unit,charName,mapName].filter(Boolean).join(' · ');
  };
  $('startPanel').addEventListener('change',summary);summary();
  if(new URL(location.href).searchParams.has('task')){
   const message=document.createElement('p');message.className='assignmentSummary';
   message.textContent=$('taskStatus').textContent||'공유 과제';quick.prepend(message);
  }
  if(assignment){
   for(const el of [gradeLabel,cards,quick.querySelector('.quickPrompt'),$('quickSummary'),mathGroup,advGroup])el.hidden=true;
   const home=document.createElement('a'),url=new URL(location.href);
   url.searchParams.delete('task');
   home.className='assignmentHome';home.href=url;home.textContent='일반 모험으로';
   quick.append(home);
  }
 }

 function findUnitMeta(unitId){for(const g of curriculum.grades){const found=g.units.find(x=>x.id===unitId);if(found)return {grade:g.grade,unit:found};}return null;}
 function launchUnitPractice(unitId){const meta=findUnitMeta(unitId);if(!meta)return false;mixedSelected.clear();syncMixedUnits();$('grade').value=String(meta.grade);$('domain').value=meta.unit.domain;syncUnits();$('unit').value=meta.unit.id;syncLevels();$('mode').value='explore';$('mode').dispatchEvent(new Event('change',{bubbles:true}));validate();refreshSelectLabels();r.startNewRun(assignment?configFromUI():undefined);return true;}
 function launchReview(plan,wrongUnit,source){
  const units=new Set(plan.map(q=>q.unit)),meta=findUnitMeta(plan[0]?.unit||wrongUnit);
  const unit=units.size>1?null:meta?.unit;
  if(!plan.length&&!unit)return;
  const level=plan[0]?.level??(unit.supportedLevels.includes(source.level)?source.level:unit.supportedLevels[0]);
  const base=configFromUI();
  delete base.mixedUnits;
  r.startNewRun({...base,grade:plan.length?source.grade:meta.grade,domain:unit?.domain||'all',unit:unit?.id||'all',
   level,mode:'explore',gameMode:'explore',limit:0,target:plan.length||5,questionMode:'orbs',
   assignmentId:source.assignmentId??assignment?.assignmentId,reviewRun:true,...(plan.length?{reviewPlan:plan}:{})});
 }
 function renderMastery(){const box=$('masteryDashboard');if(!box)return;const no=readStudentNo(),entries=Object.entries(store.masteryFor(no)).filter(([id])=>findUnitMeta(id));
  const records=store.data.records.filter(row=>(row.studentNo??null)===no);
  const streak=computeStreak(records);
  const trendSvg=renderTrendSVG(records);
  const overallMis=analyzeMisconceptions(records.flatMap(rec=>rec.answers||[]),3);
  const trendHtml=records.length?`<div id="learningTrend" class="learningTrend"><div class="streakHead"><span class="streakBadge">🔥 ${streak.currentStreak}일 연속 학습</span><small>최장 ${streak.bestStreak}일 · 누적 ${streak.totalDays}일</small></div><div class="streakStrip">${streak.last7.map(d=>`<span class="streakDay${d.active?' on':''}">${d.label}</span>`).join('')}</div>${trendSvg}${overallMis.length?'<div class="misconceptionBox"><strong>🔍 최근 누적 실수 패턴</strong>'+renderMisconceptionRows(overallMis)+'</div>':''}</div>`:'';
  if(!entries.length&&!records.length){box.innerHTML='<p class="masteryEmpty">아직 단원별 숙련도 기록이 없어요. 문제를 풀면 자동 난이도와 복습 대기가 쌓여요.</p>';return;}
  const items=entries.map(([id,m])=>{const meta=findUnitMeta(id);const dueCount=Object.values(m.reviews||{}).filter(rv=>!rv.resolved).length;return {id,grade:meta.grade,name:meta.unit.name,level:m.level||1,dueCount};}).sort((a,b)=>b.dueCount-a.dueCount||a.grade-b.grade);
  box.innerHTML=trendHtml+(items.length?'<h3>📊 단원별 숙련도·약점 복습</h3><div class="masteryGrid">'+items.map(it=>'<div class="masteryCard"><div><strong>'+it.grade+'학년 · '+esc(it.name)+'</strong><small>현재 '+it.level+'단계'+(it.dueCount?' · 복습 대기 '+it.dueCount+'문항':' · 복습 완료')+'</small></div><button type="button" class="practiceUnitBtn" data-practice-unit="'+esc(it.id)+'">'+(it.dueCount?'🔁 복습하기':'▶ 연습하기')+'</button></div>').join('')+'</div>':'');
 }
 function history(){if(!s.running)mastery=createMastery(store.masteryFor(readStudentNo()));const {records:rows,quarantine}=store.data,last=rows.at(-1);$('historySummary').textContent='저장된 모험 '+rows.length+'회'+(last?' · 최근 정답률 '+(last.accuracy==null?'응답 없음':last.accuracy+'%'):'')+' · '+(store.error||'실명 없이 이 브라우저에 저장됩니다.')+(quarantine.length?' · 손상 기록 '+quarantine.length+'개를 격리했습니다.':'');renderMastery();if($('historyList'))renderHistory();}
 let historyCount=10,pendingRestore=null,pendingDelete=[],deleteEverything=false;
 function renderHistory(){const list=$('historyList'),checked=new Set([...list.querySelectorAll('input:checked')].map(el=>el.value)),rows=store.data.records;list.innerHTML=rows.slice(-historyCount).reverse().map(x=>'<label class="historyRow"><input type="checkbox" value="'+esc(x.sessionId)+'"'+(checked.has(x.sessionId)?' checked':'')+'>'+esc(x.date.slice(0,16))+' · '+(x.studentNo?esc(x.studentNo)+'번 · ':'')+esc(x.config.grade)+'학년 · '+esc(({complete:'목표 달성',defeat:'모험 종료',quit:'직접 종료',interrupted:'중간에 나옴','time-limit':'시간 종료',checkpoint:'진행 중',legacy:'이전 기록'})[x.outcome]||'이전 기록')+' · '+(x.accuracy==null?'응답 없음':x.accuracy+'%')+'</label>').join('');$('moreHistory').hidden=historyCount>=rows.length;}
 function downloadText(text,name){const url=URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function mountHistory(){renderHistory();$('masteryDashboard')?.addEventListener('click',e=>{const btn=e.target.closest('[data-practice-unit]');if(btn)launchUnitPractice(btn.dataset.practiceUnit);});$('moreHistory').onclick=()=>{historyCount+=10;renderHistory();};$('backupAll').onclick=()=>{const no=readStudentNo();downloadText(store.backup(),'math-survival-기록-'+(no?no+'번-':'')+new Date().toISOString().slice(0,10)+'.json');};$('restoreFile').onchange=async e=>{pendingRestore=null;$('applyRestore').hidden=true;try{const file=e.target.files[0];if(!file)return;if(file.size>10*1024*1024)throw Error('10MB 이하의 학습 기록 파일을 선택해 주세요.');pendingRestore=store.preview(await file.text());$('backupPreview').textContent='불러올 내용: 새 기록 '+pendingRestore.added+'개 · 이미 있는 기록 '+pendingRestore.duplicates+'개 · 복습 정보 포함. ‘확인한 학습 기록 추가하기’를 눌러야 저장됩니다.';$('applyRestore').hidden=false;}catch(err){$('backupPreview').textContent=err instanceof SyntaxError?'학습 기록 파일을 읽을 수 없어요. ‘모든 학습 기록 저장’으로 받은 파일을 선택해 주세요.':err.message;}};
  $('applyRestore').onclick=()=>{if(!pendingRestore)return;const ok=store.restore(pendingRestore);pendingRestore=null;$('applyRestore').hidden=true;$('backupPreview').textContent=ok?'학습 기록을 불러왔습니다.':store.error;history();};
  const ask=(ids,all=false)=>{pendingDelete=ids;deleteEverything=all;$('deleteConfirm').hidden=!all&&!ids.length;};$('deleteAll').onclick=()=>ask(store.data.records.map(x=>x.sessionId),true);$('deleteSelected').onclick=()=>ask([...$('historyList').querySelectorAll('input:checked')].map(x=>x.value));$('cancelDelete').onclick=()=>{$('deleteConfirm').hidden=true;};$('confirmDelete').onclick=()=>{const ok=store.remove(pendingDelete,deleteEverything);$('deleteConfirm').hidden=true;$('backupPreview').textContent=ok?'기록을 삭제했습니다.':store.error;history();};
 }
 function start(resume,override,replaceSession=null){playUI.close();popupResponse.reset();config=resume?structuredClone(resume.v2.config):override||assignmentConfig()||configFromUI();student=resume?resume.v2.student:readStudentNo();recentTexts=[];answers=[];reviewTick=0;result=null;started=r.gameNow();sessionId=crypto.randomUUID();finished=false;lastHud=-Infinity;s.explanationPending=false;
  r.v3.progress.refresh();store.refresh();mastery=createMastery(store.masteryFor(student));
  expectedSave=resume?.v2.sessionId??replaceSession;
  lastLearningCount=-1;
  s.kills=0;s.mode=config.mode;s.character=config.character;s.winTime=config.mode==='explore'&&config.limit>0?config.limit:Infinity;combat.reset();s.newWeapons[config.weapon]=1;
  if(!resume){const c=CHARACTERS[config.character];s.hp=s.maxHp=c.hp;r.player.speed=c.speed;s.attackPower=c.attack;s.fireRate=c.rate;if(config.character==='guardian')s.shield=2;r.v3.start(config);}else{r.v3.ui.reset();r.v3.math.start(config);}
  $('explanation').textContent='';$('continueQuestion').hidden=true;$('answerAccess').replaceChildren();$('pauseBtn').textContent='☰';$('pauseBtn').setAttribute('aria-pressed','false');$('assistLabel').hidden=true;saveSettings();r.setMuted(r.muted);r.syncCanvasViewport();r.updateCamera();
  if(resume)restore(resume);else{if(config.mode==='boss'){s.currentMapKey=r.mapSelect.value;r.spawnBoss();}r.spawnQuiz();r.updateMissionUI();}
  lastAutosave=r.gameNow();saveRun();
 }
 function saveRun(){
  if(!s.running||finished||s.hp<=0)return false;
  let saved=false;
  try{
   if(checkpoint())saved=saves.put(runSaveSlot(),captureRun(r,{config,student,answers,sessionId,started,shown,reviewTick,recentTexts,response:popupResponse.save()}),expectedSave);
  }catch{}
  if(saved){
   if(expectedSave&&expectedSave!==sessionId)store.closeCheckpoint(expectedSave);
   expectedSave=sessionId;
  }
  const status=$('runSaveStatus');
  if(status){status.hidden=saved;status.textContent=saved?'':'이 모험을 저장하지 못했어요. 저장 공간이나 다른 탭을 확인해 주세요.';}
  return saved;
 }
 function restore(save){
  ({answers,sessionId,started,reviewTick,recentTexts}=structuredClone(save.v2));recentTexts??=[];applyRun(r,structuredClone(save));r.v3.math.ledger.ids=new Set(answers.map(a=>a.instanceId));
  if(save.detailVersion===2){
   const active=!!s.quizActive,popup=!!s.mathPopup,pending=!!s.explanationPending,hints={hintUsed:s.problem?.hintUsed,hintStep:s.problem?.hintStep};
   if(active||popup){present(s.problem);Object.assign(s.problem,hints);r.questionText.textContent=s.problem.text;r.questionBox.style.display=active?'block':'none';}
   s.quizActive=active;s.explanationPending=pending;shown=save.v2.shown;popupResponse.restore(save.v2.response,!document.hidden&&windowActive);
   $('explanation').textContent=save.learning.explanation;$('explanation').dataset.result=save.learning.result;
   if(popup){
    $('popupExplain').textContent=save.learning.popupExplain;
    if(pending){$('popupExplain').dataset.result=save.learning.result;r.v3.math.afterAnswer();}
   }
   if(!active)$('answerAccess').replaceChildren();
   if(pending&&!popup){s.paused=true;$('continueQuestion').hidden=false;$('continueQuestion').focus();}
  }else r.spawnQuiz();
  if(s.levelUpQueue>0&&!s.mathPopup&&config.mode!=='explore')r.openLevelUpPanel(s.upgradeTitles);
  playUI.sync();r.syncCanvasViewport();r.updateCamera();reposition();r.updateWeaponInfo();r.updateMissionUI();r.showToast('저장한 모험을 이어서 시작해요!');
 }
 const runSaveSlot=()=>slotFor(student,config.assignmentId,config.reviewRun);
 const homeSaveSlot=(next=assignment)=>slotFor(readStudentNo(),next?.assignmentId,next?.reviewRun);
 function pendingSave(next=assignment){const save=saves.get(homeSaveSlot(next));if(!save)return null;r.v3.progress.refresh();store.refresh();const cfg=save.v2?.config;
  if(!cfg||(cfg.assignmentId??null)!==(next?.assignmentId??null)||(cfg.reviewRun===true)!==(next?.reviewRun===true)||validateConfig(cfg,curriculum).length||!r.v3.progress.data.characters.includes(cfg.character)||!r.v3.progress.data.pets.includes(cfg.pet)||!r.MAPS[save.state.currentMapKey]||!WEAPON_CATALOG[cfg.weapon]||save.items.some(item=>!Object.hasOwn(r.itemTypes,item.type))||!canResume(save,store.data,r.v3.progress.data))return null;
  return save;
 }
 function pendingReviewSave(){return pendingSave({assignmentId:assignment?.assignmentId,reviewRun:true});}
 function refreshContinue(){
  const box=$('continueBox');if(!box)return;
  const save=pendingSave(),review=pendingReviewSave(),start=$('startBtn');
  box.hidden=!save;start.classList.toggle('with-saved-run',!!save);
  const startLabel=assignment?(save?'과제 다시 시작':'▶ 과제 시작'):(save?'새 모험 시작':'▶ 모험 시작');
  if(start.textContent!==startLabel)start.textContent=startLabel;
  const continueButton=$('continueBtn'),continueLabel=assignment?'▶ 과제 이어하기':'▶ 이어하기';
  if(continueButton.textContent!==continueLabel)continueButton.textContent=continueLabel;
  $('reviewContinueBox').hidden=!review;
  if(review)$('reviewContinueInfo').textContent=[review.v2.student?studentTag(review.v2.student):'',review.v2.config.grade+'학년',review.v2.answers.length+'/'+review.v2.config.target+'문항'].filter(Boolean).join(' · ');
  if(!save)return;
  const d=describe(save),mode=assignment?'과제':save.v2.config.reviewPlan?'틀린 유형 연습':$('mode').querySelector('option[value="'+save.v2.config.gameMode+'"]')?.textContent.split(' · ')[0]||'',charName=CHARACTERS[d.character]?.name||'',mapName=r.MAPS[d.map]?.name||'';
  $('continueInfo').textContent=[save.v2.student?save.v2.student+'번':'',d.grade,mode,charName,mapName,d.level,'체력 '+d.hp,d.time+' 진행',d.saved?d.saved+' 저장':''].filter(Boolean).join(' · ');
 }
 // Leave for the main menu but keep the run to continue later. The learning record so far is kept as well.
 function suspend(){if(!s.running||finished||!saveRun())return false;cancelSpeech();playUI.close();r.v3.math.hide();r.v3.content.closeShop();clearInput();finished=true;$('answerAccess').replaceChildren();$('continueQuestion').hidden=true;$('bossHUD').hidden=true;if(answers.length)store.save(snapshot('interrupted','저장하고 나가기'));else store.discardCheckpoint(sessionId);history();return true;}
 function makeProblem(){
  const planned=config.reviewPlan?.[answers.length];
  if(planned){const problem=generateProblem({...config,...planned,reviewVariant:true},curriculum);problem.review=true;problem.reviewKey=planned.reviewKey;return problem;}
  let units=availableUnits(config,curriculum);
  if(Array.isArray(config.mixedUnits)&&config.mixedUnits.length>=2){const pool=curriculum.grades.flatMap(g=>g.units).filter(u=>config.mixedUnits.includes(u.id));if(pool.length)units=pool;}
  reviewTick++;
  const rev=reviewTick%3===0?pickDueReview(units,mastery):null;
  const u=rev?units.find(unit=>unit.id===rev.unit):units[Math.floor(Math.random()*units.length)];
  const level=rev?rev.level:mastery.level(u.id,config.level,config.auto,u.supportedLevels);let p;
  const freshReview=()=>rev&&p.conceptId!==rev.lastConcept&&!rev.successConcepts.includes(p.conceptId)&&p.operands.join(':')!==rev.operands.join(':');
  for(let tries=0;tries<60;tries++){p=generateProblem({...config,unit:u.id,level,...(config.gameMode==='daily'?{seed:(s.dailySeed+reviewTick+tries*101)>>>0}: {})},curriculum);const fresh=config.gameMode==='daily'||tries>=20||!recentTexts.includes(p.text);if(fresh&&(!rev||freshReview()))break;}
  // Avoid showing the same question again within the last few questions.
  recentTexts.push(p.text);if(recentTexts.length>6)recentTexts.shift();
  if(freshReview()){p.review=true;p.reviewKey=rev.key;if(p.options.indexOf(p.answer)===rev.lastAnswerIndex){p.options.push(p.options.shift());p.optionMisconceptions.push(p.optionMisconceptions.shift());}}else p.review=false;return p;
 }
 // Flag each new question with a badge and a brief highlight, and announce it to screen readers.
 let cueTimer=0;
 function cueQuestion(problem){const box=$('questionBox');if(!$('newQuestionBadge'))box.insertAdjacentHTML('afterbegin','<span id="newQuestionBadge" aria-hidden="true">📢 새 문제!</span><span id="questionAnnounce" class="srOnly" aria-live="polite"></span>');box.classList.remove('newQuestion');void box.offsetWidth;box.classList.add('newQuestion');$('questionAnnounce').textContent='새 문제! '+problem.text;clearTimeout(cueTimer);cueTimer=setTimeout(()=>box.classList.remove('newQuestion'),4000);}
 function present(problem){cancelSpeech();r.v3.math.present(problem);cueQuestion(problem);renderQuestionVisual(problem,$('questionVisual'));if(settings.autoRead)speak(problem.text,settings.speechRate);shown=r.gameNow();popupResponse.start(!document.hidden&&windowActive);problem.hintUsed=false;$('explanation').textContent='';$('continueQuestion').hidden=true;$('answerAccess').innerHTML=problem.options.map((value,i)=>'<button '+(config.mode!=='explore'&&!$('answerAssist').checked?'disabled ':'')+'data-index="'+i+'" aria-label="'+esc(value)+' '+(config.mode==='explore'?'답하기':'구슬로 이동')+'">'+(i+1)+'. '+esc(value)+'</button>').join('');}
 function vibrate(pattern){if(settings.haptic&&!settings.reduced&&typeof navigator!=='undefined'&&navigator.vibrate)try{navigator.vibrate(pattern);}catch{}}
 function record(orb){cancelSpeech();const problem=s.problem,now=r.gameNow();if(answers.some(a=>a.instanceId===problem.instanceId))return false;if(!r.v3.math.award(problem,!!orb.correct))return false;vibrate(orb.correct?[18]:[35,30,35]);const popupMs=popupResponse.stop();const chosenIdx=problem.options.indexOf(String(orb.value));const mis=!orb.correct&&chosenIdx>=0?problem.optionMisconceptions?.[chosenIdx]||null:null;const row={...problem,problem:structuredClone(problem),selected:String(orb.value),misconception:mis,correct:!!orb.correct,elapsed:Math.round((now-started)/1000),responseMs:Math.round(s.mathPopup?popupMs:now-shown),hintUsed:!!problem.hintUsed||now<s.hintUntil,date:new Date().toISOString()};answers.push(row);const u=availableUnits({...config,unit:row.unit},curriculum)[0];mastery.record(row,config.auto,u.supportedLevels);
  $('answerAccess').replaceChildren();$('explanation').dataset.result=orb.correct?'correct':'wrong';$('explanation').textContent=(orb.correct?'✅ 정답! '+problem.text+' → '+problem.answer+'. ':'💡 문제: '+problem.text+' · 내 답 '+orb.value+' → 정답 '+problem.answer+'. ')+problem.explanationSteps.join(' ');s.lastQuiz=now;
 }
 function orbPositions(){const top=r.viewport.top||0,viewHeight=Math.max(80,r.canvas.height-top-(document.body.classList.contains('mobile-play')?$('touchControls').offsetHeight+20+Number.parseFloat(getComputedStyle($('playfield')).getPropertyValue('--control-lift')||0):0));const radius=Math.min(38,viewHeight/5),padY=radius+4,padX=Math.max(radius+4,46),rows=viewHeight<150?2:3,points=[],canvasBox=game.getBoundingClientRect(),label=r.areaLabelBox||{y:r.canvas.width<600?68:12,w:268},labelY=label.y;
  // Orbs over a rock or pond are a last resort (covered 3), since they could not be reached.
  // Keep orbs clear of the minimap, its controls, the area label and the mobile thumb zones.
  const keepClear=[$('mapToggle').getBoundingClientRect(),{left:canvasBox.left,right:canvasBox.left+label.w+12,top:canvasBox.top+labelY-4,bottom:canvasBox.top+labelY+38}];const mobile=document.body.classList.contains('mobile-play');if(mobile)for(const id of ['joystickZone','dashBtn']){const b=$(id).getBoundingClientRect();if(b.width)keepClear.push({left:b.left-24,right:b.right+24,top:b.top-70,bottom:b.bottom});}const m=r.miniMapRect(),miniBox=m&&{left:canvasBox.left+m.x,right:canvasBox.left+m.x+m.w,top:canvasBox.top+m.y-(mobile?0:18),bottom:canvasBox.top+m.y+m.h+(mobile?18:0)};
  const left=s.cameraX+padX,right=s.cameraX+r.canvas.width-padX,upper=s.cameraY+top+padY,lower=s.cameraY+top+viewHeight-padY;
  for(let y=0;y<rows;y++)for(let x=0;x<6;x++){
   let point={x:left+(right-left)*x/5,y:upper+(lower-upper)*y/(rows-1)};
   let blocked=r.v3.world.blocked(point.x,point.y,radius+8);
   if(blocked){
    const fix={...point,r:radius+8};r.v3.world.constrain(fix);
    if(fix.x>=left&&fix.x<=right&&fix.y>=upper&&fix.y<=lower&&!r.v3.world.blocked(fix.x,fix.y,radius+8)){point={x:fix.x,y:fix.y};blocked=false;}
   }
   if(r.distance(point,r.player)<=radius+r.player.r+16)continue;
   const px=point.x-s.cameraX+canvasBox.left,py=point.y-s.cameraY+canvasBox.top;
   const hits=box=>px+radius>box.left&&px-radius<box.right&&py+radius>box.top&&py-radius<box.bottom;
   const covered=hits(keepClear[0])||miniBox&&hits(miniBox)?2:keepClear.slice(1).some(hits)?1:0;
   points.push({point,covered:blocked?3:covered});
  }
  points.sort((a,b)=>a.covered-b.covered||r.distance(b.point,r.player)-r.distance(a.point,r.player));const chosen=[];for(const {point} of points){if(chosen.every(p=>r.distance(p,point)>radius*2+5))chosen.push(point);if(chosen.length===4)break;}return chosen.map(point=>({...point,r:radius}));}
 function reposition(){if(!s.quizActive)return;const points=orbPositions();r.answerOrbs.forEach((o,i)=>Object.assign(o,points[i]));}
 function snapshot(outcome,reason){return {...summarize(s,answers,config),...(student?{studentNo:student}:{}),sessionId,appVersion:APP_VERSION,curriculumVersion:curriculum.curriculumVersion,generatorVersion:GENERATOR_VERSION,outcome,resultReason:reason,actualLevels:Object.fromEntries([...new Set(answers.map(x=>x.unit))].map(id=>[id,[...new Set(answers.filter(x=>x.unit===id).map(x=>x.level))]]))};}
 function checkpoint(){
  if(!answers.length)return true;
  if(lastLearningCount===answers.length)return true;
  if(!store.checkpoint(snapshot('checkpoint','응답마다 저장')))return false;
  lastLearningCount=answers.length;
  mastery=createMastery(store.masteryFor(student));
  return true;
 }
 function exploreProgress(){
  if(config.mode!=='explore')return '';
  const remaining=Number.isFinite(s.winTime)?'남은 시간 '+Math.max(0,Math.ceil(s.winTime-s.time-1e-9))+'초':'시간 무제한';
  return '🧭 '+(config.reviewRun||config.reviewPlan?'복습 ':'탐험 ')+answers.length+'/'+config.target+'문항 · '+remaining;
 }
 function continueExplore(){
  if(!s.running||!s.explanationPending||config.mode!=='explore')return;
  s.explanationPending=false;s.paused=false;$('continueQuestion').hidden=true;
  if(answers.length>=config.target)r.endGame(true);else r.spawnQuiz();
 }
 function autosave(now){if(now-lastAutosave>5000){lastAutosave=now;queueMicrotask(saveRun);}}
 function tickTimedStudy(dt){
  if(!s.mathPopup||!s.quizActive||s.explanationPending||config.mode!=='explore'||!Number.isFinite(s.winTime)||document.hidden||!windowActive||playUI.isOpen||$('rotateGuard')?.open)return;
  // Homework counts visible thinking time while the field stays paused.
  r.clock+=dt;s.time=Math.min(s.winTime,s.time+dt/1000);
  r.updateMissionUI();
  if(s.time>=s.winTime-1e-9){s.time=s.winTime;r.endGame(true);}
  else autosave(r.gameNow());
 }
 function tick(dt,now){r.v3.tick(dt,now);autosave(now);combat.tick(now);if(s.quizActive&&now<s.hintUntil)s.problem.hintUsed=true;
  if(config.mode==='boss'&&!r.enemies.some(e=>e.boss)){if(s.bossKills>=3){const crown=r.items.find(i=>i.type==='bossTreasure');if(!crown||now-crown.born>10000){r.endGame(true);return;}}else{const order=['forest','desert','library','ocean','clockwork','sky'],key=order[(order.indexOf(r.mapSelect.value)+s.bossKills)%order.length];s.currentMapKey=key;s.map=r.MAPS[key];s.worldW=s.map.worldW;s.worldH=s.map.worldH;r.makeDecorations();r.spawnBoss();}}
  if(now-lastHud<200)return;lastHud=now;playUI.sync();$('skillBtn').disabled=now<s.skillReady;$('skillBtn').textContent=now<s.skillReady?'스킬 '+Math.ceil((s.skillReady-now)/1000)+'초':'특수 스킬 E';
  const boss=r.enemies.find(e=>e.boss),el=$('bossHUD');el.hidden=!boss;if(boss){const shieldTag=boss.mathShield>0?(r.canvas.width<420?' · 🛡️×'+boss.mathShield:' · 🛡️×'+boss.mathShield+' (정답으로 해제)'):'';el.textContent=boss.name+' · P'+(boss.phase||1)+'/3 · '+Math.max(0,Math.ceil(boss.hp))+' / '+Math.ceil(boss.maxHp)+shieldTag;el.dataset.shielded=boss.mathShield>0?'1':'0';el.style.setProperty('--boss-health',(Math.max(0,boss.hp)/boss.maxHp*100)+'%');}else delete el.dataset.shielded;
  if(config.mode==='explore')r.updateMissionUI();r.updateWeaponInfo();r.weaponInfo.textContent+=' · '+Object.entries(s.newWeapons).filter(([,lvl])=>lvl).map(([key,lvl])=>(s.evolved[key]?WEAPON_CATALOG[key].evolution:WEAPON_CATALOG[key].name)+' Lv.'+lvl).join(' / ');
 }
 function draw(now){combat.draw(now);r.v3.draw(now);}
 function clearInput(){input?.clear();}
 function pause(){
  if(!s.running||s.merchantOpen)return;
  if(s.mathPopup){
   if(config.mode!=='explore')return;
   if(playUI.isOpen){playUI.close();syncResponseVisibility();}
   else{cancelSpeech();playUI.pauseChanged();syncResponseVisibility();saveRun();}
   return;
  }
  if(s.levelUpPending||s.explanationPending){if(playUI.isOpen)playUI.close();else playUI.pauseChanged();return;}
  if(s.paused&&!playUI.isOpen){playUI.pauseChanged();return;}
  s.paused=!s.paused;if(s.paused){cancelSpeech();clearInput();saveRun();}
  playUI.pauseChanged();$('pauseBtn').textContent='☰';$('pauseBtn').setAttribute('aria-pressed',String(s.paused));
 }
 function finish(won,quit,outcomeOverride){if(finished)return;finished=true;cancelSpeech();saves.remove(runSaveSlot(),sessionId);playUI.close();r.v3.math.hide();clearInput();$('answerAccess').replaceChildren();$('continueQuestion').hidden=true;$('bossHUD').hidden=true;
  const outcome=outcomeOverride||(quit?'quit':s.hp<=0?'defeat':config.mode==='explore'&&answers.length<config.target||config.mode==='boss'&&s.bossKills<3?'time-limit':won?'complete':'defeat');
  const reviewing=config.reviewRun||config.reviewPlan;
  const titles={interrupted:'메뉴로 이동 · 기록 저장',quit:'게임 종료',defeat:'전투 종료', 'time-limit':'제한 시간 종료',complete:reviewing?'틀린 유형 연습 완료':config.mode==='explore'?'목표 문항 완료':config.mode==='boss'?'보스 3연전 완료':'생존 완료'};
  r.v3.finish(outcome);result=snapshot(outcome,titles[outcome]);const saved=store.save(result);history();$('resultTitle').textContent=titles[outcome];$('resultText').textContent=(student?studentTag(student)+' · ':'')+(config.mode==='explore'?(reviewing?'오답 연습 ':'수학 탐험 ')+answers.length+'/'+config.target+'문항 · 정답률 '+(result.accuracy==null?'응답 없음':result.accuracy+'%'):config.mode==='boss'?'보스 챌린지 '+s.bossKills+'/3 처치':s.map.name+' · '+result.survivalSeconds+'초 생존');
  const settle=r.v3.progress.lastSettlement;
  const rewardHtml=(settle&&settle.runId===r.v3.runId&&(settle.totalGold>0||settle.newlyUnlocked.length))?'<div class="rewardBanner"><div>🪙 이번 모험 획득 골드 +'+settle.totalGold+'G'+(settle.achievementGold?' (업적 보너스 +'+settle.achievementGold+'G 포함)':'')+'</div>'+(settle.newlyUnlocked.length?'<div class="rewardBadges">'+settle.newlyUnlocked.map(a=>'<span class="achBadge">🏆 '+esc(a.name)+' (+'+a.reward+'G)</span>').join('')+'</div>':'')+'</div>':'';
  $('exportCSV').disabled=!result.reviewProblems.length;
  $('exportTableHelp').textContent=result.reviewProblems.length?'위에 나온 틀린 문제·내 답·정답·해설을 엑셀에서 볼 수 있는 파일로 저장해요.':'틀린 문제가 없어 저장할 해설이 없어요.';
  const unitName=id=>curriculum.grades.flatMap(g=>g.units).find(x=>x.id===id)?.name||id;
  const unitBars=Object.entries(result.units).map(([id,u])=>{const pct=u.total?Math.round(100*u.correct/u.total):0;return '<div class="domainResult"><span>'+esc(unitName(id))+' · '+u.correct+'/'+u.total+' ('+pct+'%)</span><progress value="'+u.correct+'" max="'+u.total+'"></progress></div>';}).join('');
  let topWrongUnit=null,topWrongCount=0;
  for(const w of result.reviewProblems){const c=(result.units[w.unit]?.total||0)-(result.units[w.unit]?.correct||0);if(c>=topWrongCount){topWrongCount=c;topWrongUnit=w.unit;}}
  const plan=makeReviewPlan(result,curriculum),reviewSource=config;
  const retryBtn=topWrongUnit?'<button type="button" id="retryWrongBtn" class="retryWrongBtn">🔁 '+(plan.length?'틀린 유형 '+plan.length+'문제 다시 풀기':esc(unitName(topWrongUnit))+' 다시 연습하기')+'</button>':'';
  const misList=analyzeMisconceptions(answers,3);
  const misHtml=misList.length?'<div class="misconceptionBox"><h3>🔍 자주 하는 실수 진단</h3>'+renderMisconceptionRows(misList)+'</div>':'';
  $('learningReport').innerHTML='<h2>이번 모험의 수학 기록</h2>'+rewardHtml+'<p>처음 본 문제 '+(result.newAccuracy==null?'없음':result.newAccuracy+'% 맞힘')+' · 다시 푼 문제 '+(result.reviewAccuracy==null?'없음':result.reviewAccuracy+'% 맞힘')+' · 힌트 '+result.hintCount+'번</p><h3>단원별로 맞힌 문제</h3>'+unitBars+retryBtn+misHtml+(result.reviewProblems.length?'<h3>틀린 문제 다시 보기</h3>':'')+result.reviewProblems.map(w=>'<div class="reviewRow"><strong>'+esc(w.text)+'</strong><p>내 답 '+esc(w.selected)+' → 정답 '+esc(w.answer)+'</p><small>'+esc(w.explain)+'</small></div>').join('')+(answers.length===0?'<p>이번에는 푼 문제가 없어요. 다음에는 정답 구슬을 찾아가 봐요!</p>':result.wrong===0?'<p>🎉 이번에 푼 문제를 모두 맞혔어요!</p>':'')+'<p role="status">'+(saved?'이 브라우저에 기록을 저장했습니다.':esc(store.error)+(result.reviewProblems.length?' 틀린 문제와 해설은 아래 버튼으로 저장할 수 있어요.':''))+'</p>';
  const retryEl=$('retryWrongBtn');
  if(retryEl&&topWrongUnit){
   retryEl.onclick=()=>launchReview(plan,topWrongUnit,reviewSource);
  }
 }
 function interrupt(){cancelSpeech();playUI.close();r.v3.math.hide();if(answers.length)finish(false,false,'interrupted');else{finished=true;saves.remove(runSaveSlot(),sessionId);r.v3.finish('interrupted');clearInput();store.discardCheckpoint(sessionId);}}
 function afterAnswer(){
  queueMicrotask(saveRun);playUI.sync();r.v3.modes.answer();checkpoint();
  if(config.mode==='explore')r.updateMissionUI();
  if(r.v3.math.afterAnswer())return;
  if(s.hp<=0){r.endGame(false);return;}
  if(config.mode==='explore'){s.explanationPending=true;s.paused=true;clearInput();$('continueQuestion').hidden=false;$('continueQuestion').focus();}
 }
 return {settings,playUI,mount,start,validate,saveRun,suspend,pendingSave,pendingReviewSave,refreshContinue,assignmentConfig,savedSession:(next)=>saves.get(homeSaveSlot(next))?.v2.sessionId??null,persistSound:saveSettings,vibrate,setInput(x){input=x;},clearInput,makeProblem,present,record,orbPositions,reposition,tick,tickTimedStudy,exploreProgress,continueExplore,draw,pause,finish,interrupt,afterAnswer,syncCharacterChips:()=>syncCharacterChips(),upgrades:()=>[...r.v3.weapons.filterLegacy(combat.upgrades()),...r.v3.weapons.upgrades()],isCorrect:equivalent,combat,get quizInterval(){return 30000;},get config(){return config;},get answers(){return answers;},get result(){return result;},get store(){return store;},get mastery(){return mastery;}};
}
