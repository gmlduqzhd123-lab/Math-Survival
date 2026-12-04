import {createControlLayout} from './control-layout.js';
import {MAP_MARKERS,distanceText} from './v3/world.js';
const $=id=>document.getElementById(id);
// UI preferences never replace learning or progression records.
export function createPlayUI(r){
 const controls=createControlLayout(r);
 let dialog,mapButton,mapGeometry='',focusedAnswer=null,prefs={autoSkill:true,answers:'orbs',map:true,mapChosen:false,fullscreen:!navigator.webdriver,landscapeOnly:!navigator.webdriver};
 // Automated browsers start windowed so regression suites can still resize the viewport mid-game.
 try{const saved=JSON.parse(localStorage.getItem('math-survival.ui.v1')||'null');if(saved){prefs.autoSkill=saved.autoSkill!==false;prefs.answers=saved.answers==='buttons'?'buttons':'orbs';// The minimap starts shown; only a choice made with the 🗺 button since then turns it off.
 prefs.mapChosen=saved.mapChosen===true;prefs.map=prefs.mapChosen?saved.map===true:true;if(typeof saved.fullscreen==='boolean')prefs.fullscreen=saved.fullscreen;if(typeof saved.landscapeOnly==='boolean')prefs.landscapeOnly=saved.landscapeOnly;}}catch{}
 function save(){const {landscapeOnly,...kept}=prefs;try{localStorage.setItem('math-survival.ui.v1',JSON.stringify(kept));}catch{}}
 // Fullscreen hides the browser bars. iPhone Safari has no page fullscreen, so there the 100dvh layout fills the screen instead.
 const root=document.documentElement;
 const canFullscreen=()=>!!(root.requestFullscreen||root.webkitRequestFullscreen)&&(document.fullscreenEnabled??document.webkitFullscreenEnabled)!==false;
 const isFullscreen=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
 function enterFullscreen(){if(!canFullscreen()||isFullscreen())return;try{const request=root.requestFullscreen?root.requestFullscreen({navigationUI:'hide'}):root.webkitRequestFullscreen();request?.catch?.(()=>{});}catch{}}
 function exitFullscreen(){if(!isFullscreen())return;try{const request=document.exitFullscreen?document.exitFullscreen():document.webkitExitFullscreen();request?.catch?.(()=>{});}catch{}}
 // Called from the start button click so the browser accepts it as a user gesture.
 function startFullscreen(){if(prefs.fullscreen)enterFullscreen();else window.scrollTo(0,0);}
 // Phones play in landscape. Android fullscreen can lock the screen; everywhere else a held-upright phone pauses with a rotate notice.
 const phonePortrait=matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 599px)');
 const isPhone=()=>matchMedia('(pointer: coarse)').matches&&Math.min(screen.width,screen.height)<600;
 function lockLandscape(){if(!prefs.landscapeOnly||!isPhone()||!isFullscreen())return;try{screen.orientation?.lock?.('landscape')?.catch?.(()=>{});}catch{}}
 let rotatePaused=false;
 function guardOrientation(){const guard=$('rotateGuard'),s=r.state;if(!guard)return;const need=prefs.landscapeOnly&&s.running&&document.body.classList.contains('game-running')&&phonePortrait.matches;
  if(need&&!guard.open){if(!s.paused&&!s.mathPopup&&!s.merchantOpen&&!s.levelUpPending&&!s.explanationPending){r.v2.pause();rotatePaused=s.paused;}guard.showModal();}
  else if(!need&&guard.open){guard.close();if(rotatePaused&&s.running&&s.paused&&dialog.open)r.v2.pause();rotatePaused=false;}}
 // Landscape phones lay the health/level strip over the top of the field, so canvas labels and the minimap start below it.
 function syncTopInset(){const v=r.viewport,field=r.surface.getBoundingClientRect(),head=$('gameHeader')?.getBoundingClientRect();v.top=head&&head.height&&field.height&&head.bottom>field.top&&head.top<field.top+field.height/2&&head.left<field.right&&head.right>field.left?Math.ceil(head.bottom-field.top):0;
  const coach=$('tutorialCoach');v.coachBottom=coach&&!coach.hidden?Math.ceil(coach.getBoundingClientRect().bottom-field.top):0;
 }
 function syncFullscreen(){const button=$('fullscreenBtn');if(!button)return;const on=isFullscreen();button.textContent=on?'↙ 전체화면 끄기':'⛶ 전체화면';button.setAttribute('aria-pressed',String(on));}
 function syncMiniMap(){
  if(!mapButton)return;
  const s=r.state,rect=s.running&&r.v3?.world.active?r.miniMapRect():null;
  mapButton.hidden=!rect||s.mathPopup||s.merchantOpen||s.levelUpPending||s.explanationPending;
  if(!rect)return;
  const geometry=[rect.x,rect.y,rect.w,rect.h].join('/');
  if(geometry===mapGeometry)return;
  mapGeometry=geometry;
  Object.assign(mapButton.style,{left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'});
 }
 function paintMapGuide(){
  const guide=r.v3?.world.guide(),section=$('mapPlaces');
  section.hidden=!guide;
  if(!guide)return;
  $('currentRegion').textContent='현재 위치 · '+guide.current;
  const list=$('discoveredPlaces');
  list.replaceChildren(...guide.places.map(place=>{
   const item=document.createElement('li'),marker=MAP_MARKERS[place.type];
   const symbol=document.createElement('span');symbol.className='mapMarker';symbol.style.setProperty('--marker',marker.color);
   symbol.textContent=marker.symbol;symbol.setAttribute('aria-hidden','true');
   const label=document.createElement('span');label.textContent=place.name+' · '+marker.name;
   const status=document.createElement('small');status.textContent=place.used?'다녀왔어요':place.direction+' · '+distanceText(place.distance);
   if(place.used)item.append(symbol,label,status);
   else{
    const button=document.createElement('button');
    button.type='button';button.dataset.waypoint=place.id;button.setAttribute('aria-pressed',String(place.id===guide.waypointId));
    button.append(symbol,label,status);item.append(button);
   }
   return item;
  }));
  $('emptyPlaces').hidden=guide.places.length>0;
 }
 function close(){if(dialog?.open)dialog.close();$('pauseBtn')?.setAttribute('aria-expanded','false');}
 function pauseChanged(){if(r.state.paused&&!dialog.open){$('mapPlaces').open=false;paintMapGuide();dialog.showModal();$('resumePlay').focus();}else if(!r.state.paused&&dialog.open){close();$('pauseBtn').focus();}$('pauseBtn').setAttribute('aria-expanded',String(dialog.open));}
 function sync(){const s=r.state,cfg=r.v2.config;syncTopInset();guardOrientation();
  syncMiniMap();
  $('healthMeter').max=s.maxHp||120;$('healthMeter').value=Math.max(0,s.hp||0);$('experienceMeter').value=Number($('exp').textContent)||0;$('compactEnergy').textContent='🔋 '+Math.floor(s.mathEnergy||0);
  const shieldChip=$('compactShield');if(shieldChip){shieldChip.hidden=!(s.shield>0);if(s.shield>0)shieldChip.textContent='🛡️ '+s.shield;}
  const comboChip=$('compactCombo');if(comboChip){comboChip.hidden=!(s.combo>=2);if(s.combo>=2){comboChip.textContent='🔥 '+s.combo;comboChip.classList.toggle('fever',r.gameNow()<(s.feverUntil||0));}}
  $('healthStatus')?.classList.toggle('low-hp',s.hp>0&&s.hp/(s.maxHp||120)<=0.3);
  const answering=s.quizActive&&!s.mathPopup;$('questionBox').hidden=!answering;$('answerBar').hidden=!(answering&&(cfg.mode==='explore'||prefs.answers==='buttons'));
  $('learningArea').hidden=!(answering||(!s.mathPopup&&($('explanation').textContent||s.explanationPending)));
  document.body.classList.toggle('learning-visible',!$('learningArea').hidden);
  $('answerAssist').checked=prefs.answers==='buttons';for(const b of $('answerAccess').querySelectorAll('button'))b.disabled=cfg.mode!=='explore'&&!$('answerAssist').checked;
  const first=$('answerAccess').querySelector('button:not(:disabled)');
  if($('answerBar').hidden)focusedAnswer=null;
  else if(first&&first!==focusedAnswer&&!s.paused&&!s.levelUpPending&&!s.merchantOpen&&!dialog?.open){
    focusedAnswer=first;first.classList.add('item-selected');first.focus({preventScroll:true});
    for(const arrow of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){r.keys[arrow]=false;r.keys[arrow.toLowerCase()]=false;}
  }
  $('skillBtn').hidden=prefs.autoSkill&&!s.rankMode;
  if(prefs.autoSkill&&!s.rankMode&&s.running&&!s.paused&&r.enemies.some(e=>r.distance(e,r.player)<420))r.v2.combat.skill();
 }
 function mount(){document.body.classList.add('simple-play');dialog=document.createElement('dialog');dialog.id='playMenu';dialog.setAttribute('aria-labelledby','playMenuTitle');
  dialog.innerHTML='<h2 id="playMenuTitle">잠깐 쉬어가요</h2><p class="keyboardOnly">방향키로 메뉴 이동 · Enter로 선택 · 입력칸은 Tab<br>전투와 게임 시간이 멈췄어요.</p><button id="resumePlay">▶ 계속하기</button><div id="menuActions"></div><details id="playPreferences"><summary>조작·화면 설정</summary><label class="check"><input id="autoSkillToggle" type="checkbox">특수 스킬 자동 사용</label><label>전투 답안 방식<select id="combatAnswerMode"><option value="orbs">정답 구슬 찾아가기</option><option value="buttons">답안 버튼으로 구슬 선택</option></select></label><label class="check"><input id="menuReduced" type="checkbox">애니메이션 감소</label><label class="check"><input id="menuLow" type="checkbox">저사양 모드</label><label>글자 크기<select id="menuFont"><option value="1">기본</option><option value="1.15">크게</option><option value="1.3">아주 크게</option></select></label><label>배경 음악<select id="menuBgmStyle"><option value="mp3">기본 모험 음악</option><option value="world">월드별 6곡 멜로디</option></select></label><label>전체 음량<input id="menuMasterVolume" type="range" min="0" max="1" step="0.05"></label><label>배경 음악 음량<input id="menuMusicVolume" type="range" min="0" max="1" step="0.05"></label><label>효과음 음량<input id="menuEffectsVolume" type="range" min="0" max="1" step="0.05"></label><label class="check"><input id="menuHighContrast" type="checkbox">고대비 화면</label><label class="check"><input id="menuAutoRead" type="checkbox">새 문제 자동 읽기</label></details><details><summary>게임 설명</summary><p>방향키·WASD 또는 조이스틱으로 이동해요. 공격은 알아서 나가요. 정답 구슬을 찾으면 수학 에너지가 올라가요.</p><p>대시 버튼이나 Space를 누르면 잠깐 빠르게 움직여요. 특수 스킬을 직접 쓸 때는 E를 눌러요. P나 Esc를 누르면 쉬어갈 수 있어요.</p><p>답안 버튼은 클릭하거나, 방향키로 고른 뒤 Enter로 선택해요. 답안 버튼이 보일 때 캐릭터는 WASD로 움직여요.</p><p>구슬 대신 답안 버튼을 쓰고 싶거나, 특수 스킬을 직접 쓰고 싶으면 위의 조작·화면 설정을 열어 보세요.</p></details>';
  document.body.append(dialog);for(const id of ['saveExitBtn','playSound','mainMenuBtn','quitGameBtn'])$('menuActions').append($(id));
  $('menuActions').insertAdjacentHTML('beforebegin','<p id="runSaveStatus" role="status" hidden></p>');
  $('menuActions').insertAdjacentHTML('afterend','<details id="mapPlaces"><summary>발견한 장소</summary><p id="currentRegion"></p><ul class="mapLegend"></ul><ul id="discoveredPlaces"></ul><p id="emptyPlaces">새 지역을 걸어 보면 장소가 표시돼요.</p></details>');
  $('mapPlaces').querySelector('.mapLegend').innerHTML=Object.values(MAP_MARKERS).map(({symbol,color,name})=>`<li><span class="mapMarker" style="--marker:${color}" aria-hidden="true">${symbol}</span> ${name}</li>`).join('');
  $('discoveredPlaces').addEventListener('click',e=>{
   const button=e.target.closest('button[data-waypoint]');
   if(!button||!r.v3.world.toggleWaypoint(button.dataset.waypoint))return;
   const id=r.v3.world.waypoint()?.id;
   for(const item of $('discoveredPlaces').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item.dataset.waypoint===id));
   r.v2.saveRun();
  });
  const full=document.createElement('button');full.id='fullscreenBtn';full.type='button';$('playSound').after(full);
  if(canFullscreen()){$('menuActions').classList.add('has-fullscreen');full.onclick=()=>{prefs.fullscreen=!isFullscreen();save();if(prefs.fullscreen)enterFullscreen();else exitFullscreen();};syncFullscreen();for(const type of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(type,()=>{syncFullscreen();lockLandscape();});}
  else{full.remove();if(!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone)$('menuActions').insertAdjacentHTML('afterend','<p id="fullscreenTip" class="small">아이폰에서는 공유 버튼 → ‘홈 화면에 추가’로 열면 주소창 없이 화면 전체로 할 수 있어요.</p>');}
  const stats=document.createElement('div');stats.id='detailedStats';for(const id of ['score','weaponLevel','combo','shield','time'])stats.append($(id).parentElement);
  $('gameDetails').append(stats,$('v3HUD'));dialog.append($('gameDetails'));$('gameDetails').querySelector('summary').textContent='미션·장비·상세 기록';
  $('assistLabel').hidden=true;$('playPreferences').append($('assistLabel'));
  const hp=$('hp').parentElement,level=$('level').parentElement;hp.id='healthStatus';hp.insertAdjacentHTML('beforeend','<span id="compactShield" class="hudChip shieldChip" hidden title="보호막"></span><progress id="healthMeter" aria-label="체력" value="120" max="120"></progress>');level.id='levelStatus';level.append($('exp').parentElement);level.insertAdjacentHTML('beforeend','<progress id="experienceMeter" aria-label="경험치" value="0" max="100"></progress><span id="compactCombo" class="hudChip comboChip" hidden title="연속 정답 콤보"></span><span id="compactEnergy" title="수학 에너지">🔋 0</span>');
  $('playfield').append($('toast'));
  $('gameHeader').append($('pauseBtn'));$('playControls').remove();$('pauseBtn').textContent='☰';$('pauseBtn').setAttribute('aria-label','게임 메뉴 및 일시정지');$('pauseBtn').setAttribute('aria-controls','playMenu');$('pauseBtn').setAttribute('aria-expanded','false');
  $('resumePlay').onclick=()=>r.v2.pause();dialog.addEventListener('cancel',e=>{e.preventDefault();r.v2.pause();});dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  $('autoSkillToggle').checked=prefs.autoSkill;$('combatAnswerMode').value=prefs.answers;
  $('autoSkillToggle').onchange=e=>{prefs.autoSkill=e.target.checked;save();sync();};$('combatAnswerMode').onchange=e=>{prefs.answers=e.target.value;save();sync();};
  for(const [menu,original,evName]of [['menuReduced','reducedMotion','change'],['menuLow','lowPower','change'],['menuFont','fontSize','change'],['menuBgmStyle','bgmStyle','change'],['menuMasterVolume','masterVolume','input'],['menuMusicVolume','musicVolume','input'],['menuEffectsVolume','effectsVolume','input'],['menuHighContrast','highContrast','change'],['menuAutoRead','autoReadQuestion','change']]){const copy=$(menu),source=$(original);if(!copy||!source)continue;const update=()=>{if(copy.type==='checkbox')copy.checked=source.checked;else copy.value=source.value;};update();copy.addEventListener(evName,()=>{if(copy.type==='checkbox')source.checked=copy.checked;else source.value=copy.value;source.dispatchEvent(new Event(evName,{bubbles:true}));});source.addEventListener(evName,update);}
  const map=document.createElement('button');map.id='mapToggle';map.textContent='🗺';map.setAttribute('aria-label','미니맵 표시');map.setAttribute('aria-pressed',String(prefs.map));$('playfield').append(map);map.onclick=()=>{prefs.map=!prefs.map;prefs.mapChosen=true;map.setAttribute('aria-pressed',String(prefs.map));save();syncMiniMap();if(r.state.running)r.draw();};
  mapButton=document.createElement('button');mapButton.id='mapPlacesBtn';mapButton.type='button';mapButton.hidden=true;mapButton.setAttribute('aria-haspopup','dialog');mapButton.setAttribute('aria-controls','playMenu');mapButton.innerHTML='<span>장소 보기</span>';$('canvasPane').append(mapButton);
  mapButton.onclick=()=>{if(!r.state.running||r.state.paused)return;r.v2.pause();if(dialog.open){$('mapPlaces').open=true;$('mapPlaces').querySelector('summary').focus();}};
  const mobileControls=matchMedia('(pointer: coarse) and (max-width: 1099px), (pointer: coarse) and (max-height: 550px)');
  const placeControls=()=>{document.body.classList.toggle('mobile-play',mobileControls.matches);(mobileControls.matches?$('playfield'):$('wrap')).append($('touchControls'));};
  if(mobileControls.addEventListener)mobileControls.addEventListener('change',placeControls);else mobileControls.addListener(placeControls);
  controls.mount($('playPreferences'),'menuControl');controls.mount(document.querySelector('#v2Setup .preferences'),'homeControl');controls.observe();
  placeControls();controls.apply();
  const guard=document.createElement('dialog');guard.id='rotateGuard';guard.setAttribute('aria-labelledby','rotateTitle');
  guard.innerHTML='<div class="rotateBody"><div class="rotatePhone" aria-hidden="true">📱</div><h2 id="rotateTitle">휴대폰을 가로로 돌려 주세요</h2><p>가로로 돌리면 게임이 바로 이어져요.</p><p class="rotateHint">화면 회전이 잠겨 있다면 아래 버튼으로 돌아갈 수 있어요.</p><button type="button" id="rotateHomeBtn">🏠 첫 화면으로 돌아가기</button></div>';
  guard.addEventListener('cancel',e=>e.preventDefault());document.body.append(guard);
  $('rotateHomeBtn').addEventListener('click',()=>{rotatePaused=false;if(guard.open)guard.close();r.returnToMainMenu({save:true});});
  if(phonePortrait.addEventListener)phonePortrait.addEventListener('change',guardOrientation);else phonePortrait.addListener(guardOrientation);
 }
 return {mount,sync,controls,syncTopInset,syncMiniMap,guardOrientation,pauseChanged,close,startFullscreen,exitFullscreen,get fullscreen(){return isFullscreen();},get isOpen(){return dialog.open;},get mapVisible(){return prefs.map;}};
}
