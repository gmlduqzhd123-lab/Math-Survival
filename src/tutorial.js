const KEY='math-survival.tutorial.v1';
// A coach for the real adventure, never a second learning/reward loop.
export function createTutorial(r){
 let seen=false,active=false,step=0,started=0,origin=null,dashed=false,correct=0,panel,message;
 try{seen=localStorage.getItem(KEY)==='done';}catch{}
 function stop(remember=true){active=false;if(panel)panel.hidden=true;if(remember){seen=true;try{localStorage.setItem(KEY,'done');}catch{}}}
 function start(force=false){stop(false);if(!force&&seen)return;active=true;step=0;started=r.clock;origin={x:r.player.x,y:r.player.y};correct=r.state.correct;dashed=false;tick();}
 function tick(){
  if(!active)return;if(!r.state.running){stop();return;}
  if(r.clock-started>=30000){stop();return;}
  if(r.player.dashCooldown>0)dashed=true;
  if(step===0&&Math.hypot(r.player.x-origin.x,r.player.y-origin.y)>=65)step=1;
  if(step===1&&dashed)step=2;
  if(step===2&&r.state.correct>correct){stop();r.showToast('🌟 준비 끝! 나만의 모험을 즐겨요.');return;}
  panel.style.top=Math.max(58,(r.viewport.top||0)+(document.getElementById('bossHUD').hidden?8:42))+'px';
  panel.hidden=r.state.paused||r.state.mathPopup||r.state.levelUpPending||r.state.merchantOpen;
  const buttons=r.v2.config.mode==='explore'||document.getElementById('answerAssist').checked;
  const text=['① 이동해 봐요! 조이스틱이나 WASD로 움직여요.','② 대시! 대시 버튼이나 Space로 빠르게 움직여요.',buttons?'③ 답을 골라요! 문제를 풀고 정답 버튼을 눌러요.':'③ 정답 찾기! 문제를 풀고 정답이 적힌 구슬로 가요.'][step];
  if(message.textContent!==text)message.textContent=text;
  panel.dataset.step=String(step);
 }
 function mount(){
  panel=document.createElement('aside');panel.id='tutorialCoach';panel.hidden=true;panel.setAttribute('aria-label','첫 모험 안내');
  panel.innerHTML='<p id="tutorialMessage" role="status"></p><button id="skipTutorial" type="button">안내 닫기</button>';
  message=panel.querySelector('p');panel.querySelector('button').onclick=()=>stop();document.getElementById('playfield').append(panel);
  const replay=document.createElement('button');replay.id='replayTutorial';replay.textContent='30초 조작 안내 켜고 시작';
  replay.onclick=()=>{if(!r.v2.validate())return;r.resetGame();start(true);};
  document.querySelector('#startPanel .originalHelp').append(replay);
 }
 return {mount,start,tick,stop,get active(){return active;},get step(){return step;}};
}
